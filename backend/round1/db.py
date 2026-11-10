"""부스 기록용 MySQL 저장소. 게임 진행 상태는 여기 저장하지 않는다."""

import os
from datetime import datetime, timezone

import pymysql
from fastapi import HTTPException
from pymysql.cursors import DictCursor

TOP_LIMIT = 5


REQUIRED_ENV = ("MYSQL_HOST", "MYSQL_PORT", "MYSQL_USER", "MYSQL_PASSWORD", "MYSQL_DATABASE")


def _connection_settings() -> dict[str, str]:
    missing = [name for name in REQUIRED_ENV if not os.environ.get(name)]
    if missing:
        raise RuntimeError(
            f"DB 접속 환경변수가 비어 있습니다: {', '.join(missing)}. "
            "실행 전에 `set -a; . ./.env; set +a`로 .env를 불러오세요."
        )
    return {name: os.environ[name] for name in REQUIRED_ENV}


# ponytail: 요청마다 새 연결. 부스는 태블릿 한 대가 한 번에 한 판만 돌린다.
# 동시 접속이 늘면 여기에 커넥션 풀을 넣는다.
def connect():
    settings = _connection_settings()
    return pymysql.connect(
        host=settings["MYSQL_HOST"],
        port=int(settings["MYSQL_PORT"]),
        user=settings["MYSQL_USER"],
        password=settings["MYSQL_PASSWORD"],
        database=settings["MYSQL_DATABASE"],
        autocommit=True,
        charset="utf8mb4",
        cursorclass=DictCursor,
    )


def _now() -> datetime:
    return datetime.now(timezone.utc)


def initialize():
    with connect() as connection, connection.cursor() as cursor:
        for name, definition in (("scoring_version", "VARCHAR(32) NULL"), ("session_id", "CHAR(36) NULL")):
            cursor.execute("SELECT COUNT(*) AS count FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='round1_games' AND COLUMN_NAME=%s", (name,))
            if not cursor.fetchone()['count']:
                cursor.execute(f"ALTER TABLE round1_games ADD COLUMN {name} {definition}")


def start_game(public_id: str, session_id: str | None = None) -> int:
    with connect() as connection, connection.cursor() as cursor:
        connection.begin()
        if session_id is not None:
            cursor.execute('SELECT next_round, finished_at FROM game_sessions WHERE id=%s FOR UPDATE', (session_id,))
            session = cursor.fetchone()
            if not session or session['finished_at'] is not None or session['next_round'] == 4:
                raise HTTPException(409, 'Session is not available')
            cursor.execute('SELECT record_id FROM session_results WHERE session_id=%s AND round_no=1', (session_id,))
            if cursor.fetchone():
                raise HTTPException(409, 'Round is already linked')
        cursor.execute(
            "INSERT INTO round1_games (public_id, started_at, scoring_version, session_id) VALUES (%s, %s, 'bowl40_v1', %s)",
            (public_id, _now(), session_id),
        )
        connection.commit()
        return cursor.lastrowid


def save_attempt(
    game_id: int,
    stage: str,
    attempt_no: int,
    problem_code: str,
    answer: float,
    correct: bool,
    outcome: str | None = None,
) -> None:
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO round1_attempts"
            " (game_id, stage, attempt_no, problem_code, answer, correct, outcome, created_at)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (game_id, stage, attempt_no, problem_code, answer, correct, outcome, _now()),
        )


def attempts_of(game_id: int) -> list[dict]:
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "SELECT stage, attempt_no, problem_code, answer, correct, outcome"
            " FROM round1_attempts WHERE game_id = %s ORDER BY id",
            (game_id,),
        )
        return list(cursor.fetchall())


def finish_game(game_id: int, ball_points: int, split_points: int, duration_ms: int) -> None:
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute(
            "UPDATE round1_games SET finished_at = %s, ball_points = %s, split_points = %s,"
            " score = %s, duration_ms = %s WHERE id = %s",
            (_now(), ball_points, split_points, ball_points + split_points, duration_ms, game_id),
        )


def ranking(game_id: int) -> tuple[int, list[dict]]:
    with connect() as connection, connection.cursor() as cursor:
        cursor.execute("SELECT score, duration_ms FROM round1_games WHERE id = %s", (game_id,))
        me = cursor.fetchone()
        cursor.execute(
            "SELECT COUNT(*) AS better FROM round1_games WHERE finished_at IS NOT NULL"
            " AND (score > %s OR (score = %s AND duration_ms < %s))",
            (me["score"], me["score"], me["duration_ms"]),
        )
        rank = cursor.fetchone()["better"] + 1
        cursor.execute(
            "SELECT id AS number, score, duration_ms FROM round1_games WHERE finished_at IS NOT NULL"
            " ORDER BY score DESC, duration_ms ASC LIMIT %s",
            (TOP_LIMIT,),
        )
        return rank, list(cursor.fetchall())


def save_bowl(game_id, turn, aim, correct, outcome, ball_points, points, duration, finished):
    with connect() as connection:
        connection.begin()
        try:
            with connection.cursor() as cursor:
                cursor.execute(
                    "INSERT INTO round1_attempts (game_id, stage, attempt_no, problem_code, answer, correct, outcome, created_at)"
                    " VALUES (%s, 'split', %s, 'BOWL40', %s, %s, %s, %s)",
                    (game_id, turn, aim, correct, outcome, _now()),
                )
                if finished:
                    cursor.execute(
                        "UPDATE round1_games SET finished_at=%s, ball_points=%s, split_points=%s, score=%s, duration_ms=%s WHERE id=%s",
                        (_now(), ball_points, points, ball_points + points, duration, game_id),
                    )
            connection.commit()
        except Exception:
            connection.rollback()
            raise
