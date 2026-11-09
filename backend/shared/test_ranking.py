from contextlib import contextmanager
import main


def test_rank_query_uses_elapsed_time_and_compatible_score_scales(monkeypatch):
    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, query):
            assert 'ORDER BY total DESC, duration_ms ASC' in query
            assert 'TIMESTAMPDIFF(MICROSECOND, s.started_at, s.finished_at)' in query
            assert 'baseball.score * 10 AS baseball' in query
            assert 'baseball.score / 3' in query
            assert 'THEN 40 ELSE 6' in query
        def fetchall(self): return []
    class Connection:
        def cursor(self): return Cursor()
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'connect', connect)
    assert main.rankings() == {'entries': []}


def test_session_summary_uses_ranking_total(monkeypatch):
    queries = []
    rows = iter([{'id': 's', 'next_round': 4}, [], None, {'total': 66.67, 'duration_ms': 1234}])
    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def execute(self, query, args=None): queries.append(query)
        def fetchone(self): return next(rows)
        def fetchall(self): return next(rows)
    class Connection:
        def cursor(self): return Cursor()
    @contextmanager
    def connect(): yield Connection()
    monkeypatch.setattr(main, 'connect', connect)
    assert main.session('s')['summary'] == {'total': 66.67, 'duration_ms': 1234}
    assert main.TOTAL in queries[-1] and main.DURATION_MS in queries[-1]
