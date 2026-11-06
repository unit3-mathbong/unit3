from contextlib import contextmanager
import json
import pytest
import main


@pytest.mark.parametrize('answers,expected,times', [([5, 13, 17], 30, None), ([5, 1, 17], 20, None), ([1, 1, 1], 0, None), ([5, 13, 17], 15, [0, 0, 0]), ([5, 1, 17], 10, [0, 0, 0]), ([1, 1, 1], 0, [0, 0, 0])])
@pytest.mark.parametrize('retry', [False, True])
def test_api_returns_ten_points_per_correct_answer(monkeypatch, answers, expected, times, retry):
    monkeypatch.setattr(main, 'collision', lambda *args: {'student': 0})
    class Cursor:
        lastrowid = 7
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, query, args=None):
            if query.startswith('INSERT INTO round2_rankings'):
                assert args[1] == expected / 10
        def fetchone(self):
            return {'record_id': 7 if retry else None, 'answers': json.dumps(answers if times is None else {'answers': answers, 'launch_times': times}),
                    'problems': json.dumps([[3,4,5],[5,12,13],[8,15,17]]), 'elapsed': 15}
    class Connection:
        def cursor(self): return Cursor()
        def begin(self): pass
        def commit(self): pass
        def rollback(self): pass
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'get_connection', connect)
    result = main.finish_verified(main.VerifiedResult(game_id='a'*36, answers=answers, launch_times=times))
    assert result == {'id': 7, 'score': expected}


@pytest.mark.parametrize('times', [None, [-1, 0, 0], [0, 9000000, 9000001], [100, 0, 200]])
def test_obstacle_games_reject_missing_or_invalid_launch_times(monkeypatch, times):
    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, *args): pass
        def fetchone(self): return {'obstacle_mode': True, 'elapsed': 10, 'record_id': None}
    class Connection:
        def cursor(self): return Cursor()
        def begin(self): pass
        def rollback(self): pass
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'get_connection', connect)
    with pytest.raises(main.HTTPException) as error:
        main.finish_verified(main.VerifiedResult(game_id='a'*36, answers=[5, 13, 17], launch_times=times))
    assert error.value.status_code == 422
