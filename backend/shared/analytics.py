import os
import secrets
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

router = APIRouter()


def initialize(connect):
    with connect() as db, db.cursor() as c:
        c.execute('''CREATE TABLE IF NOT EXISTS exhibition_visits (
            id CHAR(36) PRIMARY KEY, visitor_id CHAR(36) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX visitor_idx(visitor_id), INDEX visit_date_idx(created_at))''')
        db.commit()


class Visit(BaseModel):
    id: UUID
    visitor_id: UUID


class ResetRequest(BaseModel):
    confirmation: str


def authorize(authorization):
    token = os.getenv('ADMIN_TOKEN', '')
    if not token:
        raise HTTPException(503, '관리자 키가 설정되지 않았습니다.')
    if not secrets.compare_digest(authorization.encode('utf-8'), f'Bearer {token}'.encode('utf-8')):
        raise HTTPException(401, '관리자 키를 확인해 주세요.')


def install(app, connect):
    @app.middleware('http')
    async def admin_cache_policy(request, call_next):
        response = await call_next(request)
        if request.url.path.startswith('/api/admin/'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    @router.get('/api/health')
    def health():
        try:
            with connect() as db, db.cursor() as c:
                c.execute('SELECT 1')
            return {'status': 'ok', 'database': 'connected'}
        except Exception:
            raise HTTPException(503, '데이터베이스 연결을 확인해 주세요.')

    @router.post('/api/visits')
    def visit(payload: Visit):
        with connect() as db, db.cursor() as c:
            c.execute('INSERT IGNORE INTO exhibition_visits (id,visitor_id) VALUES (%s,%s)',
                      (str(payload.id), str(payload.visitor_id)))
            db.commit()
        return {'ok': True}

    @router.get('/api/admin/stats')
    def stats(authorization: str = Header(default='')):
        authorize(authorization)
        with connect() as db, db.cursor() as c:
            c.execute('SELECT COUNT(*) visits, COUNT(DISTINCT visitor_id) visitors FROM exhibition_visits')
            result = c.fetchone()
            c.execute('''SELECT COUNT(*) starts, COALESCE(SUM(next_round=4),0) completions,
                         AVG(IF(finished_at IS NOT NULL,TIMESTAMPDIFF(SECOND,started_at,finished_at),NULL)) average_seconds
                         FROM game_sessions''')
            result.update(c.fetchone())
            c.execute('SELECT COUNT(*) registrations FROM tournament_registrations')
            result.update(c.fetchone())
            c.execute('SELECT round_no, COUNT(*) completions, AVG(score) average_score FROM session_results GROUP BY round_no ORDER BY round_no')
            result['rounds'] = c.fetchall()
            c.execute('''SELECT DATE(CONVERT_TZ(created_at,'+00:00','+09:00')) day, COUNT(*) visits,
                         COUNT(DISTINCT visitor_id) visitors FROM exhibition_visits
                         GROUP BY day ORDER BY day DESC LIMIT 30''')
            result['days'] = c.fetchall()
            c.execute('''SELECT id, started_at, finished_at, next_round FROM game_sessions
                         ORDER BY started_at DESC LIMIT 100''')
            result['logs'] = c.fetchall()
            c.execute('SELECT UTC_TIMESTAMP() updated_at')
            result.update(c.fetchone())
        return result

    @router.post('/api/admin/reset')
    def reset(payload: ResetRequest, authorization: str = Header(default='')):
        authorize(authorization)
        if payload.confirmation != '초기화':
            raise HTTPException(422, '확인 문구로 초기화를 입력해 주세요.')
        # Child records first; a failed delete rolls back the entire reset.
        with connect() as db:
            try:
                with db.cursor() as c:
                    for table in ('tournament_registrations', 'session_results',
                                  'round1_attempts', 'round1_games', 'round2_verified', 'round2_rankings',
                                  'round3_game_results', 'game_sessions', 'exhibition_visits'):
                        c.execute(f'DELETE FROM {table}')
                db.commit()
            except Exception:
                db.rollback()
                raise
        return {'ok': True}

    app.include_router(router)
