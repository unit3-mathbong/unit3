from datetime import datetime, timedelta
from typing import Literal
from contextlib import asynccontextmanager
from pydantic import BaseModel, Field

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, inspect, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db, engine
from .models import GameResult, GameStart
from .physics import score_game, generate_rounds
from uuid import UUID, uuid4


def public_levels(seed):
    levels = generate_rounds(seed)
    return [{**level, 'name': f'{i + 1}번째 랜덤 코트', 'preview': [level['x'], 6, 4][i],
             'obstacles': [{'x': x, 'width': w, 'bottom': bottom, 'top': top if top != float('inf') else None}
                           for x, w, bottom, top in level['obstacles']]} for i, level in enumerate(levels)]
from .schemas import GameResponse, GameSubmission, RankingEntry, RankingResponse

@asynccontextmanager
async def lifespan(app):
    GameStart.__table__.create(engine, checkfirst=True)
    with engine.begin() as connection:
        if 'randomized' not in {column['name'] for column in inspect(connection).get_columns('round3_game_results')}:
            connection.execute(text('ALTER TABLE round3_game_results ADD COLUMN randomized BOOLEAN NULL'))
    yield


app = FastAPI(title="Math Basketball API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[s.strip() for s in settings.cors_origins.split(",") if s.strip()], allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


@app.exception_handler(SQLAlchemyError)
async def database_error(request, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=503, content={"detail": "기록실 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요."})


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}


@app.get('/api/courts/{seed}')
def courts(seed: UUID):
    return public_levels(seed)


class StartRequest(BaseModel):
    session_id: str = Field(min_length=36, max_length=36)


@app.post('/api/games/start')
def start_game(payload: StartRequest, db: Session = Depends(get_db)):
    current = db.execute(text('SELECT next_round, finished_at FROM game_sessions WHERE id=:id FOR UPDATE'), {'id': payload.session_id}).mappings().first()
    if not current or current['next_round'] == 4 or current['finished_at'] is not None:
        raise HTTPException(409, 'Session is not available')
    if db.execute(text('SELECT record_id FROM session_results WHERE session_id=:id AND round_no=3'), {'id': payload.session_id}).first():
        raise HTTPException(409, 'Round is already linked')
    submission_id = str(uuid4())
    db.add(GameStart(submission_id=submission_id, session_id=payload.session_id))
    db.commit()
    return {'submission_id': submission_id}


@app.post("/api/games", response_model=GameResponse, status_code=201)
def submit_game(payload: GameSubmission, db: Session = Depends(get_db)):
    started = db.get(GameStart, str(payload.submission_id))
    if started and not payload.randomized:
        raise HTTPException(409, 'Bound games require randomized courts')
    existing = db.scalar(select(GameResult).where(GameResult.submission_id == str(payload.submission_id)))
    if existing and existing.randomized is not None and existing.randomized != payload.randomized:
        raise HTTPException(409, 'Game mode cannot change')
    try:
        points, goals, grade = score_game(payload.rounds, generate_rounds(payload.submission_id) if payload.randomized else None)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    shots = [[shot.model_dump() for shot in shots] for shots in payload.rounds]

    def replay(existing):
        if existing.nickname != payload.nickname or existing.shots != shots:
            raise HTTPException(409, "이미 다른 기록으로 등록된 경기입니다.")
        if existing.randomized is not None and existing.randomized != payload.randomized:
            raise HTTPException(409, 'Game mode cannot change')
        if (existing.points, existing.goals, existing.grade) != (points, goals, grade):
            raise HTTPException(409, 'Stored result does not match')
        return existing

    existing = db.scalar(select(GameResult).where(GameResult.submission_id == str(payload.submission_id)))
    if existing:
        return replay(existing)
    game = GameResult(submission_id=str(payload.submission_id), nickname=payload.nickname, points=points, goals=goals, grade=grade, shots=shots, randomized=payload.randomized)
    db.add(game)
    try:
        db.commit()
    except IntegrityError:
        # A retry can arrive before the first request has returned to the browser.
        db.rollback()
        existing = db.scalar(select(GameResult).where(GameResult.submission_id == str(payload.submission_id)))
        if existing:
            return replay(existing)
        raise
    return game


@app.get("/api/rankings", response_model=RankingResponse)
def rankings(period: Literal["all", "week"] = "all", limit: int = Query(8, ge=1, le=100), offset: int = Query(0, ge=0, le=10000), db: Session = Depends(get_db)):
    filters = [GameResult.created_at >= datetime.utcnow() - timedelta(days=7)] if period == "week" else []
    rows = db.scalars(select(GameResult).where(*filters).order_by(GameResult.points.desc(), GameResult.goals.desc(), GameResult.created_at.asc(), GameResult.id.asc()).offset(offset).limit(limit)).all()
    total = db.scalar(select(func.count()).select_from(GameResult).where(*filters))
    return RankingResponse(entries=[RankingEntry(**GameResponse.model_validate(row).model_dump(), rank=offset + i + 1) for i, row in enumerate(rows)], total=total, period=period)
