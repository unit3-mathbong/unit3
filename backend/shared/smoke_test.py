"""Run against the Compose stack; remove only records created by this check."""


def cleanup(connect, sid):
    if not sid:
        return
    # Binding finds partial creations even when their HTTP response was lost.
    with connect() as db, db.cursor() as cursor:
        cursor.execute('DELETE FROM tournament_registrations WHERE session_id=%s', (sid,))
        cursor.execute('DELETE FROM session_results WHERE session_id=%s', (sid,))
        cursor.execute('DELETE a FROM round1_attempts a JOIN round1_games g ON g.id=a.game_id WHERE g.session_id=%s', (sid,))
        cursor.execute('DELETE FROM round1_games WHERE session_id=%s', (sid,))
        cursor.execute('SELECT record_id FROM round2_verified WHERE session_id=%s AND record_id IS NOT NULL', (sid,))
        baseball_ids = [row['record_id'] for row in cursor.fetchall()]
        cursor.execute('DELETE FROM round2_verified WHERE session_id=%s', (sid,))
        for record_id in baseball_ids:
            cursor.execute('DELETE FROM round2_rankings WHERE id=%s', (record_id,))
        cursor.execute('DELETE r FROM round3_game_results r JOIN round3_game_starts s ON s.submission_id=r.submission_id WHERE s.session_id=%s', (sid,))
        cursor.execute('DELETE FROM round3_game_starts WHERE session_id=%s', (sid,))
        cursor.execute('DELETE FROM game_sessions WHERE id=%s', (sid,))
        db.commit()


if __name__ == "__main__":
    from itertools import permutations
    import httpx
    from main import connect

    api = httpx.Client(base_url='http://front', timeout=20)
    sid = None
    records = {}
    try:
        for path in ['/', '/round1/', '/round2/', '/round3/', '/sprites/ball.png', '/round2/dist/main.css']:
            assert api.get(path).status_code == 200, path
        sid = api.post('/api/sessions', json={}).json()['id']
        assert api.post(f'/api/sessions/{sid}/register', json={'nickname': 'smoke-test'}).status_code == 409
        game = api.post('/round1/api/games', json={'session_id': sid}).json()
        records[1] = game['number']
        for _ in range(3):
            response = api.post(f"/round1/api/games/{game['id']}/ball-size", json={'answer': -999})
            assert response.status_code == 200, response.text
        assert len(response.json()['problem']['play_pins']) == 10
        for turn in range(1, 4):
            response = api.post(f"/round1/api/games/{game['id']}/bowl", json={'aim': 0, 'turn': turn})
            assert response.status_code == 200, response.text
            assert len(response.json()['fallen']) == 0
        assert response.json()['stage'] == 'finished'
        assert api.post(f'/api/sessions/{sid}/rounds/1', json={'record_id': records[1], 'proof': 'wrong-proof-value'}).status_code == 403
        baseball = api.post('/round2/api/games', json={'session_id': sid}).json()
        answers = [round((p['a']**2+p['b']**2)**.5) for p in baseball['problems']]
        answers[2] = 999
        # Choose collision-free launch times within the game's elapsed window.
        import sys
        sys.path.insert(0, '/app/round2')
        from obstacles import collision
        launch_times = []
        for i, answer in enumerate(answers):
            launch_times.append(next(t for t in range(launch_times[-1] if launch_times else 0, 30000, 10)
                                     if not collision(baseball['obstacle_seed'], i, t, answer, round((baseball['problems'][i]['a']**2 + baseball['problems'][i]['b']**2)**.5))))
        with connect() as db, db.cursor() as cursor:
            cursor.execute('UPDATE round2_verified SET started_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 30 SECOND) WHERE id=%s', (baseball['id'],))
            db.commit()
        response = api.post('/round2/api/games/finish', json={'game_id': baseball['id'], 'nickname': 'smoke-test', 'answers': answers, 'launch_times': launch_times})
        assert response.status_code == 201, response.text
        assert response.json()['score'] == 20
        records[2] = response.json()['id']
        assert api.post(f'/api/sessions/{sid}/rounds/2', json={'record_id': records[2], 'proof': 'invalid-proof-value'}).status_code == 403
        response = api.post('/round3/api/games/start', json={'session_id': sid})
        assert response.status_code == 200, response.text
        basketball_id = response.json()['submission_id']
        response = api.post('/round3/api/games', json={'submission_id': basketball_id, 'randomized': True, 'nickname': 'smoke-test', 'rounds': [[{'a': -2, 'b': .1}] * 3] * 3})
        assert response.status_code == 201, response.text
        records[3] = response.json()['id']
        proofs = {1: game['id'], 2: baseball['id'], 3: basketball_id}
        for order in permutations((1, 2, 3)):
            with connect() as db, db.cursor() as cursor:
                cursor.execute('DELETE FROM session_results WHERE session_id=%s', (sid,))
                cursor.execute('UPDATE game_sessions SET next_round=1, finished_at=NULL WHERE id=%s', (sid,))
                db.commit()
            for index, number in enumerate(order):
                for _ in range(2):
                    response = api.post(f'/api/sessions/{sid}/rounds/{number}', json={'record_id': records[number], 'proof': proofs[number]})
                    assert response.status_code == 200, response.text
                state = api.get(f'/api/sessions/{sid}').json()
                assert {r['round_no'] for r in state['results']} == set(order[:index + 1])
                assert bool(state['finished_at']) == (index == 2)
                assert (state['next_round'] == 4) == (index == 2)
                if index < 2:
                    assert api.post(f'/api/sessions/{sid}/register', json={'nickname': 'smoke-test'}).status_code == 409
        result = api.get(f'/api/sessions/{sid}').json()
        assert result['next_round'] == 4 and result['finished_at']
        assert [r['score'] for r in result['results']] == [0, 20, 0]
        assert not any(e['nickname'] == 'smoke-test' for e in api.get('/api/rankings').json()['entries'])
        assert api.post(f'/api/sessions/{sid}/register', json={'nickname': '   '}).status_code == 422
        for _ in range(2):
            assert api.post(f'/api/sessions/{sid}/register', json={'nickname': 'smoke-test'}).status_code == 200
        assert api.post(f'/api/sessions/{sid}/register', json={'nickname': 'different'}).status_code == 409
        entries = api.get('/api/rankings').json()['entries']
        assert all('id' not in entry for entry in entries)
        entry = next(e for e in entries if e['nickname'] == 'smoke-test')
        assert float(entry['total']) == 66.67 and entry['nickname'] == 'smoke-test'
        assert entry['baseball'] == 20 and float(entry['bowling']) == 0
        assert entry['duration_ms'] >= 0
        assert entries == sorted(entries, key=lambda row: (-float(row['total']), row['duration_ms'], row['finished_at']))
        with connect() as db, db.cursor() as cursor:
            cursor.execute("SELECT DATETIME_PRECISION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='game_sessions' AND COLUMN_NAME='started_at'")
            assert cursor.fetchone()['DATETIME_PRECISION'] == 3
            cursor.execute("SELECT COUNT(*) AS count FROM round1_attempts WHERE game_id=%s AND problem_code='BOWL40'", (records[1],))
            assert cursor.fetchone()['count'] == 3
        print('PASS: static pages, three game APIs, MySQL storage, all six play orders, retry, final results')
    finally:
        try:
            cleanup(connect, sid)
        finally:
            api.close()
