from decimal import Decimal
from uuid import uuid4

import pytest
import main
from test_sql_integrity import mysql


@pytest.fixture
def standings(mysql, monkeypatch):
    sql, connect, _ = mysql
    monkeypatch.setattr(main, 'connect', connect)
    # Relax only disposable fixture constraints to represent damaged old rows.
    sql('ALTER TABLE session_results MODIFY score DECIMAL(10,4) NULL;'
        'ALTER TABLE round2_rankings DROP CHECK score_range;'
        'ALTER TABLE round2_rankings MODIFY score DECIMAL(6,2) NULL;')
    yield sql
    sql('DELETE FROM tournament_registrations; DELETE FROM session_results;'
        'DELETE FROM game_sessions; DELETE FROM round1_attempts; DELETE FROM round1_games;'
        'DELETE FROM round2_rankings; DELETE FROM round3_game_results;')
    sql('ALTER TABLE round2_rankings ADD CONSTRAINT score_range CHECK(score BETWEEN 0 AND 3);')


def add(sql, bowling=6, baseball=3, basketball=900, version=None, marker=False,
        bowling_source=True, baseball_source=True, snapshot=3, sid=None,
        start='2026-01-01 00:00:00', finish='2026-01-01 00:00:10', registered=True, next_round=4,
        basketball_source=False):
    sid = sid or str(uuid4())
    literal = lambda value: 'NULL' if value is None else str(value)
    sql(f"INSERT INTO game_sessions(id,next_round,started_at,finished_at) VALUES('{sid}',{next_round},'{start}'," + (f"'{finish}'" if finish else 'NULL') + ');')
    # Source deliberately disagrees and is unfinished: standings consume snapshot.
    bid = int(sql(f"INSERT INTO round1_games(public_id,started_at,score,scoring_version) VALUES('{uuid4().hex}',NOW(),1," + (f"'{version}'" if version else 'NULL') + '); SELECT LAST_INSERT_ID();'))
    if marker:
        sql(f"INSERT INTO round1_attempts(game_id,stage,attempt_no,problem_code,answer,correct,created_at) VALUES({bid},'split',1,'BOWL40',0,0,NOW());")
    if not bowling_source:
        sql(f'DELETE FROM round1_games WHERE id={bid};')
    baseball_id = int(sql(f"INSERT INTO round2_rankings(nickname,score,completion_time_seconds) VALUES('n',{literal(baseball)},1); SELECT LAST_INSERT_ID();"))
    if not baseball_source:
        sql(f'DELETE FROM round2_rankings WHERE id={baseball_id};')
    if basketball_source:
        sql(f"INSERT INTO round3_game_results(id,submission_id,nickname,points,goals,grade,shots) VALUES({bid},'{uuid4()}','source',0,0,'F','[]');")
    sql(f"INSERT INTO session_results VALUES('{sid}',1,{bid},{literal(bowling)}),('{sid}',2,{baseball_id},{snapshot}),('{sid}',3,{bid},{literal(basketball)});")
    if registered:
        sql(f"INSERT INTO tournament_registrations(session_id,nickname) VALUES('{sid}','{bid}');")
    return str(bid)


@pytest.mark.parametrize('options,expected', [
    ({}, ('40.00', '30', 900, '285.71')),
    ({'basketball': 750}, ('40.00', '30', 750, '271.43')),
    ({'bowling': 39, 'version': 'bowl40_v1', 'basketball': 850}, ('39.00', '30', 850, '278.45')),
    ({'bowling_source': False}, ('40.00', '30', 900, '285.71')),
    ({'basketball_source': True}, ('40.00', '30', 900, '285.71')),
    ({'version': 'unknown'}, ('40.00', '30', 900, '285.71')),
    ({'version': 'unknown', 'marker': True, 'bowling': 40}, ('40.00', '30', 900, '285.71')),
    ({'version': 'bowl40_v1', 'bowling': 40}, ('40.00', '30', 900, '285.71')),
    ({'bowling': 0, 'baseball': 0, 'basketball': 0}, ('0.00', '0', 0, '0.00')),
    ({'basketball': 1050}, ('40.00', '30', 1050, '300.00')),
    ({'bowling': 1, 'baseball': 2.5, 'snapshot': 25, 'basketball': 0}, ('6.67', '25', 0, '100.00')),
    ({'bowling': 6.0001, 'basketball': 0}, ('40.00', '30', 0, '200.00')),
    *[(options, None) for options in [
        {'bowling': 13}, {'bowling': -1}, {'bowling': 6.001},
        {'baseball': -0.01}, {'baseball': 3.01}, {'basketball': -1}, {'basketball': 1051},
        {'bowling': None}, {'baseball': None}, {'basketball': None},
        {'baseball_source': False}, {'registered': False}, {'next_round': 3}, {'finish': None},
    ]],
])
def test_ranking_only_projection(standings, options, expected):
    nickname = add(standings, **options)
    entries = main.rankings()['entries']
    if expected is None:
        assert not entries
    else:
        entry, = entries
        assert entry['nickname'] == nickname
        assert (entry['bowling'], entry['baseball'], entry['basketball'], entry['total']) == tuple(Decimal(str(v)) for v in expected)
        assert set(entry) == {'nickname', 'bowling', 'baseball', 'basketball', 'finished_at', 'duration_ms', 'total'}


def test_filter_before_limit_and_all_tiebreakers(standings):
    for _ in range(105):
        add(standings, bowling=13, basketball=1050)
    expected = []
    for i in reversed(range(100)):
        # Equal total, then duration, finish time, and finally session ID.
        duration = 1 + i // 40
        second = 10 + (i // 20) % 2
        sid = f'{i:036d}'
        nickname = add(standings, sid=sid, start=f'2026-01-01 00:00:{second-duration:02d}',
                       finish=f'2026-01-01 00:00:{second:02d}')
        expected.append((duration, second, sid, nickname))
    entries = main.rankings()['entries']
    assert len(entries) == 100
    assert [row['nickname'] for row in entries] == [item[3] for item in sorted(expected)]
