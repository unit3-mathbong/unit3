// 단풍이 숫자 다이얼. 느낌이 마음에 안 들면 이 파일만 고친다.
// 로직은 buddy-brain.js, 화면은 buddy.js, 대사는 buddy-lines.js.
//
// 고치기 전에 셋:
//  1. WALK_MS를 바꾸면 buddy.css의 --walk-dur 기본값도 같은 값으로 고친다.
//  2. PATROL.waitMax + PATROL.enter + WALK_MS < OFFSCREEN_LIMIT_MS 를 지킨다.
//     넘으면 watchdog이 패트롤 중인 단풍이를 강제로 끌고 들어온다.
//  3. 고친 뒤 index.html · shell.js · buddy.js · buddy-brain.js 의 ?v=danpoong-N 을 올린다.
//     안 올리면 브라우저가 옛 파일을 계속 쓴다.
// 1·2는 buddy-brain.test.js가 막는다. `node --test buddy-brain.test.js`로 확인.

// ── 걸음 ───────────────────────────────────────────────
export const WALK_SPEED = 220;    // px/s. 올리면 빨리 걷는다
export const WALK_MS = 1200;      // 한 걸음 최대 시간. 먼 거리는 여기서 잘려 더 빨라 보인다
export const WALK_MIN_MS = 300;   // 짧은 이동도 이만큼은 쓴다. 내리면 깜빡이듯 움직인다

// ── 패트롤 (조준 중 돌아다니기) ────────────────────────
// roam(한 자리) → exit(화면 밖으로) → wait(안 보임) → enter(복귀) → roam
export const PATROL = {
  exit: 1200,      // 나가는 단계 길이. WALK_MS보다 짧으면 안 된다
  waitMin: 1000,   // 화면 밖에 머무는 시간
  waitMax: 1500,
  enter: 1200,     // 들어오는 단계 길이. WALK_MS보다 짧으면 안 된다
  roamMin: 2600,   // 한 자리에 머무는 시간. 올리면 차분해진다
  roamMax: 4200,
};
export const EDGE = 0.08;           // 화면 안에서 양끝을 비워 두는 비율
export const ROAM_MIN_STEP = 0.2;   // 한 번 움직일 때 최소 거리(화면 폭 비율)
export const OFFSCREEN_X = 0.25;    // 화면 밖으로 이만큼 나가 있는다
export const ENTER_X = 0.12;        // 들어올 때 서는 자리
export const OFFSCREEN_LIMIT_MS = 5000;  // 안 보이는 시간 절대 한도. 올리지 않는다

// ── 말풍선 ─────────────────────────────────────────────
export const SPEAK_COOLDOWN = 10000;  // 평범한 대사 사이 최소 간격
export const BUBBLE_MS = 2500;        // 다 쓴 말풍선이 남아 있는 시간
export const TYPE_MS = 24;            // 한 글자 타자 시간
export const IDLE_YAWN_MS = 15000;    // 이만큼 조용하면 하품한다

// ── 퇴장·회복 ──────────────────────────────────────────
export const LEAVE_MS = 35000;       // 한 문제를 이만큼 붙잡고 있으면 인사하고 나간다
export const LEAVE_SPEED_MUL = 1.5;  // 나갈 때만 이 배수로 빨리 걷는다
export const DIZZY_MS = 1300;        // 던져진 뒤 기절. 나가려던 중이면 절반만
export const PET_MS = 900;           // 쓰다듬었을 때 기분 좋아하는 시간

// ── 던지기 물리 ────────────────────────────────────────
// 길이 단위 상수는 1024x768 기준이고, BASE_VIEWPORT로 기기 크기에 맞춰 늘어난다.
export const TOSS = {
  gravity: 1800,     // 체공 시간을 벌어 포물선이 보이게
  bounce: 0.58,      // 바닥 반발
  wallBounce: 0.66,  // 벽은 바닥보다 잘 튕긴다
  friction: 0.88,    // 바닥에 닿을 때마다 가로 속도에 곱한다
  air: 0.35,         // 공기저항. 벽 사이 무한 왕복을 막는 종료 보장
  rest: 90,          // 이보다 느리면 멈춘 것으로 본다
};
export const MAX_FLIGHT_MS = 3200;   // 이만큼 떠 있으면 무겁게 만들어 떨군다
// 비행 상한에 걸렸을 때. 좌표를 옮기면 끊겨 보이므로 무겁고 안 튀게 만들어 떨군다.
export const HURRY_GRAVITY = 2.5;
export const HURRY_BOUNCE = 0.3;
export const MAX_TOSS_SPEED = 3400;  // 손가락이 아무리 빨라도 이 속도까지만
export const PHYSICS_DT = 1 / 120;   // 고정 적분 간격
export const MAX_CATCH_UP = 0.25;    // 탭 복귀 때 따라잡을 최대 시간(초)
export const SAMPLE_MS = 90;         // 놓기 직전 이 구간의 이동으로 던진 속도를 잡는다
export const BASE_VIEWPORT = 768;    // 물리 상수의 기준 높이
export const SHADOW_FADE = 260;      // 이 높이쯤 뜨면 그림자가 거의 사라진다
