# 스포츠 수학 통합 게임

- 주인혁 브랜치

## 전시 안내와 관리자

부산소프트웨어마이스터고등학교 1학년 Unit-3, SM(Sports Math)의 전시 게임입니다.
고양이가 정문 → 복도 → 운동장 → 체육관을 안내합니다.
캐릭터는 `front/shared/guide.js`의 `character.image`를 변경하면 교체됩니다.
임시 그림은 `front/shared/cat.svg`, 장소별 대사는 `guide.js`의 `stories`입니다.

관리자 주소: http://localhost:8090/admin-page
루트 `.env`에 `ADMIN_TOKEN=직접_정한_관리자키`를 추가하고
`docker compose up -d shared`를 실행한 뒤 그 키로 접속하세요.
키가 없으면 통계 API는 닫혀 있습니다. 키는 브라우저 메모리에서만 유지합니다.

고유 방문자는 localStorage에 저장한 익명 브라우저 ID 기준입니다.
공용 전시 태블릿의 여러 사람은 한 브라우저로 집계됩니다. 실제 인원은 별도 집계가 필요합니다.
방문 횟수는 메인 문서 로드 횟수이며 새로고침도 포함합니다.
방문 통계는 기능 적용 시점부터, 게임 통계는 기존 DB 기록까지 집계합니다.
관리자에서 시작/완주/등록 수, 완주율, 평균 완주 시간, 라운드별 평균 점수,
일별 방문과 최근 경기 로그를 확인하고 JSON으로 내보낼 수 있습니다.

순서: **1R 볼링 → 2R 야구(Unit3) → 3R 농구**.
원본 프로젝트는 보존하고 이 폴더에 통합본을 구성했습니다.

## 실행

Docker Desktop을 켠 뒤:

```sh
cd "/Users/yooj425/Desktop/MathProject/integrated-game"
docker compose up --build -d
```

http://localhost:8090 에서 시작합니다. Node/Python 설치는 필요 없습니다.
기존 Mac node_modules 대신 컨테이너에서 의존성을 설치합니다.

```sh
docker compose logs -f
docker compose stop
```

## 플레이

- 메인 게임 시작 → 볼링 두 단계 → 야구 세 문제 → 농구 세 슛 구간 → 통합 랭킹 등록 → 게임 종료(메인).
- 개별 게임의 시작/재도전/닉네임 등록 화면 대신 라운드 진행을 사용합니다. 야구는 문제 화면에서 바로 시작합니다.
- 야구와 농구의 결과는 라운드 종료 시 자동 저장되며, 닉네임은 전체 완주 후 한 번만 입력합니다.
- 점수 기준은 볼링 6점, 야구 3점, 농구 1050점 그대로입니다. 통합 랭킹에서만 각 게임을 100점으로 환산해 300점 만점으로 정렬합니다.
- 게임별 디자인, 문제, 애니메이션, 판정은 기존 것을 사용합니다. 공통 진행 바만 추가했습니다.
- 새로고침하면 같은 탭의 현재 라운드로 돌아옵니다. 진행 중인 게임 자체는 처음부터 시작합니다.

## 구조

```text
front/round1/   볼링 (React/Vite)
front/round2/   야구 (React/esbuild)
front/round3/   농구 (React/Vite)
front/shared/  시작 화면, 진행 바, 최종 결과
backend/round1/ 볼링 API와 판정
backend/round2/ 야구 API
backend/round3/ 농구 API와 판정
backend/shared/ 전체 플레이와 라운드 연결 API
db/schema.sql  공통 MySQL 스키마
```

같은 주소의 iframe으로 화면을 분리하여 각 게임의 전역 CSS와 레이아웃을 유지합니다.
API는 `/round1/api/`, `/round2/api/`, `/round3/api/`로 구분하고 `/api/sessions`에서 전체 진행을 관리합니다.

## Unit 3 VM 배포

VM의 `~/integrated-game`에서 실행합니다. VM 전용 `.env`는 웹 루트 밖에 두며 `PORT=8080`을 사용합니다.

```sh
docker compose -f compose.yaml -f compose.production.yaml up --build -d
docker compose -f compose.yaml -f compose.production.yaml ps
docker compose exec -T shared python smoke_test.py
```

공개 주소: https://unit3.bssmbc.com

프론트는 `0.0.0.0:8080`에서 HTTP를 제공하고 HTTPS는 앞단 중계에서 처리합니다.
운영 설정은 컨테이너를 `unless-stopped` 정책으로 재시작합니다.
관리자 키는 VM `.env`의 `ADMIN_TOKEN`이며 Git이나 웹 공개 폴더에 넣지 않습니다.

## DB

MySQL 하나의 `math_games` 데이터베이스를 사용합니다.

| 테이블 | 역할 |
| --- | --- |
| round1_games | 볼링 경기와 점수 |
| round1_attempts | 볼링 시도별 답과 판정 |
| round2_rankings | 야구 점수와 풀이 시간 |
| round3_game_results | 농구 경기, 슛, 점수 |
| game_sessions | 전체 플레이와 다음 라운드 |
| session_results | 전체 플레이에 연결된 라운드별 기록 |
| tournament_registrations | 완주 후 한 번 등록하는 닉네임과 등록 시각 |

`tournament_registrations`는 공통 API가 시작할 때 자동 생성합니다. 기존 테이블과 기록을 삭제하지 않습니다.
랭킹에는 마지막 등록까지 완료한 세션만 표시합니다. 과거 완주 기록은 해당 세션의 결과 화면에서 등록할 수 있습니다.

농구 랭킹 뷰는 `round3_leaderboard`입니다.
기존 DB의 과거 기록은 자동 복사하지 않았으며 통합 게임 기록은 별도 `math-integrated_math_data` 볼륨에 저장합니다.
`docker compose down -v`는 이 통합 기록을 삭제하므로 일반 종료는 `stop`을 사용하세요.

## 검증

```sh
docker compose exec -T round1 python -m pytest -q tests/test_api.py tests/test_circle.py tests/test_split.py tests/test_game.py
docker compose exec -T round3 python -m pytest -q
docker compose exec -T shared python smoke_test.py
```

smoke 테스트는 실제 MySQL에 세 게임 기록을 저장하고 라운드 순서/완주/재시도를 검증한 뒤 테스트가 생성한 기록만 삭제합니다.
