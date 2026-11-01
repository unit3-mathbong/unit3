"""Check resolved Compose secrets against the running DB without printing secrets."""
import json
import subprocess
import sys

compose = ['docker', 'compose', '-p', 'math-integrated', '-f', 'compose.yaml', '-f', 'compose.production.yaml']
config = subprocess.run([*compose, 'config', '--format', 'json'], capture_output=True, text=True)
if config.returncode:
    raise SystemExit('Required environment settings are missing. Check the server .env.')
services = json.loads(config.stdout)['services']
db_env = services['db']['environment']
shared_env = services['shared']['environment']
for key, value in [('MYSQL_PASSWORD', db_env['MYSQL_PASSWORD']),
                   ('MYSQL_ROOT_PASSWORD', db_env['MYSQL_ROOT_PASSWORD']),
                   ('ADMIN_TOKEN', shared_env['ADMIN_TOKEN'])]:
    if not value or len(value) < 16 or value in {'replace-with-your-password', 'math_local', 'math_root_local'}:
        raise SystemExit(f'{key} is missing, too short, or an example value.')
for name in ('round1', 'round2', 'round3', 'shared'):
    if services[name]['environment']['MYSQL_PASSWORD'] != db_env['MYSQL_PASSWORD']:
        raise SystemExit(f'Database credentials differ for {name}.')
payload = json.dumps({key: db_env[key] for key in ('MYSQL_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'MYSQL_USER', 'MYSQL_DATABASE')})
check = '''import json,sys,pymysql
data=json.load(sys.stdin)
for user,password in [(data['MYSQL_USER'],data['MYSQL_PASSWORD']),('root',data['MYSQL_ROOT_PASSWORD'])]:
    try:
        connection=pymysql.connect(host='db',user=user,password=password,database=data['MYSQL_DATABASE'],connect_timeout=5)
        connection.close()
    except Exception:
        print('Configured credentials do not authenticate to the existing DB. Deployment stopped.')
        sys.exit(1)
print('PASS: Compose credentials match and both DB accounts authenticate.')
'''
result = subprocess.run([*compose, 'exec', '-T', 'shared', 'python', '-c', check],
                        input=payload, text=True, capture_output=True)
if result.returncode:
    raise SystemExit('DB credential preflight failed. Existing services have not been replaced.')
print('PASS: required environment settings and existing DB authentication.')
