import pytest

import db
import db as db_module


def test_start_game_returns_an_increasing_visitor_number(mysql):
    first = db.start_game("a" * 32)
    second = db.start_game("b" * 32)

    assert second == first + 1


def test_attempts_are_saved_for_a_game(mysql):
    game_id = db.start_game("c" * 32)

    db.save_attempt(game_id, "ball_size", 1, "C1", 10.925, False)
    db.save_attempt(game_id, "split", 1, "S3", 34.5, True, "spare")

    rows = db.attempts_of(game_id)
    assert [row["stage"] for row in rows] == ["ball_size", "split"]
    assert float(rows[0]["answer"]) == 10.925  # 소수 셋째 자리가 살아 있어야 한다
    assert rows[1]["outcome"] == "spare"


def test_ranking_orders_by_score_then_time(mysql):
    slow = db.start_game("d" * 32)
    fast = db.start_game("e" * 32)
    loser = db.start_game("f" * 32)
    db.finish_game(slow, 3, 3, 120_000)
    db.finish_game(fast, 3, 3, 60_000)
    db.finish_game(loser, 3, 0, 30_000)

    rank, top = db.ranking(slow)

    assert rank == 2
    assert [entry["number"] for entry in top] == [fast, slow, loser]
    assert top[0]["score"] == 6


def test_unfinished_games_are_not_ranked(mysql):
    finished = db.start_game("g" * 32)
    db.finish_game(finished, 3, 3, 60_000)
    db.start_game("h" * 32)

    _, top = db.ranking(finished)

    assert [entry["number"] for entry in top] == [finished]


def test_connect_fails_loudly_when_env_is_missing(monkeypatch):
    monkeypatch.delenv("MYSQL_PASSWORD", raising=False)

    with pytest.raises(RuntimeError) as error:
        db_module.connect()

    assert "MYSQL_PASSWORD" in str(error.value)
