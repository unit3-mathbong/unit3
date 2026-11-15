"""Offline checks: never import/execute deploy.py or run the live smoke entry point."""
import ast
from pathlib import Path

import smoke_test
from test_sql_integrity import mysql, source
import main

ROOT = Path(__file__).resolve().parents[2]


def test_generated_deployment_phases():
    tree = ast.parse((ROOT / 'scripts/deploy.py').read_text())
    command = next(node.value for node in tree.body if isinstance(node, ast.Assign)
                   and any(isinstance(target, ast.Name) and target.id == 'commands' for target in node.targets))
    # Evaluate only the command template, not any archive/SSH/file-writing code.
    commands = eval(compile(ast.Expression(command), '<deployment-template>', 'eval'),
                    {'release': 'offline-test', 'payload': 'offline-payload\n',
                     'manifest': '', 'force': 0})
    steps = ['python3 scripts/check_deploy_env.py', ' build > build.log', 'mysqldump',
             'test -s ~/integrated-game/backups/offline-test.sql', ' stop front shared',
             'up -d --wait --wait-timeout 180 round1 round2 round3',
             'up -d --no-deps --wait --wait-timeout 180 shared',
             'up -d --no-deps --wait --wait-timeout 180 front',
             'healthy=0', 'exec -T shared python smoke_test.py', 'ln -sfn releases/']
    positions = [commands.index(step) for step in steps]
    assert positions == sorted(positions)
    assert 'CACHE_VERSION' in commands and 'set -e' in commands
    production = (ROOT / 'compose.production.yaml').read_text()
    assert 'http://127.0.0.1:8000/openapi.json' in production
    assert production.count('healthcheck: *api-ready') == 3
    assert 'healthcheck: &api-ready' in production


def test_smoke_binding_contract():
    tree = ast.parse((ROOT / 'backend/shared/smoke_test.py').read_text())
    posts = [node for node in ast.walk(tree) if isinstance(node, ast.Call)
             and isinstance(node.func, ast.Attribute) and node.func.attr == 'post']
    for path in ('/round1/api/games', '/round2/api/games', '/round3/api/games/start'):
        call = next(node for node in posts if isinstance(node.args[0], ast.Constant) and node.args[0].value == path)
        payload = next(kw.value for kw in call.keywords if kw.arg == 'json')
        assert ast.unparse(payload) == "{'session_id': sid}"
    submit = next(node for node in posts if isinstance(node.args[0], ast.Constant) and node.args[0].value == '/round3/api/games')
    payload = next(kw.value for kw in submit.keywords if kw.arg == 'json')
    fields = {key.value: value for key, value in zip(payload.keys, payload.values)}
    assert fields['randomized'].value is True
    assert ast.unparse(fields['submission_id']) == 'basketball_id'
    text = ast.unparse(tree)
    assert "basketball_id = response.json()['submission_id']" in text
    assert 'permutations((1, 2, 3))' in text and 'range(2)' in text
    assert 'cleanup(connect, sid)' in text and 'uuid4' not in text


def test_cleanup_owned_partial_and_complete_rows(mysql, monkeypatch):
    sql, connect, _ = mysql
    monkeypatch.setattr(main, 'connect', connect)
    owned, unrelated = main.start()['id'], main.start()['id']
    records = {sid: {n: source(mysql, n, sid) for n in (1, 2, 3)} for sid in (owned, unrelated)}
    for sid in (owned, unrelated):
        sql(f"INSERT INTO round1_games(public_id,started_at,session_id,scoring_version) VALUES('{sid.replace('-', '')}',NOW(),'{sid}','bowl40_v1');"
            f"INSERT INTO round2_verified(id,problems,session_id) VALUES('{sid}','[]','{sid}');"
            f"INSERT INTO round3_game_starts(submission_id,session_id) VALUES('{sid}','{sid}');"
            f"INSERT INTO round1_attempts(game_id,stage,attempt_no,problem_code,answer,correct,created_at) VALUES({records[sid][1].record_id},'split',1,'BOWL40',0,0,NOW());")
        for number in (1, 2, 3):
            main.finish(sid, number, records[sid][number])
        main.register(sid, main.Registration(nickname='smoke-test'))
    smoke_test.cleanup(connect, owned)
    smoke_test.cleanup(connect, owned)  # Cleanup is safe after partial/previous cleanup.
    smoke_test.cleanup(connect, None)
    for table, column in [('game_sessions', 'id'), ('round1_games', 'session_id'),
                          ('round2_verified', 'session_id'), ('round3_game_starts', 'session_id'),
                          ('session_results', 'session_id'), ('tournament_registrations', 'session_id')]:
        assert sql(f"SELECT COUNT(*) FROM {table} WHERE {column}='{owned}';") == '0'
        assert int(sql(f"SELECT COUNT(*) FROM {table} WHERE {column}='{unrelated}';")) > 0
    for number, table in [(2, 'round2_rankings'), (3, 'round3_game_results')]:
        assert sql(f'SELECT COUNT(*) FROM {table} WHERE id={records[owned][number].record_id};') == '0'
        assert sql(f'SELECT COUNT(*) FROM {table} WHERE id={records[unrelated][number].record_id};') == '1'
    assert sql(f'SELECT COUNT(*) FROM round1_attempts WHERE game_id={records[owned][1].record_id};') == '0'


def deploy_definitions():
    """deploy.py's manifest function and command template, without running the deployment."""
    tree = ast.parse((ROOT / 'scripts/deploy.py').read_text())
    keep = [node for node in tree.body if isinstance(node, (ast.Import, ast.ImportFrom))
            or isinstance(node, ast.FunctionDef) and node.name == 'service_hashes']
    scope = {}
    exec(compile(ast.Module(keep, []), '<deploy-manifest>', 'exec'), scope)
    template = next(node.value for node in tree.body if isinstance(node, ast.Assign)
                    and getattr(node.targets[0], 'id', '') == 'commands')
    return scope['service_hashes'], lambda **names: eval(
        compile(ast.Expression(template), '<deployment-template>', 'eval'), names)


def test_deploy_replaces_only_changed_services(tmp_path):
    import io, subprocess, tarfile
    service_hashes, commands = deploy_definitions()
    base = {'compose.yaml': 'a', 'db/schema.sql': 'a', 'front/index.html': 'a', 'backend/Dockerfile': 'a',
            'backend/round1/main.py': 'a', 'backend/round2/obstacles.py': 'a',
            'backend/round3/app/main.py': 'a', 'backend/shared/main.py': 'a'}

    def manifest(**changes):
        data = io.BytesIO()
        with tarfile.open(fileobj=data, mode='w:gz') as tar:
            for name, text in {**base, **changes}.items():
                info = tarfile.TarInfo(name)
                info.size = len(text)
                tar.addfile(info, io.BytesIO(text.encode()))
        return service_hashes(data.getvalue())

    def changed(deployed, new, force=0):
        script = commands(release='r', payload='', manifest=new, force=force)
        script = script[script.index('cat > manifest'):script.index('if [ -n "$changed" ]')]
        home = tmp_path / 'integrated-game'
        home.mkdir(exist_ok=True)
        (home / 'deployed.manifest').unlink(missing_ok=True)
        if deployed is not None:
            (home / 'deployed.manifest').write_text(deployed)
        result = subprocess.run(['bash', '-e'], input=script, text=True, capture_output=True, check=True,
                                cwd=tmp_path, env={'HOME': str(tmp_path), 'PATH': '/usr/bin:/bin'})
        return result.stdout.strip().removeprefix('DEPLOY_CHANGED: ')

    old = manifest()
    assert changed(old, old) == 'none'
    assert changed(None, old) == 'all'  # first deploy, or the previous one failed midway
    assert changed(old, old, force=1) == 'all'
    for path, services in [('backend/shared/main.py', 'shared'), ('backend/round1/main.py', 'round1'),
                           ('backend/round3/app/main.py', 'round3'), ('front/index.html', 'front'),
                           ('backend/round2/obstacles.py', 'round2 shared'),
                           ('backend/Dockerfile', 'round1 round2 round3 shared'),
                           ('db/schema.sql', 'none'), ('compose.yaml', 'all')]:
        assert changed(old, manifest(**{path: 'b'})) == services, path
    assert changed(old, manifest(**{'front/new.js': 'a', 'backend/shared/main.py': 'b'})) == 'shared front'
