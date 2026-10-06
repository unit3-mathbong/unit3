import os
from contextlib import contextmanager

import pymysql
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="SM Baseball API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RankingCreate(BaseModel):
    nickname: str = Field(min_length=1, max_length=12)
    score: int = Field(ge=0, le=3)
    completion_time_seconds: int = Field(ge=0, le=36000)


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
                "SELECT nickname, score, completion_time_seconds, created_at FROM round2_rankings "
                "ORDER BY score DESC, completion_time_seconds ASC, created_at ASC LIMIT 10"
            )
            return cursor.fetchall()


@app.post("/api/rankings", status_code=201)
def create_ranking(ranking: RankingCreate):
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
