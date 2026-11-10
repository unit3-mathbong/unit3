import os
import json
import random
from uuid import uuid4
from contextlib import asynccontextmanager
from contextlib import contextmanager

import pymysql
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from typing import Annotated
from obstacles import collision

@asynccontextmanager
async def lifespan(app):
    with get_connection() as connection, connection.cursor() as cursor:
        cursor.execute("SELECT DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='round2_rankings' AND COLUMN_NAME='score'")
        if cursor.fetchone()['DATA_TYPE'] != 'decimal':
            cursor.execute('ALTER TABLE round2_rankings MODIFY score DECIMAL(2,1) UNSIGNED NOT NULL')
        cursor.execute('''CREATE TABLE IF NOT EXISTS round2_verified (
            id CHAR(36) PRIMARY KEY, problems JSON NOT NULL, answers JSON NULL,
            started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, record_id BIGINT NULL)''')
        cursor.execute("SELECT COUNT(*) AS count FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='round2_verified' AND COLUMN_NAME='obstacle_mode'")
        if not cursor.fetchone()['count']:
            cursor.execute('ALTER TABLE round2_verified ADD COLUMN obstacle_mode BOOLEAN NOT NULL DEFAULT FALSE')
        cursor.execute("SELECT COUNT(*) AS count FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='round2_verified' AND COLUMN_NAME='session_id'")
        if not cursor.fetchone()['count']:
            cursor.execute('ALTER TABLE round2_verified ADD COLUMN session_id CHAR(36) NULL')
    yield


app = FastAPI(title="SM Baseball API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RankingCreate(BaseModel):
    nickname: str = Field(min_length=1, max_length=12)
    score: int = Field(ge=0, le=30)
    completion_time_seconds: int = Field(ge=0, le=36000)


class VerifiedResult(BaseModel):
    game_id: str = Field(min_length=36, max_length=36)
    answers: list[Annotated[int, Field(ge=0, le=999)]] = Field(min_length=3, max_length=3)
    nickname: str = Field(default='도전자', min_length=1, max_length=12)
    launch_times: list[int] | None = Field(default=None, min_length=3, max_length=3)


# Non-overlapping ranges keep the arithmetic harder at each successive stage.
PROBLEM_TIERS = (
    ((3, 4, 5), (6, 8, 10), (5, 12, 13)),
    ((9, 12, 15), (8, 15, 17), (12, 16, 20)),
    ((7, 24, 25), (20, 21, 29), (12, 35, 37), (9, 40, 41)),
)


def generate_problems(rng=None):
    rng = rng or random.SystemRandom()
    problems = []
    for tier in PROBLEM_TIERS:
        a, b, answer = rng.choice(tier)
        if rng.random() < .5:
            a, b = b, a
        problems.append([a, b, answer])
    return problems


class GameStart(BaseModel):
    session_id: str | None = Field(default=None, min_length=36, max_length=36)

    @field_validator('session_id')
    @classmethod
    def supplied_session(cls, value):
        if value is None:
            raise ValueError('Supplied session_id must not be null')
        return value


@app.post('/api/games')
def start_verified(payload: GameStart | None = None):
    problems = generate_problems()
    game_id = str(uuid4())
    with get_connection() as connection, connection.cursor() as cursor:
        connection.begin()
        try:
            session_id = payload.session_id if payload else None
            if session_id is not None:
                cursor.execute('SELECT next_round, finished_at FROM game_sessions WHERE id=%s FOR UPDATE', (session_id,))
                session = cursor.fetchone()
                if not session or session['finished_at'] is not None or session['next_round'] == 4:
                    raise HTTPException(409, 'Session is not available')
                cursor.execute('SELECT record_id FROM session_results WHERE session_id=%s AND round_no=2', (session_id,))
                if cursor.fetchone():
                    raise HTTPException(409, 'Round is already linked')
            cursor.execute('INSERT INTO round2_verified (id,problems,obstacle_mode,session_id) VALUES (%s,%s,TRUE,%s)', (game_id,json.dumps(problems),session_id))
            connection.commit()
        except Exception:
            connection.rollback()
            raise
    return {'id':game_id, 'obstacle_seed': int(game_id.replace('-', '')[:8], 16) % 10000,
            'problems':[{'a':a,'b':b} for a,b,_ in problems]}


@app.post('/api/games/finish', status_code=201)
def finish_verified(payload: VerifiedResult):
    with get_connection() as connection:
        connection.begin()
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT *, TIMESTAMPDIFF(SECOND,started_at,CURRENT_TIMESTAMP) elapsed FROM round2_verified WHERE id=%s FOR UPDATE',(payload.game_id,))
                game=cursor.fetchone()
                if not game:
                    raise HTTPException(404,'경기를 찾을 수 없습니다.')
                times = payload.launch_times
                if game.get('obstacle_mode') and times is None:
                    raise HTTPException(422, '송구 기록이 필요합니다. 게임을 다시 시작해 주세요.')
                if times is not None and (any(t < 0 or t > min(36000000, (game['elapsed'] + 2) * 1000) for t in times)
                                          or times != sorted(times)):
                    raise HTTPException(422, '송구 시간이 올바르지 않습니다.')
                stored_answers = payload.answers if times is None else {'answers': payload.answers, 'launch_times': times}
                seed = int(payload.game_id.replace('-', '')[:8], 16) % 10000
                score = sum((.5 if times is not None and collision(seed, i, times[i], answer, problem[2]) else 1) if answer == problem[2] else 0
                            for i, (answer, problem) in enumerate(zip(payload.answers, json.loads(game['problems']))))
                if game['record_id']:
                    if json.loads(game['answers']) != stored_answers:
                        raise HTTPException(409,'이미 저장된 경기입니다.')
                    return {'id':game['record_id'], 'score': 10 * score}
                cursor.execute('INSERT INTO round2_rankings (nickname,score,completion_time_seconds) VALUES (%s,%s,%s)',(payload.nickname.strip() or '도전자',score,min(36000,max(0,game['elapsed']))))
                record_id=cursor.lastrowid
                cursor.execute('UPDATE round2_verified SET answers=%s,record_id=%s WHERE id=%s',(json.dumps(stored_answers),record_id,payload.game_id))
            connection.commit()
            # Store correct-answer counts for compatibility with existing rows
            # and the database's 0..3 constraint; expose points at the API boundary.
            return {'id':record_id,'score':score * 10}
        except Exception:
            connection.rollback()
            raise


@contextmanager
def get_connection():
    connection = pymysql.connect(
        host=os.getenv("MYSQL_HOST", "localhost"),
        port=int(os.getenv("MYSQL_PORT", "3306")),
        user=os.getenv("MYSQL_USER", "root"),
        password=os.getenv("MYSQL_PASSWORD", ""),
        database=os.getenv("MYSQL_DATABASE", "sports_math"),
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=True,
        connect_timeout=5,
        read_timeout=15,
        write_timeout=15,
    )
    try:
        yield connection
    finally:
        connection.close()


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/api/baseball/problems")
def get_problems():
    # Answers are kept server-side when the UI is connected to this endpoint.
    return [
        {"id": 1, "horizontal": 3, "vertical": 4, "difficulty": "연습"},
        {"id": 2, "horizontal": 5, "vertical": 12, "difficulty": "도전"},
        {"id": 3, "horizontal": 8, "vertical": 15, "difficulty": "도전"},
    ]


@app.get("/api/rankings")
def get_rankings():
    with get_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT nickname, score * 10 AS score, completion_time_seconds, created_at FROM round2_rankings "
                "ORDER BY score DESC, completion_time_seconds ASC, created_at ASC LIMIT 10"
            )
            return cursor.fetchall()


@app.post("/api/rankings", status_code=201)
def create_ranking(ranking: RankingCreate):
    raise HTTPException(410, '서버에서 발급한 경기로 기록을 제출해 주세요.')
    try:
        with get_connection() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO round2_rankings (nickname, score, completion_time_seconds) "
                    "VALUES (%s, %s, %s)",
                    (
                        ranking.nickname.strip(),
                        ranking.score,
                        ranking.completion_time_seconds,
                    ),
                )
                record_id = cursor.lastrowid
    except pymysql.MySQLError as error:
        raise HTTPException(status_code=503, detail="랭킹 서버에 연결할 수 없어요.") from error
    return {"id": record_id, "message": "랭킹이 저장되었어요."}
