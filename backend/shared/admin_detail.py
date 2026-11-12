import json
from datetime import timedelta, timezone
from tempfile import TemporaryFile
from uuid import UUID

from fastapi import Header, Query
from starlette.responses import StreamingResponse


EXPORT_BATCH_SIZE = 1000
EVENT_COLUMNS = ('SELECT id, session_id, visitor_id, round_no AS round, type, '
                 'client_ms, payload, created_at')


class ExportResponse(StreamingResponse):
    def __init__(self, file):
        self.file = file
        super().__init__(self.chunks(), media_type='application/json', headers={
            'Content-Disposition': 'attachment; filename="admin-events.json"',
            'Cache-Control': 'no-store',
            'Content-Length': str(file.seek(0, 2)),
        })
        file.seek(0)

    def chunks(self):
        while chunk := self.file.read(64 * 1024):
            yield chunk

    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            self.file.close()


def event_filter(now, days, round, type, session_id):
    conditions = ['created_at >= %s', 'created_at <= %s']
    params = [now - timedelta(days=days), now]
    for column, value in (('round_no', round), ('type', type),
                          ('session_id', str(session_id) if session_id else None)):
        if value is not None:
            conditions.append(f'{column} = %s')
            params.append(value)
    return ' FROM game_events WHERE ' + ' AND '.join(conditions), params


def serialized_event(row):
    return {**row, 'id': str(row['id']), 'payload': decoded_payload(row['payload']),
            'created_at': row['created_at'].replace(tzinfo=timezone.utc).isoformat()}


def decoded_payload(value):
    if isinstance(value, (str, bytes, bytearray)):
        try:
            value = json.loads(value)
        except (ValueError, UnicodeError):
            return None
    return value if isinstance(value, dict) else None


def install(app, connect, authorize):
    @app.get('/api/admin/detail/export')
    def export(
        authorization: str = Header(default=''),
        days: int = Query(default=7, ge=1, le=90),
        round: int | None = Query(default=None, ge=0, le=3),
        type: str | None = Query(default=None, pattern=r'^[a-z0-9_]{1,32}$'),
        session_id: UUID | None = Query(default=None),
    ):
        authorize(authorization)
        file = TemporaryFile(mode='w+b')
        try:
            # Finish the snapshot before sending headers: query/serialization/disk
            # failures cannot look like a successful, silently truncated export.
            with connect() as db:
                try:
                    with db.cursor() as c:
                        c.execute("SET time_zone = '+00:00'")
                        c.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
                        c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
                        c.execute('SELECT UTC_TIMESTAMP(3) updated_at')
                        now = c.fetchone()['updated_at']
                        where, params = event_filter(now, days, round, type, session_id)
                        c.execute('SELECT MAX(id) high_water' + where, tuple(params))
                        high_water = c.fetchone()['high_water']
                        metadata = {'exported_at': now.replace(tzinfo=timezone.utc).isoformat(),
                                    'filters': {'days': days, 'round': round, 'type': type,
                                                'session_id': str(session_id) if session_id else None}}
                        file.write(json.dumps(metadata).encode()[:-1] + b',"events":[')
                        before = None
                        first = True
                        while high_water is not None:
                            batch_where = where + ' AND id <= %s'
                            batch_params = params + [high_water]
                            if before is not None:
                                batch_where += ' AND id < %s'
                                batch_params.append(before)
                            c.execute(EVENT_COLUMNS + batch_where + ' ORDER BY id DESC LIMIT %s',
                                      tuple(batch_params + [EXPORT_BATCH_SIZE]))
                            rows = c.fetchall()
                            for row in rows:
                                data = json.dumps(serialized_event(row), ensure_ascii=False,
                                                  allow_nan=False).encode('utf-8')
                                file.write((b'' if first else b',') + data)
                                first = False
                            if len(rows) < EXPORT_BATCH_SIZE:
                                break
                            before = rows[-1]['id']
                        file.write(b']}')
                finally:
                    db.rollback()
            return ExportResponse(file)
        except BaseException:
            file.close()
            raise

    @app.get('/api/admin/detail')
    def detail(
        authorization: str = Header(default=''),
        days: int = Query(default=7, ge=1, le=90),
        round: int | None = Query(default=None, ge=0, le=3),
        type: str | None = Query(default=None, pattern=r'^[a-z0-9_]{1,32}$'),
        session_id: UUID | None = Query(default=None),
        before_id: int | None = Query(default=None, gt=0),
        limit: int = Query(default=50, ge=1, le=100),
    ):
        authorize(authorization)
        with connect() as db, db.cursor() as c:
            # TIMESTAMP reads and bound datetime comparisons must use UTC,
            # regardless of the database's default session timezone.
            c.execute("SET time_zone = '+00:00'")
            c.execute('SELECT UTC_TIMESTAMP(3) updated_at')
            now = c.fetchone()['updated_at']
            where, params = event_filter(now, days, round, type, session_id)
            c.execute('SELECT COUNT(*) events, COUNT(DISTINCT session_id) sessions, '
                      'COUNT(DISTINCT visitor_id) visitors, '
                      'COALESCE(SUM(session_id IS NULL), 0) sessionless' + where, tuple(params))
            summary = {key: int(value) for key, value in c.fetchone().items()}
            c.execute('SELECT type, COUNT(*) count' + where +
                      ' GROUP BY type ORDER BY count DESC, type LIMIT 100', tuple(params))
            types = c.fetchall()
            c.execute('SELECT round_no AS round, COUNT(*) count' + where +
                      ' GROUP BY round_no ORDER BY round_no', tuple(params))
            rounds = c.fetchall()
            c.execute("SELECT DATE(CONVERT_TZ(created_at,'+00:00','+09:00')) day, COUNT(*) count" +
                      where + ' GROUP BY day ORDER BY day DESC', tuple(params))
            daily = c.fetchall()
            event_where = where
            event_params = list(params)
            if before_id is not None:
                event_where += ' AND id < %s'
                event_params.append(before_id)
            c.execute(EVENT_COLUMNS + event_where +
                      ' ORDER BY id DESC LIMIT %s', tuple(event_params + [limit + 1]))
            rows = c.fetchall()
        events = [serialized_event(row) for row in rows[:limit]]
        return {'summary': summary, 'types': types, 'rounds': rounds, 'days': daily,
                'events': events,
                'next_cursor': events[-1]['id'] if len(rows) > limit else None,
                'updated_at': now.replace(tzinfo=timezone.utc)}
