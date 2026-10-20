from contextlib import contextmanager
import json
import pytest
import main


@pytest.mark.parametrize('answers,expected', [([5, 13, 17], 30), ([5, 1, 17], 20), ([1, 1, 1], 0)])
@pytest.mark.parametrize('retry', [False, True])
def test_api_returns_ten_points_per_correct_answer(monkeypatch, answers, expected, retry):
    class Cursor:
        lastrowid = 7
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, query, args=None):
            if query.startswith('INSERT INTO round2_rankings'):
                assert args[1] == expected // 10
        def fetchone(self):
            return {'record_id': 7 if retry else None, 'answers': json.dumps(answers),
                    'problems': json.dumps([[3,4,5],[5,12,13],[8,15,17]]), 'elapsed': 15}
    class Connection:
        def cursor(self): return Cursor()
        def begin(self): pass
        def commit(self): pass
        def rollback(self): pass
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'get_connection', connect)
    result = main.finish_verified(main.VerifiedResult(game_id='a'*36, answers=answers))
    assert result == {'id': 7, 'score': expected}
