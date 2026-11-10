import os
from datetime import datetime, timedelta
from uuid import uuid4

os.environ["DATABASE_URL"] = "sqlite://"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import GameResult, GameStart
from app.physics import ROUNDS, evaluate
from app.main import start_game, StartRequest
from fastapi import HTTPException
from uuid import UUID


@pytest.fixture
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    monkeypatch.setattr('app.main.engine', engine)
    previous_overrides = app.dependency_overrides.copy()
    try:
        Base.metadata.create_all(engine)
        sessions = sessionmaker(engine)
        def override():
            with sessions() as session:
                yield session
        app.dependency_overrides[get_db] = override
        with TestClient(app) as client:
            yield client, sessions
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)
        engine.dispose()


def perfect_shots():
    shots = []
    for level in ROUNDS:
        for ai in range(-200, 0):
            a = ai / 100
            b = round((level["y"] - 2 - a * level["x"] ** 2) / level["x"], 2)
            if .1 <= b <= 8 and evaluate(a, b, level)["perfect"]:
                shots.append([{"a": a, "b": b}])
                break
        else:
            raise AssertionError("Round has no perfect solution")
    return shots


def payload():
    return {"submission_id": str(uuid4()), "nickname": "수학왕", "rounds": perfect_shots()}


def test_bound_game_requires_randomized_and_mode_is_immutable(client):
    api, sessions = client
    body = payload()
    with sessions() as db:
        db.add(GameStart(submission_id=body['submission_id'], session_id=str(uuid4())))
        db.commit()
    assert api.post('/api/games', json=body).status_code == 409
    body['randomized'] = True
    body['rounds'] = [[{'a': -2, 'b': 0.1}] * 3 for _ in range(3)]
    response = api.post('/api/games', json=body)
    assert response.status_code == 201
    assert api.post('/api/games', json=body).json()['id'] == response.json()['id']
    body['randomized'] = False
    assert api.post('/api/games', json=body).status_code == 409


def test_standalone_mode_retry_cannot_change(client):
    api, _ = client
    body = payload()
    assert api.post('/api/games', json=body).status_code == 201
    body['randomized'] = True
    assert api.post('/api/games', json=body).status_code == 409


@pytest.mark.parametrize('current,linked,allowed', [
    (None, None, False),
    ({'next_round': 4, 'finished_at': None}, None, False),
    ({'next_round': 1, 'finished_at': 'finished'}, None, False),
    ({'next_round': 1, 'finished_at': None}, (1,), False),
    ({'next_round': 2, 'finished_at': None}, None, True),
])
def test_start_server_uuid_and_session_lock(current, linked, allowed):
    rows = iter([current, linked])
    queries, added = [], []
    class Result:
        def mappings(self): return self
        def first(self): return next(rows)
    class DB:
        def execute(self, statement, args):
            queries.append(str(statement))
            return Result()
        def add(self, row): added.append(row)
        def commit(self): pass
    session_id = str(uuid4())
    if allowed:
        result = start_game(StartRequest(session_id=session_id), DB())
        assert UUID(result['submission_id']).version == 4
        assert added[0].session_id == session_id
        assert added[0].submission_id == result['submission_id']
    else:
        with pytest.raises(HTTPException): start_game(StartRequest(session_id=session_id), DB())
        assert added == []
    assert 'FOR UPDATE' in queries[0]


def test_perfect_game_idempotency_and_conflict(client):
    api, _ = client
    body = payload()
    response = api.post("/api/games", json=body)
    assert response.status_code == 201
    assert response.json()["points"] == 1050
    assert response.json()["grade"] == "S"
    assert api.post("/api/games", json=body).json()["id"] == response.json()["id"]
    assert api.get("/api/rankings").json()["total"] == 1
    body["nickname"] = "다른 이름"
    assert api.post("/api/games", json=body).status_code == 409


def test_invalid_and_incomplete_games(client):
    api, _ = client
    for change in [{"nickname": "  "}, {"points": 9999}, {"rounds": [[{"a": 0, "b": 1}]] * 3}, {"rounds": [[{"a": -2, "b": .1}]] * 3}]:
        assert api.post("/api/games", json={**payload(), **change}).status_code == 422
    body = payload()
    body["rounds"][0].append(body["rounds"][0][0])
    assert api.post("/api/games", json=body).status_code == 422


def test_failures_and_retry_scoring(client):
    api, _ = client
    body = payload()
    body["rounds"] = [[{"a": -2, "b": .1}] * 3] * 3
    assert api.post("/api/games", json=body).json()["points"] == 0
    body = payload()
    body["rounds"][0].insert(0, {"a": -2, "b": .1})
    assert api.post("/api/games", json=body).json()["points"] == 950


def test_order_period_pagination_and_health(client):
    api, sessions = client
    with sessions() as db:
        for name, points, goals, age in [("old", 1050, 3, 8), ("first", 500, 3, 2), ("second", 500, 3, 1), ("third", 500, 2, 1)]:
            db.add(GameResult(submission_id=str(uuid4()), nickname=name, points=points, goals=goals, grade="B", shots=[], created_at=datetime.utcnow() - timedelta(days=age)))
        db.commit()
    data = api.get("/api/rankings?period=week&limit=2&offset=1").json()
    assert data["total"] == 3
    assert [row["nickname"] for row in data["entries"]] == ["second", "third"]
    assert [row["rank"] for row in data["entries"]] == [2, 3]
    assert api.get("/api/rankings?limit=0").status_code == 422
    assert api.get("/api/health").json()["database"] == "connected"
