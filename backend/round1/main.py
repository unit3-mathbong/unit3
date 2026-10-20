import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

import db
from games.bowling.circle import BallProblem
from games.bowling.game import BowlingGame, StageResult, WrongStageError
from games.bowling.split import PINS, SplitProblem, aim_point, throw_outcome
from games.bowling.play import ARROW_RATIO, ARROW_Y, PINS as PLAY_PINS, PLAY_BALL_SCALE, PLAY_BALL_VISUAL_SCALE, START_X, new_racks, simulate, throw_points
from threading import Lock


@asynccontextmanager
async def lifespan(app: FastAPI):
    # DB 접속 환경변수가 없으면 여기서 바로 실패해 서버가 뜨지 않는다.
    # (안 그러면 첫 "시작하기" 요청에서야 500으로 터진다.)
    db._connection_settings()
    yield


app = FastAPI(lifespan=lifespan)


@dataclass
class Session:
    game: BowlingGame
    number: int
    started_at: float = field(default_factory=time.monotonic)
    ball_points: int = 0
    throws: list = field(default_factory=list)
    play_result: dict | None = None
    lock: object = field(default_factory=Lock)
    racks: list = field(default_factory=new_racks)


sessions: dict[str, Session] = {}


class Answer(BaseModel):
    answer: float = Field(gt=-1000, lt=1000)  # NaN/inf는 이 비교를 통과하지 못한다


class Throw(BaseModel):
    aim: int = Field(ge=-10, le=10, strict=True)
    turn: int = Field(ge=1, le=3, strict=True)


@app.post("/api/games/{game_id}/bowl")
def bowl(game_id: str, submission: Throw):
    session = session_for(game_id)
    with session.lock:
        if not isinstance(session.game.problem, SplitProblem):
            raise HTTPException(409, "공 크기를 먼저 구해 주세요.")
        if submission.turn <= len(session.throws):
            previous = session.throws[submission.turn - 1]
            if previous["aim"] != submission.aim:
                raise HTTPException(409, "이미 처리한 투구입니다.")
            return previous
        if submission.turn != len(session.throws) + 1 or session.play_result:
            raise HTTPException(409, "투구 순서를 확인해 주세요.")
        rack = session.racks[submission.turn - 1]
        simulation = simulate(submission.aim, session.game.problem.ball.diameter * PLAY_BALL_SCALE, rack)
        fallen = simulation['fallen']
        points = throw_points(rack, fallen)
        total = sum(item["points"] for item in session.throws) + points
        data = {"aim": submission.aim, **simulation, "points": points,
                "turn": submission.turn, "stage": "finished" if submission.turn == 3 else "playing",
                "pins_total": total, "ball_points": session.ball_points,
                "score": session.ball_points + total, "max_score": 40}
        outcome = f"spare{rack[0]}_{'hit' if fallen else 'miss'}" if len(rack) == 1 else f"pins_{len(fallen)}"
        # Persist before advancing; transaction rollback makes retries safe.
        duration = int((time.monotonic() - session.started_at) * 1000)
        db.save_bowl(session.number, submission.turn, submission.aim, len(fallen) == len(rack), outcome,
                     session.ball_points, total, duration, submission.turn == 3)
        if submission.turn == 3:
            data.update(score=session.ball_points + total, ball_points=session.ball_points,
                        split_points=total, duration_ms=duration,
                        explanation="세 번의 투구 완료! 공 크기 정답 10점 + 1투구 핀 1개당 1점 + 스페어 성공마다 10점, 총 40점 만점이에요.")
            session.play_result = data
        session.throws.append(data)
        return data


def session_for(game_id: str) -> Session:
    try:
        return sessions[game_id]
    except KeyError:
        raise HTTPException(status_code=404, detail="Game not found") from None


def problem_data(problem: BallProblem | SplitProblem) -> dict:
    if isinstance(problem, BallProblem):
        return {"question": problem.question}
    split, ball = problem.split, problem.ball
    direction = "왼쪽" if split.direction == "left" else "오른쪽"
    pins = "·".join(str(pin) for pin in split.pins)
    return {
        "question": (
            f"{pins}번 핀이 남았습니다. 1단계에서 크기를 구한 그 공(둘레 {ball.circumference}cm)으로 던집니다. "
            f"{split.target}번 핀은 레인 왼쪽 가장자리에서 {PINS[split.target] + split.shift}cm 지점에 있습니다. "
            f"{split.target}번 핀을 {direction}으로 튕기려면 공 중심이 어디를 지나야 할까요?"
        ),
        "pins": list(split.pins),
        "target": split.target,
        "target_position": PINS[split.target] + split.shift,
        "pin_shift": split.shift,
        "direction": split.direction,
        "ball_diameter": ball.diameter,
        "play_ball_diameter": ball.diameter * PLAY_BALL_SCALE,
        "play_ball_visual_diameter": ball.diameter * PLAY_BALL_VISUAL_SCALE,
        "play_pins": PLAY_PINS,
        "pin_diameter": 12,
        "start_x": START_X,
        "arrow_ratio": ARROW_RATIO,
        "arrow_y": ARROW_Y,
    }


def stage_response(result: StageResult, stage: str) -> dict:
    return {
        "correct": result.correct,
        "explanation": result.explanation,
        "attempts_used": result.attempts_used,
        "points": result.points,
        "stage": stage,
    }


@app.post("/api/games")
def start_game():
    game_id = uuid4().hex
    number = db.start_game(game_id)
    game = BowlingGame.start()
    sessions[game_id] = Session(game=game, number=number)
    return {
        "id": game_id,
        "number": number,
        "stage": "ball_size",
        "problem": problem_data(game.problem),
    }


@app.post("/api/games/{game_id}/ball-size")
def submit_ball_size(game_id: str, submission: Answer):
    session = session_for(game_id)
    problem = session.game.problem
    try:
        next_game, result = session.game.submit_ball_size_answer(submission.answer)
    except WrongStageError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error

    assert isinstance(problem, BallProblem)
    db.save_attempt(
        session.number, "ball_size", result.attempts_used, problem.code, submission.answer, result.correct
    )
    session.game = next_game
    if not result.stage_complete:
        return stage_response(result, "ball_size")

    session.ball_points = result.points
    data = stage_response(result, "split")
    data["problem"] = problem_data(next_game.problem)
    data["problem"]["ball_points"] = session.ball_points
    data["problem"]["racks"] = session.racks
    return data


@app.post("/api/games/{game_id}/split")
def submit_split(game_id: str, submission: Answer):
    session = session_for(game_id)
    if session.throws:
        raise HTTPException(409, "볼링 투구가 이미 시작되었습니다.")
    problem = session.game.problem
    try:
        next_game, result = session.game.submit_split_answer(submission.answer)
    except WrongStageError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error

    assert isinstance(problem, SplitProblem)
    outcome = throw_outcome(problem, submission.answer)

    # 완료 판정이 나면 뒤이은 DB 호출이 실패하더라도 재시도로 같은 시도가
    # 다시 기록되지 않도록, 그 어떤 저장도 하기 전에 세션부터 지운다.
    if result.stage_complete:
        del sessions[game_id]
    else:
        session.game = next_game

    db.save_attempt(
        session.number,
        "split",
        result.attempts_used,
        problem.split.code,
        submission.answer,
        result.correct,
        outcome,
    )

    data = stage_response(result, "split")
    data["outcome"] = outcome
    if not result.stage_complete:
        return data

    duration_ms = int((time.monotonic() - session.started_at) * 1000)
    db.finish_game(session.number, session.ball_points, result.points, duration_ms)
    rank, top = db.ranking(session.number)
    data.update(
        stage="finished",
        answer=aim_point(problem),
        ball_points=session.ball_points,
        split_points=result.points,
        score=session.ball_points + result.points,
        duration_ms=duration_ms,
        rank=rank,
        top=top,
    )
    return data
