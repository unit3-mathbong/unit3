"""Create credentials for a NEW local database without overwriting existing ones."""
from pathlib import Path
import os
import secrets
import subprocess

root = Path(__file__).resolve().parents[1]
target = root / '.env'
if target.exists():
    raise SystemExit('.env already exists. Keep credentials aligned with the existing DB.')
result = subprocess.run(
    ['docker', 'volume', 'ls', '--filter', 'label=com.docker.compose.project=math-integrated', '-q'],
    capture_output=True, text=True, check=True,
)
if result.stdout.strip():
    raise SystemExit('Existing DB volume found. Recover its credentials instead of generating new ones.')
with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as output:
    for key in ('MYSQL_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'ADMIN_TOKEN'):
        output.write(f'{key}={secrets.token_hex(32)}\n')
    output.write('PORT=8090\n')
print('Created local .env (mode 600). Credentials are not printed or uploaded.')
