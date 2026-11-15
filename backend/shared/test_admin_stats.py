"""Admin log contract, using only the opt-in disposable Docker MySQL fixture."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

import analytics
from test_sql_integrity import mysql


AUTH = {'Authorization': 'Bearer secret'}
NOW = datetime.fromtimestamp(1794484800, timezone.utc)  # the seeded fixture's clock


def kst(delta):
    return (NOW + delta).astimezone(timezone(timedelta(hours=9))).isoformat()


def client_for(monkeypatch, connect):
    monkeypatch.setenv('ADMIN_TOKEN', 'secret')
    monkeypatch.setattr(analytics, 'router', APIRouter())
    app = FastAPI()
    analytics.install(app, connect)
    return TestClient(app)


@pytest.fixture(scope='module')
def seeded(mysql):
    _, raw_connect, _ = mysql

    def connect():
        db = raw_connect()
        with db.cursor() as c:
            c.execute("SET time_zone = '+00:00'")
            c.execute('SET timestamp = 1794484800')
        return db

    analytics.initialize(connect)
    with connect() as db, db.cursor() as c:
        c.execute("""INSERT INTO game_sessions (id, started_at, finished_at, next_round) VALUES
            ('stale', CURRENT_TIMESTAMP(3) - INTERVAL 6 HOUR - INTERVAL 1 SECOND, NULL, 1),
            ('boundary', CURRENT_TIMESTAMP(3) - INTERVAL 6 HOUR, NULL, 1),
            ('recent', CURRENT_TIMESTAMP(3) - INTERVAL 6 HOUR + INTERVAL 1 SECOND, NULL, 1),
            ('completed', CURRENT_TIMESTAMP(3) - INTERVAL 7 HOUR, CURRENT_TIMESTAMP(3), 4)""")
        c.executemany('INSERT INTO game_sessions (id, started_at) VALUES (%s, CURRENT_TIMESTAMP(3))',
                      [(f'new-{i:03}',) for i in range(205)])
        db.commit()
    return connect


@pytest.fixture
def api(seeded, monkeypatch):
    with client_for(monkeypatch, seeded) as client:
        yield client


def get(client, path='stats', **params):
    response = client.get('/api/admin/' + path, params=params, headers=AUTH)
    assert response.status_code == 200, response.text
    assert response.headers['cache-control'] == 'no-store'
    return response.json()


def test_strict_boundary_completed_and_summary(api):
    filtered = get(api, 'export')
    unfiltered = get(api, 'export', hide_stale=False)
    ids = {row['id'] for row in filtered['logs']}
    assert {'boundary', 'recent', 'completed'} <= ids
    assert 'stale' not in ids
    assert len(filtered['logs']) == 208
    assert len(unfiltered['logs']) == 209
    assert {row['id'] for row in unfiltered['logs']} - ids == {'stale'}
    assert {k: v for k, v in filtered.items() if k != 'logs'} == {
        k: v for k, v in unfiltered.items() if k != 'logs'}
    assert filtered['starts'] == 209 and filtered['completions'] == 1
    assert filtered['average_seconds'] == 25200
    rows = {row['id']: row for row in filtered['logs']}
    assert rows['boundary']['duration_ms'] == 21600000
    assert rows['recent']['duration_ms'] == 21599000
    assert rows['completed']['duration_ms'] == 25200000
    assert all(row['total'] == 0 for row in filtered['logs'])


@pytest.mark.parametrize('hide_stale,total', [(True, 208), (False, 209)])
def test_pagination_order_and_export(api, hide_stale, total):
    pages = [get(api, page=n, hide_stale=hide_stale) for n in (1, 2, 3)]
    assert [len(page['logs']) for page in pages] == [100, 100, total - 200]
    for n, page in enumerate(pages, 1):
        assert page['pagination'] == dict(page=n, page_size=100, total=total, total_pages=3)
    rows = [row for page in pages for row in page['logs']]
    assert rows == sorted(rows, key=lambda row: (row['started_at'], row['id']), reverse=True)
    assert len({row['id'] for row in rows}) == total
    assert get(api, page=999999, hide_stale=hide_stale) == pages[-1]
    exported = get(api, 'export', hide_stale=hide_stale)
    assert exported['logs'] == rows
    assert {k: v for k, v in exported.items() if k != 'logs'} == {
        k: v for k, v in pages[0].items() if k not in ('logs', 'pagination')}


@pytest.mark.parametrize('start,end,ids', [
    (timedelta(hours=-7, minutes=-30), timedelta(hours=-6, minutes=-30), {'completed'}),
    (timedelta(hours=-7), timedelta(hours=-7), {'completed'}),
    (timedelta(hours=-6, seconds=-1), timedelta(hours=-6, seconds=1), {'stale', 'boundary', 'recent'}),
    (timedelta(hours=-7, seconds=1), timedelta(hours=-6, seconds=-2), set()),
])
def test_time_range_filters_logs_only(api, start, end, ids):
    unfiltered = get(api, 'export', hide_stale=False)
    params = dict(hide_stale=False, start=kst(start), end=kst(end))
    exported = get(api, 'export', **params)
    assert {row['id'] for row in exported['logs']} == ids
    assert {k: v for k, v in exported.items() if k != 'logs'} == {
        k: v for k, v in unfiltered.items() if k != 'logs'}
    page = get(api, **params)
    assert page['logs'] == exported['logs']
    assert page['pagination']['total'] == len(ids)


def test_open_ended_time_range_combines_with_stale_filter(api):
    since = get(api, 'export', start=kst(timedelta(hours=-6)))
    assert len(since['logs']) == 207 and 'completed' not in {row['id'] for row in since['logs']}
    until = get(api, 'export', end=kst(timedelta(hours=-6)))
    assert {row['id'] for row in until['logs']} == {'boundary', 'completed'}


@pytest.mark.parametrize('path', ['stats', 'export'])
@pytest.mark.parametrize('token', [None, 'wrong', 'Bearer wrong'])
def test_auth_without_database(monkeypatch, path, token):
    def forbidden():
        pytest.fail('unauthorized request reached database')
    with client_for(monkeypatch, forbidden) as client:
        response = client.get('/api/admin/' + path,
                              headers={} if token is None else {'Authorization': token})
        assert response.status_code == 401
        assert response.headers['cache-control'] == 'no-store'
        monkeypatch.delenv('ADMIN_TOKEN')
        response = client.get('/api/admin/' + path, headers=AUTH)
        assert response.status_code == 503
        assert response.headers['cache-control'] == 'no-store'


@pytest.mark.parametrize('params', [{'page': 0}, {'page': -1}, {'page': 'x'},
                                  {'page': '1.5'}, {'hide_stale': 'x'},
                                  {'start': 'x'}, {'end': '2026-11-12T14:00'},
                                  {'start': '2026-11-12T14:30:00+09:00',
                                   'end': '2026-11-12T14:00:00+09:00'}])
def test_validation_without_database(monkeypatch, params):
    def forbidden():
        pytest.fail('invalid request reached database')
    with client_for(monkeypatch, forbidden) as client:
        response = client.get('/api/admin/stats', params=params, headers=AUTH)
        assert response.status_code == 422
        assert response.headers['cache-control'] == 'no-store'


def test_empty_pagination(mysql, monkeypatch):
    _, connect, _ = mysql
    # Connection-local temporary table keeps the seeded disposable data intact.
    def empty_connect():
        db = connect()
        with db.cursor() as c:
            c.execute('''CREATE TEMPORARY TABLE game_sessions (
                id CHAR(36), started_at TIMESTAMP, finished_at TIMESTAMP NULL, next_round INT)''')
        return db
    analytics.initialize(connect)
    with client_for(monkeypatch, empty_connect) as client:
        result = get(client, page=50)
        assert result['logs'] == []
        assert result['pagination'] == dict(page=1, page_size=100, total=0, total_pages=1)
