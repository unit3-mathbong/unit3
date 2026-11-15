# VS Code에서 운영 서버 업데이트

## 로컬 수정본 바로 배포

신규 로컬 설치는 `python3 scripts/init_env.py`로 서로 다른 무작위 DB 비밀번호와 관리자 키를 생성합니다. 기존 `.env`나 DB 볼륨이 있으면 덮어쓰지 않습니다.

필수 환경변수는 `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `ADMIN_TOKEN`입니다. 로컬과 운영은 각자의 `.env`를 사용하며 배포 시 로컬 `.env`는 전송하지 않습니다. 운영 배포는 서버 설정과 기존 DB의 실제 인증이 일치하는지 먼저 검사하고, 불일치하면 컨테이너 교체 전에 중단합니다.

이미 초기화된 MySQL의 비밀번호 변경은 `.env` 수정만으로 되지 않습니다. DB 계정 변경과 환경변수 갱신을 함께 수행해야 하며, 기존 DB에 신규 설치용 키를 생성하지 마세요.

VS Code에서 파일을 저장한 뒤 프로젝트 터미널에서 실행합니다.

```sh
python3 scripts/deploy.py
```

GitHub push나 commit 없이도 **현재 저장된 로컬 파일**을 배포합니다. 기존에 등록한 SSH 키가 필요합니다. 대상은 `mbc3@ssh.bssmbc.com:2222`이며 잘못된 VM에서는 중단합니다.

**바뀐 서비스만 교체합니다.** 서비스별(round1, round2, round3, shared, front) 소스 해시를 마지막 성공 배포 기록(`~/integrated-game/deployed.manifest`)과 비교해, 달라진 서비스만 빌드·교체하고 나머지 컨테이너와 DB는 건드리지 않습니다. 바뀐 것이 없으면 아무것도 교체하지 않습니다.

- `backend/round1` 등 서비스 폴더 안의 변경 → 그 서비스만. `backend/round2` 변경은 shared도 함께(통합 테스트가 round2 코드를 사용).
- `backend/Dockerfile`처럼 서비스 폴더 밖의 backend 파일 → 백엔드 4개 전부.
- `front/` 변경 → front만. `db/schema.sql`만 바뀐 경우 → 교체 없음(기존 DB에는 적용되지 않는 초기화 파일).
- `compose.yaml`, `compose.production.yaml` 변경, 첫 배포, 직전 배포 실패 → 전체 교체.
- 강제로 전부 교체하려면 `python3 scripts/deploy.py --all` (VM에서 직접 수정한 뒤 로컬 소스로 되돌릴 때 등).

소스 전송 → 별도 릴리스 폴더에서 바뀐 서비스 빌드 → DB 백업 → 바뀐 컨테이너 교체 → 상태 확인 → 통합 테스트 순서로 진행합니다. 마지막 줄의 `updated:`에 교체된 서비스가 표시됩니다. 성공하면 `Deployed`가 출력됩니다. 오류는 로컬 `deploy.log` 및 VM 릴리스 폴더의 `build.log`에서 확인합니다. 실패했다고 항상 이전 버전으로 자동 복구되는 것은 아닙니다.

- 운영 `.env`는 `/home/mbc3/integrated-game/.env`를 그대로 사용합니다.
- DB 백업은 `~/integrated-game/backups/날짜.sql`에 생성되며 웹에 공개되지 않습니다.
- 릴리스는 `~/integrated-game/releases/날짜/`에 저장됩니다.
- 검증에 성공한 최신 릴리스는 `~/integrated-game/current`로 연결됩니다.
- 교체되는 서비스는 잠깐 중단됩니다. round1이 교체되면 진행 중인 볼링이 재시작될 수 있으니, round1 변경이나 전체 교체는 이용자가 없는 시간에 배포하세요.
- 백업은 같은 VM에 있으므로 중요한 기록은 별도 저장소에도 보관하세요. 디스크 용량과 릴리스/백업 보관 개수를 관리해야 합니다.

## GitHub 업로드

VS Code 소스 제어에서 변경 내용을 검토하고 Commit → Push 하면 됩니다. 이는 소스 보관용이며 자동 배포되지 않습니다. `.env`, 개인키, DB 백업은 업로드하지 마세요.

## VM에서 직접 수정한 코드 반영

SSH 접속 후 아래 경로에서 수정하거나 VS Code Remote SSH로 열 수 있습니다. 다만 학교 SSH 중계가 원격 명령을 차단하므로 Remote SSH 연결은 별도로 허용되어야 할 수 있습니다.

```sh
ssh -p 2222 mbc3@ssh.bssmbc.com
cd ~/integrated-game/current
docker compose -p math-integrated -f compose.yaml -f compose.production.yaml up --build -d --wait
docker compose -p math-integrated exec -T shared python smoke_test.py
```

VM 직접 수정은 로컬/GitHub에 자동 반영되지 않고, 배포 기록에도 남지 않습니다. 해당 서비스가 로컬에서 바뀐 다음 배포 때 사라지며, 확실히 로컬 소스로 맞추려면 `--all`로 배포하세요. 평소에는 로컬 VS Code 수정과 `scripts/deploy.py` 배포를 권장합니다. `docker compose down -v`는 DB를 삭제하므로 사용하지 마세요.
