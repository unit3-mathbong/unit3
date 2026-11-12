from datetime import date, datetime, timedelta

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

import analytics


NOW = datetime(2026, 11, 12, 16, 0, 0)
SESSION = '11111111-1111-4111-8111-111111111111'
BIG_ID = 18446744073709551615


class FakeDB:
    def __init__(self):
        self.calls = []
        self.connections = 0
        self.rows = []
        self.summary = dict(events=0, sessions=0, visitors=0, sessionless=0)
        self.types = []
        self.rounds = []
        self.days = []

    def connect(self):
        self.connections += 1
        return self

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def cursor(self):
        return self

    def execute(self, sql, params=None):
        self.calls.append((sql, params))
        assert sql.startswith(('SELECT ', 'SET time_zone'))

    def fetchone(self):
        if 'UTC_TIMESTAMP' in self.calls[-1][0]:
            return {'updated_at': NOW}
        return self.summary

    def fetchall(self):
        sql = self.calls[-1][0]
        if 'GROUP BY type' in sql:
            return self.types
        if 'GROUP BY round_no' in sql:
            return self.rounds
        if 'GROUP BY day' in sql:
            return self.days
        return self.rows


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv('ADMIN_TOKEN', 'secret')
    monkeypatch.setattr(analytics, 'router', APIRouter())
    db = FakeDB()
    app = FastAPI()
    analytics.install(app, db.connect)
    with TestClient(app) as client:
        yield client, db


def get(client, params=None, token='Bearer secret'):
    return client.get('/api/admin/detail', params=params,
                      headers={'Authorization': token} if token is not None else {})


@pytest.mark.parametrize('token', [None, '', 'Bearer wrong', 'secret'])
def test_auth_precedes_database(api, token):
    client, db = api
    response = get(client, token=token)
    assert response.status_code == 401
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


def test_unconfigured_auth(api, monkeypatch):
    client, db = api
    monkeypatch.delenv('ADMIN_TOKEN')
    response = get(client)
    assert response.status_code == 503
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


@pytest.mark.parametrize('params', [
    {'days': 0}, {'days': 91}, {'days': 'x'}, {'days': '1.5'},
    {'round': -1}, {'round': 4}, {'round': 'x'},
    {'type': ''}, {'type': 'A'}, {'type': 'x' * 33}, {'type': "x' OR 1=1"},
    {'session_id': 'bad'}, {'before_id': 0}, {'before_id': -1},
    {'before_id': '1.5'}, {'limit': 0}, {'limit': 101}, {'limit': 'x'},
])
def test_validation(api, params):
    client, db = api
    response = get(client, params)
    assert response.status_code == 422
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


def test_empty_defaults(api):
    client, db = api
    response = get(client)
    assert response.status_code == 200
    assert response.headers['cache-control'] == 'no-store'
    assert response.json() == {
        'summary': db.summary, 'types': [], 'rounds': [], 'days': [],
        'events': [], 'next_cursor': None, 'updated_at': '2026-11-12T16:00:00+00:00',
    }
    assert db.calls[0] == ("SET time_zone = '+00:00'", None)
    assert db.calls[2][1] == (NOW - timedelta(days=7), NOW)
    assert db.calls[-1][1][-1] == 51


@pytest.mark.parametrize('days,round_no,limit', [(1, 0, 1), (90, 3, 100)])
def test_filters_are_parameterized_and_cursor_only_affects_events(api, days, round_no, limit):
    client, db = api
    response = get(client, dict(days=days, round=round_no, limit=limit, type='x_1',
                               session_id=SESSION, before_id=BIG_ID))
    assert response.status_code == 200
    params = (NOW - timedelta(days=days), NOW, round_no, 'x_1', SESSION)
    for sql, values in db.calls[2:6]:
        assert values == params
        assert 'created_at >= %s AND created_at <= %s' in sql
        assert 'round_no = %s AND type = %s AND session_id = %s' in sql
        assert 'id <' not in sql
        assert SESSION not in sql and 'x_1' not in sql
    assert 'COUNT(DISTINCT session_id)' in db.calls[2][0]
    assert 'COUNT(DISTINCT visitor_id)' in db.calls[2][0]
    assert 'SUM(session_id IS NULL)' in db.calls[2][0]
    assert 'LIMIT 100' in db.calls[3][0]
    assert "CONVERT_TZ(created_at,'+00:00','+09:00')" in db.calls[5][0]
    assert db.calls[-1][1] == params + (BIG_ID, limit + 1)
    assert 'AND id < %s ORDER BY id DESC LIMIT %s' in db.calls[-1][0]


def event(id, payload):
    return dict(id=id, session_id=None, visitor_id=None, round=0,
                type='home', client_ms=4294967295, payload=payload, created_at=NOW)


def test_pagination_and_sessionless_aggregates(api):
    client, db = api
    db.rows = [event(BIG_ID, '{"x":1}'), event(BIG_ID - 1, None), event(1, '{}')]
    db.summary = dict(events=3, sessions=0, visitors=0, sessionless=3)
    db.types = [{'type': 'home', 'count': 3}]
    db.rounds = [{'round': 0, 'count': 3}]
    db.days = [{'day': date(2026, 11, 13), 'count': 3}]
    result = get(client, {'limit': 2}).json()
    assert result['summary'] == db.summary
    assert result['types'] == db.types and result['rounds'] == db.rounds
    assert result['days'] == [{'day': '2026-11-13', 'count': 3}]
    assert [row['id'] for row in result['events']] == [str(BIG_ID), str(BIG_ID - 1)]
    assert result['next_cursor'] == str(BIG_ID - 1)
    assert result['events'][0] == {
        **event(str(BIG_ID), {'x': 1}), 'created_at': '2026-11-12T16:00:00+00:00',
    }
    assert result['events'][1]['payload'] is None
    db.rows = [event(1, '{}')]
    result = get(client, {'limit': 2, 'before_id': result['next_cursor']}).json()
    assert result['next_cursor'] is None
    assert result['events'][0]['id'] == '1'


@pytest.mark.parametrize('payload,expected', [
    ('{"ok":true}', {'ok': True}), (b'{"x":2}', {'x': 2}),
    ({'x': 3}, {'x': 3}), (None, None), ('null', None),
    ('[]', None), ('42', None), ('invalid', None),
])
def test_payload_decoding_and_exact_limit(api, payload, expected):
    client, db = api
    db.rows = [event(BIG_ID, payload)]
    result = get(client, {'limit': 1}).json()
    assert result['events'][0]['payload'] == expected
    assert result['next_cursor'] is None
