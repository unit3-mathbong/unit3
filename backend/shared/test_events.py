import json

import pytest
from pydantic import ValidationError

from analytics import EVENT_DATA_BYTES, Events, event_rows

SESSION = '11111111-1111-4111-8111-111111111111'


def test_event_rows_keep_session_round_and_korean_payload():
    payload = Events(session_id=SESSION, events=[
        {'round': 0, 'type': 'buddy_toss', 't': 1234, 'data': {'vx': 310.5, 'vy': -42}},
        {'round': 2, 'type': 'error', 't': 2000, 'data': {'message': '다시 시도'}},
        {'type': 'session_start', 't': 0},
    ])
    rows = event_rows(payload)
    assert rows[0][:5] == (SESSION, None, 0, 'buddy_toss', 1234)
    assert json.loads(rows[0][5]) == {'vx': 310.5, 'vy': -42}
    assert '다시 시도' in rows[1][5]
    assert rows[2] == (SESSION, None, 0, 'session_start', 0, None)


@pytest.mark.parametrize('events', [
    [],
    [{'type': 'ok', 't': 0}] * 51,
    [{'type': 'Bad-Type', 't': 0}],
    [{'type': 'x' * 33, 't': 0}],
    [{'type': 'ok', 't': -1}],
    [{'type': 'ok', 't': 0, 'round': 4}],
    [{'type': 'ok', 't': 0, 'data': {'blob': 'x' * EVENT_DATA_BYTES}}],
    [{'type': 'ok', 't': 0, 'data': {'value': float('nan')}}],
    [{'type': 'ok', 't': 0, 'data': [1, 2]}],
])
def test_events_reject_untrusted_shapes(events):
    with pytest.raises(ValidationError):
        Events(events=events)


def test_events_reject_malformed_session():
    with pytest.raises(ValidationError):
        Events(session_id='not-a-uuid', events=[{'type': 'ok', 't': 0}])
