"""Deploy saved local source to the Unit 3 VM without GitHub or copying secrets."""
import base64
import hashlib
import io
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import time


def service_hashes(data):
    """Manifest lines "<name> <sha256>" covering exactly the files each image is built from."""
    backends = ['round1', 'round2', 'round3', 'shared']
    hashes = {name: hashlib.sha256() for name in ['compose', *backends, 'front']}
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for member in sorted(tar.getmembers(), key=lambda member: member.name):
            if not member.isfile():
                continue
            parts = member.name.split('/')
            if parts[0] == 'front':
                owners = ['front']
            elif parts[0] == 'backend':
                # Every backend image copies the whole folder, but a service only
                # runs its own directory; files outside those belong to all four.
                owners = [parts[1]] if parts[1] in backends else backends
                if parts[1] == 'round2':
                    owners = ['round2', 'shared']  # shared's smoke_test.py imports round2/obstacles.py
            elif parts[0].startswith('compose'):
                owners = ['compose']
            else:
                continue
            entry = f'{member.name}\0{hashlib.sha256(tar.extractfile(member).read()).hexdigest()}\n'
            for owner in owners:
                hashes[owner].update(entry.encode())
    return ''.join(f'{name} {value.hexdigest()}\n' for name, value in hashes.items())


ROOT = Path(__file__).resolve().parents[1]
excluded = {'.git', 'node_modules', 'dist', '.venv', '__pycache__', '.pytest_cache', '.DS_Store'}
archive = io.BytesIO()
with tarfile.open(fileobj=archive, mode='w:gz') as tar:
    for top in ['front', 'backend', 'db', 'compose.yaml', 'compose.production.yaml', 'scripts/check_deploy_env.py']:
        def filter_entry(info):
            path = Path(info.name)
            if any(part in excluded or part.startswith('.env') for part in path.parts):
                return None
            if path.suffix in {'.log', '.pem', '.key', '.pid'} or info.issym():
                return None
            return info
        tar.add(ROOT / top, arcname=top, filter=filter_entry)
payload = base64.encodebytes(archive.getvalue()).decode()
manifest = service_hashes(archive.getvalue())
force = int('--all' in sys.argv)
release = time.strftime('%Y%m%d-%H%M%S')
commands = f'''stty -echo
export PS1='' PS2='' TERM=dumb
set +o emacs
set +o vi
[ "$(hostname)" = mbc3 ] && [ "$(id -un)" = mbc3 ] || exit 1
mkdir -p ~/integrated-game/releases/{release}
base64 -d > ~/integrated-game/releases/{release}/source.tgz <<'SOURCE_END'
{payload}SOURCE_END
set -e
cd ~/integrated-game/releases/{release}
tar xzf source.tgz
rm source.tgz
python3 - <<'CACHE_VERSION'
from pathlib import Path
version = '{release}'
for path in [*Path('front/shared').rglob('*'), *Path('front').glob('round*/index.html')]:
    if path.suffix not in ('.html', '.js'):
        continue
    import re
    text = path.read_text()
    text = re.sub(r'([\\w./-]+\\.(?:js|css))(?:\\?[^\\s\\"\\\'<>]*)?(?=[\\"\\\'])', lambda m: m[1] + '?v=' + version, text)
    path.write_text(text)
CACHE_VERSION
test -f ~/integrated-game/.env
chmod 600 ~/integrated-game/.env
ln -s ../../.env .env
python3 scripts/check_deploy_env.py < /dev/null
cat > manifest <<'MANIFEST_END'
{manifest}MANIFEST_END
deployed=~/integrated-game/deployed.manifest
changed=all
if [ {force} = 0 ] && [ -f "$deployed" ] && grep -qxF "$(grep '^compose ' manifest)" "$deployed"; then
    changed=$(grep -vxFf "$deployed" manifest | cut -d' ' -f1 | tr '\n' ' ')
fi
services=$changed
flags=--no-deps
if [ "$changed" = all ]; then services=; flags=; fi
echo "DEPLOY_CHANGED: ${{changed:-none}}"
if [ -n "$changed" ]; then
    docker compose -p math-integrated -f compose.yaml -f compose.production.yaml build $services > build.log 2>&1 < /dev/null || {{ tail -80 build.log; exit 1; }}
    mkdir -p ~/integrated-game/backups
    umask 077
    docker compose -p math-integrated exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces math_games' > ~/integrated-game/backups/{release}.sql < /dev/null
    test -s ~/integrated-game/backups/{release}.sql
    # No record while containers are being replaced: a failed deploy makes the next one a full deploy.
    rm -f "$deployed"
    docker compose -p math-integrated -f compose.yaml -f compose.production.yaml up -d $flags --wait --wait-timeout 180 $services < /dev/null
fi
healthy=0
for attempt in $(seq 1 30); do
    if curl -fsS --max-time 10 http://127.0.0.1:8080/api/health >/dev/null; then healthy=1; break; fi
    sleep 2
done
[ "$healthy" = 1 ] || {{ echo 'Health check failed'; exit 1; }}
if [ -n "$changed" ]; then docker compose -p math-integrated exec -T shared python smoke_test.py < /dev/null; fi
ln -sfn releases/{release} ~/integrated-game/current
cp manifest "$deployed"
curl -fsS http://127.0.0.1:8080/api/health
echo DEPLOY_SUCCESS_{release}
exit
'''
print(f'Deploying local source as {release}. Only changed services are replaced'
      f'{" (--all: every service)" if force else "; pass --all to replace everything"}. '
      'Existing VM .env and DB are preserved.', flush=True)
log = ROOT / 'deploy.log'
with log.open('w') as output:
    process = subprocess.run(['ssh', '-tt', '-o', 'BatchMode=yes', '-p', '2222', 'mbc3@ssh.bssmbc.com'],
                             input=commands, text=True, stdout=output, stderr=subprocess.STDOUT)
text = log.read_text()
# The school SSH gateway can return a nonzero exit status after VM logout.
# Only the marker emitted after all remote checks confirms deployment success.
if f'DEPLOY_SUCCESS_{release}' not in text:
    print(text[-10000:])
    raise SystemExit('Deployment failed. See deploy.log; inspect containers before retrying.')
updated = re.findall(r'^DEPLOY_CHANGED: (.*?)\s*$', text, re.M)[-1]
print(f'Deployed: https://unit3.bssmbc.com (release {release}) · updated: {updated}')
