import pytest
from fastapi import HTTPException
from pydantic import ValidationError
import db
import main


@pytest.mark.parametrize('current,linked,allowed', [
    (None, None, False),
    ({'next_round': 4, 'finished_at': None}, None, False),
    ({'next_round': 1, 'finished_at': 'finished'}, None, False),
    ({'next_round': 1, 'finished_at': None}, {'record_id': 1}, False),
    ({'next_round': 3, 'finished_at': None}, None, True),
])
def test_creation_locks_and_binds(monkeypatch, current, linked, allowed):
    queries = []
    rows = iter([current, linked])
    class Cursor:
        lastrowid = 1
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, query, args): queries.append((query, args))
        def fetchone(self): return next(rows)
    class Connection:
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def cursor(self): return Cursor()
        def begin(self): pass
        def commit(self): pass
    monkeypatch.setattr(db, 'connect', Connection)
    if allowed:
        assert db.start_game('p', 's') == 1
        assert queries[-1][1][-1] == 's'
        assert "'bowl40_v1'" in queries[-1][0]
    else:
        with pytest.raises(HTTPException): db.start_game('p', 's')
        assert not any('INSERT' in query for query, _ in queries)
    assert 'FOR UPDATE' in queries[0][0]


def test_optional_binding_payload():
    assert main.GameStart().session_id is None
    for value in (None, '', 12):
        with pytest.raises(ValidationError): main.GameStart(session_id=value)
