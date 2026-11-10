import pytest
from fastapi.testclient import TestClient

import main


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main.db, "initialize", lambda: None)
    """DB는 가짜로 대신한다. 저장 호출이 실제로 일어나는지만 본다."""
    saved: list[tuple] = []
    monkeypatch.setattr(main.db, "start_game", lambda public_id: 37)
    monkeypatch.setattr(
        main.db,
        "save_attempt",
        lambda *args, **kwargs: saved.append((args, kwargs)),
    )
    monkeypatch.setattr(main.db, "finish_game", lambda *args: None)
    monkeypatch.setattr(main.db, "ranking", lambda game_id: (1, [{"number": 37, "score": 6, "duration_ms": 1000}]))
    monkeypatch.setattr(main.db, "_connection_settings", lambda: {})
    with TestClient(main.app) as test_client:
        test_client.saved = saved
        yield test_client


def start(client):
    response = client.post("/api/games")
    assert response.status_code == 200
    return response.json()


def test_start_returns_visitor_number_and_question(client):
    body = start(client)

    assert body["number"] == 37
    assert body["stage"] == "ball_size"
    assert "반지름" in body["problem"]["question"]
    assert "cm" in body["problem"]["question"]


def test_three_strikes_and_retries_never_exceed_forty(client, monkeypatch):
    saves = []
    monkeypatch.setattr(main.db, 'save_bowl', lambda *args: saves.append(args))
    monkeypatch.setattr(main, 'simulate', lambda aim, diameter, rack: {'fallen': rack})
    body = start(client)
    game_id = body['id']
    problem = main.sessions[game_id].game.problem
    client.post(f'/api/games/{game_id}/ball-size', json={'answer': problem.answer})
    for turn in range(1, 4):
        payload = {'aim': 53, 'turn': turn}
        response = client.post(f'/api/games/{game_id}/bowl', json=payload)
        assert response.status_code == 200
        assert response.json()['score'] == 10 + turn * 10
        retry = client.post(f'/api/games/{game_id}/bowl', json=payload)
        assert retry.json() == response.json()
        assert len(saves) == turn
    assert client.post(f'/api/games/{game_id}/bowl', json={'aim': 53, 'turn': 4}).status_code == 422


def test_split_question_gives_the_stage_one_ball_by_circumference(client):
    body = start(client)
    problem = main.sessions[body["id"]].game.problem

    response = client.post(f"/api/games/{body['id']}/ball-size", json={"answer": problem.answer})
    question = response.json()["problem"]["question"]

    assert f"둘레 {problem.circumference}cm" in question
    assert "지름" not in question


def test_wrong_answer_keeps_the_answer_hidden_and_is_recorded(client):
    body = start(client)

    response = client.post(f"/api/games/{body['id']}/ball-size", json={"answer": 1})

    assert response.json()["explanation"] == ""
    assert response.json()["attempts_used"] == 1
    assert len(client.saved) == 1


def test_out_of_range_answer_is_rejected_and_not_recorded(client):
    body = start(client)

    response = client.post(f"/api/games/{body['id']}/ball-size", json={"answer": 10_000})

    assert response.status_code == 422
    assert client.saved == []


@pytest.mark.parametrize("body", [None, {}, {"answer": 1}])
def test_split_is_gone_without_mutation(client, body):
    game = start(client)
    before = main.sessions[game["id"]].game
    for game_id in (game["id"], "missing"):
        assert client.post(f"/api/games/{game_id}/split", json=body).status_code == 410
    assert main.sessions[game["id"]].game is before
    assert client.saved == []
