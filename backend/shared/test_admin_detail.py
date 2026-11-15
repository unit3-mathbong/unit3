from datetime import date, datetime, timedelta

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient

import analytics
import admin_detail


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
        self.snapshot = None
        self.rollbacks = 0
        self.exits = 0
        self.fail_batch = False

    def connect(self):
        self.connections += 1
        return self

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.exits += 1

    def rollback(self):
        self.rollbacks += 1

    def cursor(self):
        return self

    def execute(self, sql, params=None):
        self.calls.append((sql, params))
        assert sql.startswith(('SELECT ', 'SET ', 'START TRANSACTION'))
        if sql.startswith('START TRANSACTION'):
            self.snapshot = list(self.rows)
        if self.fail_batch and 'id < %s' in sql:
            raise RuntimeError('batch failed')

    def fetchone(self):
        if 'UTC_TIMESTAMP' in self.calls[-1][0]:
            return {'updated_at': NOW}
        if 'MAX(id)' in self.calls[-1][0]:
            return {'high_water': max((row['id'] for row in self.snapshot), default=None)}
        return self.summary

    def fetchall(self):
        sql = self.calls[-1][0]
        if 'GROUP BY type' in sql:
            return self.types
        if 'GROUP BY round_no' in sql:
            return self.rounds
        if 'GROUP BY day' in sql:
            return self.days
        if 'id <= %s' in sql:
            params = self.calls[-1][1]
            if 'id < %s' in sql:
                high_water, before, limit = params[-3:]
            else:
                high_water, limit = params[-2:]
                before = high_water + 1
            return sorted((row for row in self.snapshot
                           if row['id'] <= high_water and row['id'] < before),
                          key=lambda row: row['id'], reverse=True)[:limit]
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


def export(client, params=None, token='Bearer secret'):
    return client.get('/api/admin/detail/export', params=params,
                      headers={'Authorization': token} if token is not None else {})


@pytest.mark.parametrize('token', [None, '', 'Bearer wrong'])
def test_export_auth(api, token):
    client, db = api
    response = export(client, token=token)
    assert response.status_code == 401
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


def test_export_unconfigured_auth(api, monkeypatch):
    client, db = api
    monkeypatch.delenv('ADMIN_TOKEN')
    response = export(client)
    assert response.status_code == 503
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


@pytest.mark.parametrize('params', [
    {'days': 0}, {'days': 91}, {'days': 'x'}, {'days': '1.5'},
    {'round': -1}, {'round': 4}, {'round': 'x'},
    {'type': ''}, {'type': 'A'}, {'type': 'x' * 33}, {'type': "x' OR 1=1"},
    {'session_id': 'bad'},
])
def test_export_validation(api, params):
    client, db = api
    response = export(client, params)
    assert response.status_code == 422
    assert response.headers['cache-control'] == 'no-store'
    assert db.connections == 0


@pytest.fixture
def export_files(monkeypatch):
    files = []
    original = admin_detail.TemporaryFile

    def tracked(*args, **kwargs):
        file = original(*args, **kwargs)
        files.append(file)
        return file

    monkeypatch.setattr(admin_detail, 'TemporaryFile', tracked)
    return files


def test_export_empty_defaults_and_cleanup(api, export_files):
    client, db = api
    response = export(client)
    assert response.status_code == 200
    assert response.json() == {
        'exported_at': '2026-11-12T16:00:00+00:00',
        'filters': {'days': 7, 'round': None, 'type': None, 'session_id': None,
                    'start': None, 'end': None},
        'events': [],
    }
    assert response.headers['cache-control'] == 'no-store'
    assert response.headers['content-type'] == 'application/json'
    assert response.headers['content-disposition'] == 'attachment; filename="admin-events.json"'
    assert int(response.headers['content-length']) == len(response.content)
    assert db.rollbacks == 1 and db.exits == 2
    assert export_files[0].closed


@pytest.mark.parametrize('days,round_no', [(1, 0), (90, 3)])
def test_export_all_batches_filters_and_parity(api, days, round_no, export_files):
    client, db = api
    size = admin_detail.EXPORT_BATCH_SIZE
    payloads = ['{"ok":true}', None, b'{"x":2}', {'x': 3}, '[]', 'invalid']
    db.rows = [event(BIG_ID - i, payloads[i % len(payloads)]) for i in range(size + 7)]
    expected_first = get(client, {'limit': 100}).json()['events']
    db.calls.clear()
    filters = dict(days=days, round=round_no, type='home', session_id=SESSION)
    response = export(client, filters)
    assert response.status_code == 200
    result = response.json()
    assert result['filters'] == {**filters, 'start': None, 'end': None}
    assert len(result['events']) == size + 7
    assert result['events'][:100] == expected_first
    assert [row['id'] for row in result['events']] == [str(BIG_ID - i) for i in range(size + 7)]
    assert db.calls[:3] == [
        ("SET time_zone = '+00:00'", None),
        ('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ', None),
        ('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY', None),
    ]
    params = (NOW - timedelta(days=days), NOW, round_no, 'home', SESSION)
    for sql, values in db.calls[4:]:
        assert values[:5] == params
        assert 'created_at >= %s AND created_at <= %s' in sql
        assert 'round_no = %s AND type = %s AND session_id = %s' in sql
        assert SESSION not in sql and 'home' not in sql
    assert db.calls[5][1] == params + (BIG_ID, size)
    assert db.calls[6][1] == params + (BIG_ID, BIG_ID - size + 1, size)
    assert len(db.calls) == 7
    assert db.rollbacks == 1
    assert export_files[0].closed


def test_export_batch_failure_does_not_return_partial_json(api, export_files):
    client, db = api
    db.rows = [event(i + 1, '{}') for i in range(admin_detail.EXPORT_BATCH_SIZE + 1)]
    db.fail_batch = True
    with pytest.raises(RuntimeError, match='batch failed'):
        export(client)
    assert db.rollbacks == 1 and db.exits == 2
    assert export_files[0].closed


def test_export_serialization_failure_cleanup(api, export_files):
    client, db = api
    db.rows = [event(1, {'invalid': float('nan')})]
    with pytest.raises(ValueError):
        export(client)
    assert db.rollbacks == 1 and db.exits == 2
    assert export_files[0].closed


def test_export_send_failure_closes_file():
    import asyncio
    from tempfile import TemporaryFile

    file = TemporaryFile(mode='w+b')
    file.write(b'{}')
    response = admin_detail.ExportResponse(file)

    async def send(message):
        raise OSError('disconnected')

    async def receive():
        return {'type': 'http.disconnect'}

    async def run():
        await response({'type': 'http', 'asgi': {'spec_version': '2.4'}}, receive, send)

    with pytest.raises(Exception):
        asyncio.run(run())
    assert file.closed


START = '2026-11-12T14:00:00+09:00'
END = '2026-11-12T14:30:00+09:00'
START_UTC = datetime(2026, 11, 12, 5, 0)
END_UTC = datetime(2026, 11, 12, 5, 30)


@pytest.mark.parametrize('request_fn,first', [(get, 2), (export, 4)])
def test_time_range_replaces_days_window(api, request_fn, first):
    client, db = api
    response = request_fn(client, {'start': START, 'end': END})
    assert response.status_code == 200
    for sql, values in db.calls[first:]:
        assert values[:2] == (START_UTC, END_UTC)
        assert 'created_at >= %s AND created_at <= %s' in sql
    if request_fn is export:
        assert response.json()['filters']['start'] == START
        assert response.json()['filters']['end'] == END


@pytest.mark.parametrize('params,bounds', [
    ({'end': END, 'days': 2}, (END_UTC - timedelta(days=2), END_UTC)),
    ({'start': START}, (START_UTC, NOW)),
    ({'end': '2026-11-13T00:00:00Z'}, (NOW - timedelta(days=7), NOW)),
    ({'start': '2026-08-14T16:00:00Z'}, (NOW - timedelta(days=90), NOW)),
])
def test_partial_time_range(api, params, bounds):
    client, db = api
    assert get(client, params).status_code == 200
    assert db.calls[2][1] == bounds


@pytest.mark.parametrize('request_fn', [get, export])
@pytest.mark.parametrize('params', [
    {'start': 'x'}, {'end': 'x'}, {'start': '2026-11-12T14:00'},
    {'end': '2026-11-12T14:00:00'}, {'start': END, 'end': START},
    {'start': '2026-11-12T16:00:01Z'}, {'start': '2026-08-14T15:59:59Z'},
    {'end': '2026-08-01T00:00:00Z', 'start': '2026-05-01T00:00:00Z'},
])
def test_time_range_validation(api, request_fn, params, request):
    client, db = api
    if request_fn is export:
        request.getfixturevalue('export_files')
    response = request_fn(client, params)
    assert response.status_code == 422
    assert response.headers['cache-control'] == 'no-store'
    assert not any('FROM game_events' in sql for sql, _ in db.calls)
