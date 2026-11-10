"""Opt-in disposable Docker MySQL regression; never uses application DB settings."""
import os
import importlib.util
from pathlib import Path
import subprocess
import time
import sys
from itertools import permutations
from uuid import uuid4

import pytest
import pymysql
from fastapi import HTTPException
import main


@pytest.fixture(scope='module')
def mysql():
    if os.getenv('DISPOSABLE_MYSQL_TEST') != '1':
        pytest.skip('requires disposable Docker MySQL')
    name = 'integrity-test-' + uuid4().hex
    def sql(statement):
        return subprocess.run(['docker', 'exec', '-i', name, 'mysql', '-uroot', '-ptest-only', '-N', 'test'],
                              input=statement, text=True, capture_output=True, check=True).stdout.strip()
    subprocess.run(['docker', 'run', '-d', '--rm', '--name', name,
                    '-p', '127.0.0.1::3306', '-e', 'MYSQL_ROOT_PASSWORD=test-only', '-e', 'MYSQL_DATABASE=test', 'mysql:8.4'], check=True, capture_output=True)
    try:
        for _ in range(90):
            try:
                sql('SELECT 1;')
                break
            except subprocess.CalledProcessError:
                time.sleep(1)
        schema = (Path(__file__).resolve().parents[2] / 'db/schema.sql').read_text()
        sql(schema)
        sql(schema)  # Fresh schema is repeatable, with no row replacement.
        port = int(subprocess.check_output(['docker', 'port', name, '3306'], text=True).strip().split(':')[-1])
        def connect():
            return pymysql.connect(host='127.0.0.1', port=port, user='root', password='test-only', database='test', cursorclass=pymysql.cursors.DictCursor)
        sql('CREATE TABLE tournament_registrations (session_id CHAR(36) PRIMARY KEY, nickname VARCHAR(12) NOT NULL);')
        yield sql, connect, port
    finally:
        subprocess.run(['docker', 'rm', '-f', name], check=True, capture_output=True)


def test_disposable_mysql_eligibility(mysql, monkeypatch):
    sql, connect, port = mysql
    monkeypatch.setattr(main, 'connect', connect)
    sql('ALTER TABLE round1_games DROP COLUMN scoring_version, DROP COLUMN session_id;')
    spec = importlib.util.spec_from_file_location('migration_db', Path(__file__).resolve().parents[1] / 'round1/db.py')
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    migration.connect = lambda: pymysql.connect(host='127.0.0.1', port=port, user='root', password='test-only', database='test', cursorclass=pymysql.cursors.DictCursor)
    migration.initialize()
    migration.initialize()
    sql("""INSERT INTO game_sessions(id,next_round,finished_at) VALUES ('s',4,NOW());
        INSERT INTO round1_games(id,public_id,started_at,finished_at,score) VALUES (1,'p',NOW(),NOW(),6);
        INSERT INTO round2_rankings(id,nickname,score,completion_time_seconds) VALUES (1,'n',2.5,1);
        INSERT INTO round2_verified(id,problems,answers,record_id) VALUES ('v','[]','[]',1);
        INSERT INTO round3_game_results(id,submission_id,nickname,points,goals,grade,shots) VALUES(1,'u','n',1050,3,'S','[]');
        INSERT INTO session_results VALUES ('s',1,1,6),('s',2,1,25),('s',3,1,1050);""")
    query = f'SELECT ROUND(r1.score * 40 / ({main.BOWLING_MAX}),2),baseball.score*10 {main.FINISHED_JOINS} WHERE {main.ELIGIBLE};'
    assert sql(query).split() == ['40.00', '25.0']
    sql('UPDATE round2_rankings SET score=3; UPDATE session_results SET score=30 WHERE round_no=2;')
    assert sql(f'SELECT r1.score / ({main.BOWLING_MAX}) * 100, {main.TOTAL} {main.FINISHED_JOINS} WHERE {main.ELIGIBLE};').split() == ['100.0000', '300.00']
    assert main.session('s')['summary']['total'] == 300
    sql('UPDATE round1_games SET score=13; UPDATE session_results SET score=13 WHERE round_no=1;')
    assert sql(query) == ''  # Matching snapshot: bounds, not mismatch, exclude 13.
    assert main.session('s')['summary'] is None
    with pytest.raises(HTTPException) as exc:
        main.register('s', main.Registration(nickname='invalid'))
    assert exc.value.status_code == 409
    assert sql('SELECT COUNT(*) FROM tournament_registrations;') == '0'
    assert sql('SELECT score FROM round1_games WHERE id=1;') == '13'
    for version, score in [('NULL', '13'), ("'unknown'", '1'), ('NULL', '-1'), ('NULL', 'NULL'), ("'bowl40_v1'", '41')]:
        sql(f'UPDATE round1_games SET scoring_version={version},score={score};')
        assert sql(query) == ''
    sql("UPDATE round1_games SET scoring_version='bowl40_v1',score=40; UPDATE session_results SET score=40 WHERE round_no=1;")
    assert sql(query).split()[0] == '40.00'
    sql("UPDATE round1_games SET scoring_version=NULL; INSERT INTO round1_attempts(game_id,stage,attempt_no,problem_code,answer,correct,created_at) VALUES(1,'split',1,'BOWL40',1,1,NOW());")
    assert sql(query).split()[0] == '40.00'
    sql('UPDATE session_results SET score=24 WHERE round_no=2;')
    assert sql(query) == ''


def source(mysql, round_no, binding, randomized=True):
    sql, _, _ = mysql
    proof = str(uuid4()) if round_no != 1 else uuid4().hex
    if round_no == 1:
        statement = f"INSERT INTO round1_games(public_id,started_at,finished_at,score,scoring_version,session_id) VALUES('{proof}',NOW(),NOW(),40,'bowl40_v1','{binding}');"
    elif round_no == 2:
        statement = "INSERT INTO round2_rankings(nickname,score,completion_time_seconds) VALUES('n',2.5,1);"
    else:
        statement = f"INSERT INTO round3_game_results(submission_id,nickname,points,goals,grade,shots,randomized) VALUES('{proof}','n',1050,3,'S','[]',{int(randomized)});"
    record_id = int(sql(statement + ' SELECT LAST_INSERT_ID();'))
    bound = f"'{binding}'" if binding else 'NULL'
    if round_no == 2:
        sql(f"INSERT INTO round2_verified(id,problems,answers,record_id,session_id) VALUES('{proof}','[]','[]',{record_id},{bound});")
    elif round_no == 3 and binding:
        sql(f"INSERT INTO round3_game_starts(submission_id,session_id) VALUES('{proof}','{binding}');")
    return main.Result(record_id=record_id, proof=proof)


@pytest.mark.parametrize('round_no', [2, 3])
@pytest.mark.parametrize('case', ['success', 'wrong_proof', 'wrong_session', 'standalone', 'historical_retry'])
def test_real_shared_linking(mysql, monkeypatch, round_no, case):
    sql, connect, _ = mysql
    monkeypatch.setattr(main, 'connect', connect)
    session_id = main.start()['id']
    binding = None if case in ('standalone', 'historical_retry') else str(uuid4()) if case == 'wrong_session' else session_id
    result = source(mysql, round_no, binding)
    if case == 'historical_retry':
        sql(f"INSERT INTO session_results VALUES('{session_id}',{round_no},{result.record_id},{25 if round_no == 2 else 1050});")
    if case == 'wrong_proof':
        result = main.Result(record_id=result.record_id, proof=str(uuid4()))
    if case in ('success', 'historical_retry'):
        assert main.finish(session_id, round_no, result) == {'ok': True}
        assert main.finish(session_id, round_no, result) == {'ok': True}
        with pytest.raises(HTTPException) as exc:
            main.finish(session_id, round_no, main.Result(record_id=result.record_id, proof=str(uuid4())))
        assert exc.value.status_code == 403
    else:
        with pytest.raises(HTTPException) as exc:
            main.finish(session_id, round_no, result)
        assert exc.value.status_code == (403 if case == 'wrong_proof' else 409)
        assert sql(f"SELECT COUNT(*) FROM session_results WHERE session_id='{session_id}';") == '0'


def test_bound_basketball_mode_rejected(mysql, monkeypatch):
    sql, connect, _ = mysql
    monkeypatch.setattr(main, 'connect', connect)
    session_id = main.start()['id']
    result = source(mysql, 3, session_id, randomized=False)
    with pytest.raises(HTTPException) as exc:
        main.finish(session_id, 3, result)
    assert exc.value.status_code == 409
    sql(f"INSERT INTO session_results VALUES('{session_id}',3,{result.record_id},1050);")
    with pytest.raises(HTTPException) as exc:
        main.finish(session_id, 3, result)
    assert exc.value.status_code == 409


@pytest.mark.parametrize('order', list(permutations((1, 2, 3))))
def test_all_bound_round_orders(mysql, monkeypatch, order):
    sql, connect, _ = mysql
    monkeypatch.setattr(main, 'connect', connect)
    session_id = main.start()['id']
    records = {number: source(mysql, number, session_id) for number in order}
    finished = set()
    for number in order:
        assert main.finish(session_id, number, records[number]) == {'ok': True}
        assert main.finish(session_id, number, records[number]) == {'ok': True}
        finished.add(number)
        state = main.session(session_id)
        assert state['next_round'] == next((n for n in (1, 2, 3) if n not in finished), 4)
        assert (state['finished_at'] is not None) == (len(finished) == 3)
    timestamp = state['finished_at']
    for number in order:
        assert main.finish(session_id, number, records[number]) == {'ok': True}
    assert main.session(session_id)['finished_at'] == timestamp
    assert float(main.session(session_id)['summary']['total']) == 283.33
    assert sql(f"SELECT COUNT(*) FROM session_results WHERE session_id='{session_id}';") == '3'


def test_actual_populated_round2_round3_migrations_twice(mysql):
    sql, _, port = mysql
    # Only the dedicated disposable container is altered to reproduce old schemas.
    sql("INSERT INTO round2_verified(id,problems,answers) VALUES('migration-history','[]','[]');"
        "INSERT INTO round3_game_results(submission_id,nickname,points,goals,grade,shots) VALUES('migration-history','old',0,0,'F','[]');"
        'ALTER TABLE round2_verified DROP COLUMN session_id;'
        'ALTER TABLE round3_game_results DROP COLUMN randomized;')
    root = Path(__file__).resolve().parents[1]
    environment = {**os.environ, 'MYSQL_HOST': '127.0.0.1', 'MYSQL_PORT': str(port),
                   'MYSQL_USER': 'root', 'MYSQL_PASSWORD': 'test-only', 'MYSQL_DATABASE': 'test',
                   'DATABASE_URL': f'mysql+pymysql://root:test-only@127.0.0.1:{port}/test'}
    for directory, module in [('round2', 'main'), ('round3', 'app.main')]:
        script = f'''import asyncio
from {module} import lifespan, app
async def run():
    for _ in range(2):
        async with lifespan(app):
            pass
asyncio.run(run())
'''
        subprocess.run([sys.executable, '-c', script], cwd=root / directory, env=environment, check=True, capture_output=True, text=True)
    assert sql("SELECT session_id IS NULL,problems,answers FROM round2_verified WHERE id='migration-history';") == '1\t[]\t[]'
    assert sql("SELECT randomized IS NULL,nickname,points,shots FROM round3_game_results WHERE submission_id='migration-history';") == '1\told\t0\t[]'
    assert sql("SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='test' AND TABLE_NAME='round3_game_results' AND COLUMN_NAME='randomized';") == 'YES'
