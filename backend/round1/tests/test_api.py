import pytest
from fastapi.testclient import TestClient

import main
from games.bowling.circle import BALL_PROBLEMS
from games.bowling.split import aim_point


@pytest.fixture
def client(monkeypatch):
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


def test_split_response_carries_the_throw_outcome(client):
    body = start(client)
    problem = main.sessions[body["id"]].game.problem
    client.post(f"/api/games/{body['id']}/ball-size", json={"answer": problem.answer})
    split_problem = main.sessions[body["id"]].game.problem

    response = client.post(
        f"/api/games/{body['id']}/split", json={"answer": aim_point(split_problem)}
    )
    payload = response.json()

    assert payload["outcome"] == "spare"
    assert payload["stage"] == "finished"
    assert payload["score"] == 13
    assert payload["answer"] == aim_point(split_problem)
    assert payload["rank"] == 1
    assert payload["top"][0]["number"] == 37
    assert payload["duration_ms"] >= 0


def test_finished_game_is_forgotten(client):
    body = start(client)
    problem = main.sessions[body["id"]].game.problem
    client.post(f"/api/games/{body['id']}/ball-size", json={"answer": problem.answer})
    split_problem = main.sessions[body["id"]].game.problem
    client.post(f"/api/games/{body['id']}/split", json={"answer": aim_point(split_problem)})

    response = client.post(f"/api/games/{body['id']}/split", json={"answer": 1})

    assert response.status_code == 404


def _finish_the_game(client, monkeypatch, *, finish_game_raises: bool):
    """1단계를 통과시키고 2단계 정답을 던져 게임을 끝낸다. finish_game이 실패하도록 만들 수 있다."""
    body = start(client)
    problem = main.sessions[body["id"]].game.problem
    client.post(f"/api/games/{body['id']}/ball-size", json={"answer": problem.answer})
    split_problem = main.sessions[body["id"]].game.problem

    if finish_game_raises:
        def boom(*args):
            raise RuntimeError("db down")

        monkeypatch.setattr(main.db, "finish_game", boom)

    return body["id"], split_problem


def test_db_failure_on_finish_still_blocks_retry_with_404(client, monkeypatch):
    game_id, split_problem = _finish_the_game(client, monkeypatch, finish_game_raises=True)

    with pytest.raises(RuntimeError):
        client.post(f"/api/games/{game_id}/split", json={"answer": aim_point(split_problem)})

    retry = client.post(f"/api/games/{game_id}/split", json={"answer": aim_point(split_problem)})

    assert retry.status_code == 404


def test_retry_after_db_failure_does_not_save_the_attempt_again(client, monkeypatch):
    game_id, split_problem = _finish_the_game(client, monkeypatch, finish_game_raises=True)

    with pytest.raises(RuntimeError):
        client.post(f"/api/games/{game_id}/split", json={"answer": aim_point(split_problem)})
    saves_after_failure = len(client.saved)

    client.post(f"/api/games/{game_id}/split", json={"answer": aim_point(split_problem)})

    assert len(client.saved) == saves_after_failure
