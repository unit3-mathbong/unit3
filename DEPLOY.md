# VS Code에서 운영 서버 업데이트

## 로컬 수정본 바로 배포

VS Code에서 파일을 저장한 뒤 프로젝트 터미널에서 실행합니다.

```sh
python3 scripts/deploy.py
```

GitHub push나 commit 없이도 **현재 저장된 로컬 파일**을 배포합니다. 기존에 등록한 SSH 키가 필요합니다. 대상은 `mbc3@ssh.bssmbc.com:2222`이며 잘못된 VM에서는 중단합니다.

소스 전송 → 별도 릴리스 폴더에서 빌드 → DB 백업 → 컨테이너 교체 → 상태 확인 → 통합 테스트 순서로 진행합니다. 성공하면 `Deployed`가 출력됩니다. 오류는 로컬 `deploy.log` 및 VM 릴리스 폴더의 `build.log`에서 확인합니다. 실패했다고 항상 이전 버전으로 자동 복구되는 것은 아닙니다.

- 운영 `.env`는 `/home/mbc3/integrated-game/.env`를 그대로 사용합니다.
- DB 백업은 `~/integrated-game/backups/날짜.sql`에 생성되며 웹에 공개되지 않습니다.
- 릴리스는 `~/integrated-game/releases/날짜/`에 저장됩니다.
- 검증에 성공한 최신 릴리스는 `~/integrated-game/current`로 연결됩니다.
- 컨테이너 교체 시 잠깐의 중단이 있으며 진행 중인 볼링은 재시작될 수 있습니다. 이용자가 없는 시간에 배포하세요.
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

VM 직접 수정은 로컬/GitHub에 자동 반영되지 않고, 다음 로컬 배포 때 사라질 수 있습니다. 평소에는 로컬 VS Code 수정과 `scripts/deploy.py` 배포를 권장합니다. `docker compose down -v`는 DB를 삭제하므로 사용하지 마세요.
