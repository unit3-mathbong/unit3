import json
import os
import secrets
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, Field, field_validator

from admin_detail import install as install_admin_detail

router = APIRouter()
EVENT_DATA_BYTES = 2048


def initialize(connect):
    with connect() as db, db.cursor() as c:
        c.execute('''CREATE TABLE IF NOT EXISTS exhibition_visits (
            id CHAR(36) PRIMARY KEY, visitor_id CHAR(36) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX visitor_idx(visitor_id), INDEX visit_date_idx(created_at))''')
        # 행동 기록. 클라이언트가 보낸 값이라 점수 판정에는 쓰지 않는다.
        # 세션 없는 홈 화면 이벤트도 받으므로 game_sessions FK는 걸지 않는다.
        c.execute('''CREATE TABLE IF NOT EXISTS game_events (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            session_id CHAR(36) NULL, visitor_id CHAR(36) NULL,
            round_no TINYINT NOT NULL DEFAULT 0, type VARCHAR(32) NOT NULL,
            client_ms INT UNSIGNED NOT NULL, payload JSON NULL,
            created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            INDEX session_idx(session_id, id), INDEX type_idx(type, created_at))''')
        db.commit()


class Visit(BaseModel):
    id: UUID
    visitor_id: UUID


class Event(BaseModel):
    round: int = Field(default=0, ge=0, le=3)
    type: str = Field(pattern=r'^[a-z0-9_]{1,32}$')
    t: int = Field(ge=0, le=4294967295)
    data: dict | None = None

    @field_validator('data')
    @classmethod
    def small_json(cls, value):
        if value is None:
            return value
        if len(encode(value)) > EVENT_DATA_BYTES:
            raise ValueError('event data is too large')
        return value


class Events(BaseModel):
    session_id: UUID | None = None
    visitor_id: UUID | None = None
    events: list[Event] = Field(min_length=1, max_length=50)


def encode(value):
    # allow_nan=False: MySQL JSON 컬럼은 NaN/Infinity를 거부한다. ValueError는 422가 된다.
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')


def event_rows(payload: Events):
    session_id = payload.session_id and str(payload.session_id)
    visitor_id = payload.visitor_id and str(payload.visitor_id)
    return [(session_id, visitor_id, event.round, event.type, event.t,
             None if event.data is None else encode(event.data).decode('utf-8'))
            for event in payload.events]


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

    @router.post('/api/events')
    def events(payload: Events):
        with connect() as db, db.cursor() as c:
            c.executemany('INSERT INTO game_events (session_id,visitor_id,round_no,type,client_ms,payload) '
                          'VALUES (%s,%s,%s,%s,%s,%s)', event_rows(payload))
            db.commit()
        return {'ok': True}

    @router.get('/api/admin/stats')
    def stats(page: int = Query(default=1, ge=1), hide_stale: bool = True,
              start: AwareDatetime | None = None, end: AwareDatetime | None = None,
              authorization: str = Header(default='')):
        authorize(authorization)
        return stats_data(page, hide_stale, start, end)

    @router.get('/api/admin/export')
    def export(hide_stale: bool = True, start: AwareDatetime | None = None,
               end: AwareDatetime | None = None, authorization: str = Header(default='')):
        authorize(authorization)
        return stats_data(None, hide_stale, start, end)

    def stats_data(page, hide_stale, start, end):
        if start and end and start > end:
            raise HTTPException(422, '시작 시각이 종료 시각보다 늦습니다.')
        with connect() as db, db.cursor() as c:
            conditions, params = [], ()
            if hide_stale:
                # Freeze the boundary so count and rows use the same cutoff.
                c.execute('SELECT CURRENT_TIMESTAMP(3) - INTERVAL 6 HOUR cutoff')
                params = (c.fetchone()['cutoff'],)
                conditions.append('NOT (s.finished_at IS NULL AND s.started_at < %s)')
            # Epoch bounds stay correct whatever the session time zone is.
            for operator, bound in (('>=', start), ('<=', end)):
                if bound:
                    conditions.append(f's.started_at {operator} FROM_UNIXTIME(%s)')
                    params += (bound.timestamp(),)
            where = ' WHERE ' + ' AND '.join(conditions) if conditions else ''
            c.execute('SELECT COUNT(*) visits, COUNT(DISTINCT visitor_id) visitors FROM exhibition_visits')
            result = c.fetchone()
            c.execute('''SELECT COUNT(*) starts, COALESCE(SUM(next_round=4),0) completions,
                         AVG(IF(finished_at IS NOT NULL,TIMESTAMPDIFF(SECOND,started_at,finished_at),NULL)) average_seconds
                         FROM game_sessions''')
            result.update(c.fetchone())
            c.execute('SELECT COUNT(*) registrations FROM tournament_registrations')
            result.update(c.fetchone())
            c.execute('SELECT COUNT(*) events FROM game_events')
            result.update(c.fetchone())
            c.execute('SELECT round_no, COUNT(*) completions, AVG(score) average_score FROM session_results GROUP BY round_no ORDER BY round_no')
            result['rounds'] = c.fetchall()
            c.execute('''SELECT DATE(CONVERT_TZ(created_at,'+00:00','+09:00')) day, COUNT(*) visits,
                         COUNT(DISTINCT visitor_id) visitors FROM exhibition_visits
                         GROUP BY day ORDER BY day DESC LIMIT 30''')
            result['days'] = c.fetchall()
            limit = ''
            if page is not None:
                c.execute('SELECT COUNT(*) total FROM game_sessions s' + where, params)
                total = c.fetchone()['total']
                total_pages = max(1, (total + 99) // 100)
                page = min(page, total_pages)
                result['pagination'] = dict(page=page, page_size=100, total=total,
                                            total_pages=total_pages)
                limit = ' LIMIT %s OFFSET %s'
            c.execute('''SELECT s.id, s.started_at, s.finished_at, s.next_round,
                         GREATEST(0, TIMESTAMPDIFF(MICROSECOND, s.started_at,
                             COALESCE(s.finished_at, CURRENT_TIMESTAMP(3))) DIV 1000) AS duration_ms,
                         ROUND((COALESCE(r1.score / CASE WHEN r1.score > 6 OR EXISTS (
                             SELECT 1 FROM round1_games g WHERE g.id=r1.record_id AND g.ball_points=10
                         ) OR EXISTS (
                             SELECT 1 FROM round1_attempts a
                             WHERE a.game_id=r1.record_id AND a.problem_code='BOWL40'
                         ) THEN 40 ELSE 6 END, 0)
                         + COALESCE(b.score / 3, 0)
                         + COALESCE(r3.score / 1050, 0)) * 100, 2) AS total
                         FROM game_sessions s
                         LEFT JOIN session_results r1 ON r1.session_id=s.id AND r1.round_no=1
                         LEFT JOIN session_results r2 ON r2.session_id=s.id AND r2.round_no=2
                         LEFT JOIN round2_rankings b ON b.id=r2.record_id
                         LEFT JOIN session_results r3 ON r3.session_id=s.id AND r3.round_no=3
                         ''' + where + ' ORDER BY s.started_at DESC, s.id DESC' + limit,
                      params + ((100, (page - 1) * 100) if page is not None else ()))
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
                    for table in ('game_events', 'tournament_registrations', 'session_results',
                                  'round1_attempts', 'round1_games', 'round2_verified', 'round2_rankings',
                                  'round3_game_results', 'game_sessions', 'exhibition_visits'):
                        c.execute(f'DELETE FROM {table}')
                db.commit()
            except Exception:
                db.rollback()
                raise
        return {'ok': True}

    install_admin_detail(app, connect, authorize)
    app.include_router(router)
