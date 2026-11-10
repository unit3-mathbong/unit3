from contextlib import contextmanager
from decimal import Decimal

import pytest
from fastapi import HTTPException
import main


@pytest.mark.parametrize('score,maximum,valid', [
    (6, 6, True), (40, 40, True), (13, 6, False), (1, None, False),
    (-1, 40, False), (None, 40, False), (41, 40, False),
    (float('nan'), 40, False), (float('inf'), 40, False), (Decimal('25'), 30, True),
])
def test_bounds(score, maximum, valid):
    assert main.valid_score(score, maximum) is valid


@pytest.mark.parametrize('retry,binding,score,proof,status', [
    (False, 's', 40, 'p' * 32, None),
    (False, None, 40, 'p' * 32, 409),
    (False, 'other', 40, 'p' * 32, 409),
    (False, 's', 40, 'wrong' * 6, 403),
    (True, None, 40, 'p' * 32, None),
    (True, None, 41, 'p' * 32, 409),
    (True, None, 39, 'p' * 32, 409),
    (True, None, 40, 'wrong' * 6, 403),
])
def test_finish_checks_retries_and_binding(monkeypatch, retry, binding, score, proof, status):
    rows = iter([
        {'next_round': 1, 'finished_at': None},
        {'record_id': 1, 'score': 40} if retry else None,
        {'score': score, 'max_score': 40, 'proof': 'p' * 32, 'session_id': binding},
        None,
    ])
    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, *args): pass
        def fetchone(self): return next(rows)
        def fetchall(self): return [{'round_no': 1}]
    class Connection:
        def cursor(self): return Cursor()
        def commit(self): pass
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'connect', connect)
    if status:
        with pytest.raises(HTTPException) as exc:
            main.finish('s', 1, main.Result(record_id=1, proof=proof))
        assert exc.value.status_code == status
    else:
        assert main.finish('s', 1, main.Result(record_id=1, proof=proof)) == {'ok': True}
