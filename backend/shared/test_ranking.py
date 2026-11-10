from contextlib import contextmanager
import sqlite3
import pytest
import main


@pytest.mark.parametrize('score,ball_points,marker,expected', [
    (6, 3, False, 40),
    (3, 0, False, 20),
    (13, 10, False, 13),
    (10, 10, False, 10),
    (40, 10, True, 40),
    (3, 0, True, 3),
    (0, 0, True, 0),
])
def test_bowling_scale_handles_legacy_and_current_records(score, ball_points, marker, expected):
    with sqlite3.connect(':memory:') as db:
        db.executescript('''
            CREATE TABLE session_results (record_id INTEGER, score INTEGER);
            CREATE TABLE round1_games (id INTEGER, ball_points INTEGER, scoring_version TEXT);
            CREATE TABLE round1_attempts (game_id INTEGER, problem_code TEXT);
        ''')
        db.execute('INSERT INTO session_results VALUES (1, ?)', (score,))
        db.execute('INSERT INTO round1_games VALUES (1, ?, ?)',
                   (ball_points, 'bowl40_v1' if ball_points == 10 else None))
        if marker:
            db.execute("INSERT INTO round1_attempts VALUES (1, 'BOWL40')")
        denominator = main.BOWLING_MAX.replace('BINARY bowling.scoring_version', 'bowling.scoring_version COLLATE BINARY')
        actual = db.execute(f'SELECT r1.score * 40.0 / ({denominator}) FROM session_results r1 JOIN round1_games bowling ON bowling.id=r1.record_id').fetchone()[0]
        assert actual == expected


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
