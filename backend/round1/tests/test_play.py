import pytest
from fastapi.testclient import TestClient
import main
from games.bowling.play import throw, simulate


def test_collision_and_gutters():
    for diameter in range(12, 25, 2):
        assert throw(0, diameter) == []
        assert throw(105, diameter) == []
        assert len(throw(53, diameter)) >= 7
        assert len(throw(20, diameter)) < 10


def test_three_turns_validation_retry_and_finish(monkeypatch):
    saves = []
    monkeypatch.setattr(main.db, '_connection_settings', lambda: {})
    monkeypatch.setattr(main.db, 'start_game', lambda _: 123)
    monkeypatch.setattr(main.db, 'save_attempt', lambda *args: None)
    monkeypatch.setattr(main.db, 'save_bowl', lambda *args: saves.append(args))
    with TestClient(main.app) as client:
        game = client.post('/api/games').json()
        url = f"/api/games/{game['id']}"
        assert client.post(url + '/bowl', json={'position': 53, 'turn': 1}).status_code == 409
        radius = main.sessions[game['id']].game.problem.answer
        response = client.post(url + '/ball-size', json={'answer': radius}).json()
        assert len(response['problem']['play_pins']) == 10
        assert response['problem']['ball_diameter'] == radius * 2
        for position in [1.5, -1, 106]:
            assert client.post(url + '/bowl', json={'position': position, 'turn': 1}).status_code == 422
        assert client.post(url + '/bowl', json={'position': 53, 'turn': 2}).status_code == 409
        for turn in range(1, 4):
            body = {'position': 53, 'turn': turn}
            result = client.post(url + '/bowl', json=body).json()
            assert client.post(url + '/bowl', json=body).json() == result
            assert len(saves) == turn
            assert result['stage'] == ('finished' if turn == 3 else 'playing')
            assert client.post(url + '/bowl', json={'position': 0, 'turn': turn}).status_code == 409
        assert result['score'] == 10 + result['pins_total']
        assert result['pins_total'] == 3 * len(throw(53, radius * 2))
        assert saves[-1][-1] is True
        assert client.post(url + '/bowl', json={'position': 53, 'turn': 4}).status_code == 422


def test_failed_save_does_not_consume_turn(monkeypatch):
    monkeypatch.setattr(main.db, '_connection_settings', lambda: {})
    monkeypatch.setattr(main.db, 'start_game', lambda _: 124)
    monkeypatch.setattr(main.db, 'save_attempt', lambda *args: None)
    def fail(*args):
        raise RuntimeError('offline')
    monkeypatch.setattr(main.db, 'save_bowl', fail)
    with TestClient(main.app) as client:
        game = client.post('/api/games').json()
        url = f"/api/games/{game['id']}"
        radius = main.sessions[game['id']].game.problem.answer
        client.post(url + '/ball-size', json={'answer': radius})
        with pytest.raises(RuntimeError):
            client.post(url + '/bowl', json={'position': 53, 'turn': 1})
        assert main.sessions[game['id']].throws == []
        monkeypatch.setattr(main.db, 'save_bowl', lambda *args: None)
        assert client.post(url + '/bowl', json={'position': 53, 'turn': 1}).status_code == 200


def test_contacts_drive_falling_and_replay_is_deterministic():
    result = simulate(53, 20)
    assert result == simulate(53, 20)
    assert any(contact['from'] != 0 for contact in result['contacts'])
    assert result['contacts'][0]['t'] > .4
    assert all(body['tilt'] == 0 for body in result['frames'][0]['bodies'])
    for contact in result['contacts']:
        before = [frame for frame in result['frames'] if frame['t'] < contact['t']]
        assert all(frame['bodies'][contact['pin']]['tilt'] == 0 for frame in before)
    assert sorted(result['fallen']) == sorted(body['id'] for body in result['frames'][-1]['bodies'] if body['tilt'] > 0)
    for frame in result['frames']:
        assert len(frame['bodies']) == 11
        for body in frame['bodies']:
            assert all(__import__('math').isfinite(value) for value in body.values())


def test_gutter_never_transfers_impulse():
    result = simulate(0, 20)
    assert result['gutter']
    assert result['contacts'] == []
    assert result['fallen'] == []
    assert all(body['tilt'] == 0 for frame in result['frames'] for body in frame['bodies'])


@pytest.mark.parametrize('diameter', range(12, 25, 2))
def test_aiming_skill_and_symmetric_impacts(diameter):
    center = len(throw(53, diameter))
    edge = len(throw(15, diameter))
    pocket = len(throw(50, diameter))
    assert center >= 7
    assert pocket == 10
    assert edge < center <= pocket
    for x in (25, 35, 43, 48, 50):
        assert len(throw(x, diameter)) == len(throw(106 - x, diameter))


@pytest.mark.parametrize('correct_on', [1, 2, 3, None])
def test_forty_point_scoring_and_pin_count(monkeypatch, correct_on):
    saves = []
    monkeypatch.setattr(main.db, '_connection_settings', lambda: {})
    monkeypatch.setattr(main.db, 'start_game', lambda _: 125)
    monkeypatch.setattr(main.db, 'save_attempt', lambda *args: None)
    monkeypatch.setattr(main.db, 'save_bowl', lambda *args: saves.append(args))
    with TestClient(main.app) as client:
        game = client.post('/api/games').json()
        url = f"/api/games/{game['id']}"
        radius = main.sessions[game['id']].game.problem.answer
        for attempt in range(1, 4):
            size = client.post(url + '/ball-size', json={'answer': radius if attempt == correct_on else -1}).json()
            if size['stage'] == 'split':
                break
        bonus = 10 if correct_on else 0
        assert size['points'] == bonus
        assert size['problem']['ball_points'] == bonus
        total = 0
        for turn, x in enumerate([50, 0, 25], 1):
            result = client.post(url + '/bowl', json={'position': x, 'turn': turn}).json()
            assert result['points'] == len(result['fallen'])
            total += len(result['fallen'])
            assert result['score'] == bonus + total
        assert result['split_points'] == total
        assert result['max_score'] == 40
        assert saves[-1][4:6] == (bonus, total)
