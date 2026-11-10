import os
from contextlib import asynccontextmanager
from uuid import uuid4

import pymysql
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from analytics import initialize, install

@asynccontextmanager
async def lifespan(app):
    initialize(connect)
    with connect() as db, db.cursor() as cursor:
        cursor.execute('''CREATE TABLE IF NOT EXISTS tournament_registrations (
            session_id CHAR(36) PRIMARY KEY,
            nickname VARCHAR(12) NOT NULL,
            registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (session_id) REFERENCES game_sessions(id)
        )''')
        db.commit()
        cursor.execute("SELECT DATETIME_PRECISION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='game_sessions' AND COLUMN_NAME='started_at'")
        if cursor.fetchone()['DATETIME_PRECISION'] != 3:
            cursor.execute('''ALTER TABLE game_sessions
                MODIFY started_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
                MODIFY finished_at TIMESTAMP(3) NULL''')
    yield


app = FastAPI(title="Math tournament", lifespan=lifespan)


def connect():
    return pymysql.connect(host=os.environ['MYSQL_HOST'], user=os.environ['MYSQL_USER'],
                           password=os.environ['MYSQL_PASSWORD'], database=os.environ['MYSQL_DATABASE'],
                           charset='utf8mb4', cursorclass=pymysql.cursors.DictCursor,
                           connect_timeout=5, read_timeout=15, write_timeout=15)


class Result(BaseModel):
    record_id: int = Field(gt=0)
    proof: str = Field(min_length=16, max_length=2048)


install(app, connect)


# Shared by the ranking table and the final screen so both use one 300-point scale.
BOWLING_MAX = """CASE WHEN r1.score > 6 OR EXISTS (
    SELECT 1 FROM round1_games g WHERE g.id=r1.record_id AND g.ball_points=10
) OR EXISTS (
    SELECT 1 FROM round1_attempts a WHERE a.game_id=r1.record_id AND a.problem_code='BOWL40'
) THEN 40 ELSE 6 END"""
TOTAL = f'ROUND((r1.score / {BOWLING_MAX} + baseball.score / 3 + r3.score / 1050) * 100, 2)'
DURATION_MS = 'GREATEST(0, TIMESTAMPDIFF(MICROSECOND, s.started_at, s.finished_at) DIV 1000)'
FINISHED_JOINS = """FROM game_sessions s
            JOIN session_results r1 ON r1.session_id=s.id AND r1.round_no=1
            JOIN session_results r2 ON r2.session_id=s.id AND r2.round_no=2
            JOIN round2_rankings baseball ON baseball.id=r2.record_id
            JOIN session_results r3 ON r3.session_id=s.id AND r3.round_no=3"""


@app.get('/api/rankings')
def rankings():
    with connect() as db, db.cursor() as cursor:
        cursor.execute(f'''
            SELECT g.nickname, ROUND(r1.score * 40 / {BOWLING_MAX}, 2) AS bowling, baseball.score * 10 AS baseball,
                   r3.score AS basketball, s.finished_at, {DURATION_MS} AS duration_ms, {TOTAL} AS total
            {FINISHED_JOINS}
            JOIN tournament_registrations g ON g.session_id=s.id
            WHERE s.next_round=4 AND s.finished_at IS NOT NULL
            ORDER BY total DESC, duration_ms ASC,
                     s.finished_at ASC, s.id ASC LIMIT 100
        ''')
        return {'entries': cursor.fetchall()}


class Registration(BaseModel):
    nickname: str = Field(min_length=1, max_length=12)


@app.post('/api/sessions/{session_id}/register')
def register(session_id: str, payload: Registration):
    nickname = payload.nickname.strip()
    if not nickname or not nickname.isprintable():
        raise HTTPException(422, '이름을 입력해 주세요.')
    with connect() as db, db.cursor() as cursor:
        cursor.execute('SELECT next_round FROM game_sessions WHERE id=%s FOR UPDATE', (session_id,))
        current = cursor.fetchone()
        if not current or current['next_round'] != 4:
            raise HTTPException(409, '세 라운드를 먼저 완료해 주세요.')
        cursor.execute('SELECT nickname FROM tournament_registrations WHERE session_id=%s', (session_id,))
        existing = cursor.fetchone()
        if existing and existing['nickname'] != nickname:
            raise HTTPException(409, '이미 등록된 경기입니다.')
        if not existing:
            cursor.execute('INSERT INTO tournament_registrations (session_id,nickname) VALUES (%s,%s)', (session_id, nickname))
        db.commit()
    return {'nickname': nickname}


@app.post('/api/sessions', status_code=201)
def start():
    session_id = str(uuid4())
    with connect() as db, db.cursor() as cursor:
        cursor.execute('INSERT INTO game_sessions (id) VALUES (%s)', (session_id,))
        db.commit()
    return {'id': session_id}


@app.get('/api/sessions/{session_id}')
def session(session_id: str):
    with connect() as db, db.cursor() as cursor:
        cursor.execute('SELECT * FROM game_sessions WHERE id=%s', (session_id,))
        result = cursor.fetchone()
        if not result:
            raise HTTPException(404, '플레이 기록을 찾을 수 없습니다.')
        cursor.execute('''SELECT r.round_no, r.record_id,
                          CASE WHEN r.round_no=2 THEN b.score * 10 ELSE r.score END AS score
                          FROM session_results r LEFT JOIN round2_rankings b ON r.round_no=2 AND b.id=r.record_id
                          WHERE r.session_id=%s ORDER BY r.round_no''', (session_id,))
        result['results'] = cursor.fetchall()
        cursor.execute('SELECT nickname FROM tournament_registrations WHERE session_id=%s', (session_id,))
        result['registration'] = cursor.fetchone()
        cursor.execute(f'SELECT {TOTAL} AS total, {DURATION_MS} AS duration_ms {FINISHED_JOINS} '
                       'WHERE s.id=%s AND s.next_round=4 AND s.finished_at IS NOT NULL', (session_id,))
        result['summary'] = cursor.fetchone()
        return result


@app.post('/api/sessions/{session_id}/rounds/{round_no}')
def finish(session_id: str, round_no: int, result: Result):
    queries = {
        1: 'SELECT score FROM round1_games WHERE id=%s AND finished_at IS NOT NULL',
        2: 'SELECT score * 10 AS score FROM round2_rankings WHERE id=%s',
        3: 'SELECT points AS score FROM round3_game_results WHERE id=%s',
    }
    if round_no not in queries:
        raise HTTPException(404, '없는 라운드입니다.')
    with connect() as db, db.cursor() as cursor:
        cursor.execute('SELECT * FROM game_sessions WHERE id=%s FOR UPDATE', (session_id,))
        current = cursor.fetchone()
        if not current:
            raise HTTPException(404, '없는 플레이입니다.')
        cursor.execute('SELECT record_id FROM session_results WHERE session_id=%s AND round_no=%s', (session_id, round_no))
        existing = cursor.fetchone()
        if existing:
            if existing['record_id'] != result.record_id:
                raise HTTPException(409, '이미 다른 기록으로 완료한 라운드입니다.')
            return {'ok': True}
        if round_no == 1:
            cursor.execute('SELECT public_id FROM round1_games WHERE id=%s', (result.record_id,))
            owned = cursor.fetchone()
            if not owned or owned['public_id'] != result.proof:
                raise HTTPException(403, '경기 확인 값이 일치하지 않습니다.')
        elif round_no == 3:
            cursor.execute('SELECT submission_id FROM round3_game_results WHERE id=%s', (result.record_id,))
            owned = cursor.fetchone()
            if not owned or owned['submission_id'] != result.proof:
                raise HTTPException(403, '경기 확인 값이 일치하지 않습니다.')
        else:
            cursor.execute('SELECT id FROM round2_verified WHERE record_id=%s AND id=%s', (result.record_id, result.proof))
            if not cursor.fetchone():
                raise HTTPException(403, '경기 확인 값이 일치하지 않습니다.')
        cursor.execute(queries[round_no], (result.record_id,))
        record = cursor.fetchone()
        if not record:
            raise HTTPException(409, '게임 기록을 먼저 저장해 주세요.')
        cursor.execute('SELECT session_id FROM session_results WHERE round_no=%s AND record_id=%s', (round_no, result.record_id))
        if cursor.fetchone():
            raise HTTPException(409, '이미 연결된 게임 기록입니다.')
        cursor.execute('INSERT INTO session_results (session_id, round_no, record_id, score) VALUES (%s,%s,%s,%s)',
                       (session_id, round_no, result.record_id, record['score']))
        cursor.execute('SELECT round_no FROM session_results WHERE session_id=%s', (session_id,))
        finished = {row['round_no'] for row in cursor.fetchall()}
        next_round = next((number for number in (1, 2, 3) if number not in finished), 4)
        cursor.execute('UPDATE game_sessions SET next_round=%s, finished_at=IF(%s=4, CURRENT_TIMESTAMP(3), NULL) WHERE id=%s',
                       (next_round, next_round, session_id))
        db.commit()
    return {'ok': True}
