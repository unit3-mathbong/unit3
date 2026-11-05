// 단풍이 버디의 순수 로직. DOM을 전혀 건드리지 않아서 node --test로 돌릴 수 있다.
// 화면 쪽은 buddy.js, 대사는 buddy-lines.js.

export const SPEAK_COOLDOWN = 10000;
export const IDLE_YAWN_MS = 15000;
export const BUBBLE_MS = 2500;

// 사건은 쿨다운을 무시한다. 사건이 곧 재미고, 침묵하면 반응이 없는 것처럼 보인다.
const PRIORITY = new Set(['perfect', 'fail', 'cheer', 'last', 'held', 'thrown', 'dizzy', 'pet']);
export const isPriority = mood => PRIORITY.has(mood);

/** 라운드·기분·이유로 대사 후보를 고른다. 풀이 객체면 why로 한 번 더 들어간다.
 *  (fail의 실패 원인, aim의 화면 종류…) 없으면 공용으로 떨어진다. */
export function pickPool(lines, round, mood, why) {
  const pool = (lines[round] ?? {})[mood] ?? lines.common[mood] ?? [];
  if (Array.isArray(pool)) return pool;
  return pool[why] ?? pool.default ?? lines.common[mood] ?? [];
}

/** 쿨다운 안이면 null. 직전에 한 말은 다시 고르지 않는다. force면 쿨다운을 건너뛴다. */
export function pickLine(pool, state, now, mood, random = Math.random, force = false) {
  if (!pool?.length) return null;
  if (!force && !isPriority(mood) && now - state.lastSpokenAt < SPEAK_COOLDOWN) return null;
  const options = pool.length > 1 ? pool.filter(line => line !== state.lastLine) : pool;
  return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
}

// 조준 중 패트롤. 화면 밖에 머무는 시간이 5초를 넘으면 안 되므로,
// wait의 상한과 enter의 길이를 합쳐도 5000 아래가 되도록 값을 고정한다.
export const PATROL = { exit: 800, waitMin: 900, waitMax: 2000, enter: 800, roamMin: 900, roamMax: 1800 };
// 걸어 나가고 들어오는 CSS 전환 시간. buddy.css의 .buddy-stage transition과 같아야
// 단계가 끝나도 아직 걷고 있는 드리프트가 안 생긴다.
export const WALK_MS = 800;
export const MAX_OFFSCREEN_MS = PATROL.waitMax + PATROL.enter + WALK_MS;
export const OFFSCREEN_LIMIT_MS = 5000;

/** 현재 위치에서 최소 20% 떨어진 새 목표. 양끝은 조금 비워 둔다. */
export function nextTarget(current, random = Math.random) {
  for (let tries = 0; tries < 8; tries++) {
    const x = 0.08 + random() * 0.84;
    if (Math.abs(x - current) >= 0.2) return x;
  }
  return current > 0.5 ? 0.08 : 0.92;
}

export const patrolOffscreen = phase => phase === 'wait';

/** roam → exit → wait(화면 밖) → enter → roam. 시간이 안 됐으면 그대로 둔다. */
export function patrolStep(state, now, random = Math.random) {
  if (now < state.until) return state;
  switch (state.phase) {
    case 'roam': {
      const side = random() < 0.5 ? -1 : 1;
      return { phase: 'exit', side, until: now + PATROL.exit, x: side < 0 ? -0.25 : 1.25 };
    }
    case 'exit':
      return { ...state, phase: 'wait', until: now + PATROL.waitMin + random() * (PATROL.waitMax - PATROL.waitMin) };
    case 'wait': {
      const side = random() < 0.5 ? -1 : 1;
      return { phase: 'enter', side, until: now + PATROL.enter, x: side < 0 ? 0.12 : 0.88 };
    }
    default:
      return { ...state, phase: 'roam', until: now + PATROL.roamMin + random() * (PATROL.roamMax - PATROL.roamMin), x: nextTarget(state.x, random) };
  }
}

// 집어던지기. y는 바닥에서 띄운 높이(px), 위가 +.
// 길이 단위 상수(gravity, rest)는 1024x768 기준이고, bounds.scale로 기기 크기에 맞춰 늘린다.
// 작은 폰에서 손가락 속도(px/s)도 같이 작아지므로, 스케일을 안 먹이면 포물선만 쪼그라든다.
export const TOSS = {
  gravity: 1800,     // 체공 시간을 벌어 포물선이 보이게
  bounce: 0.58,      // 바닥 반발
  wallBounce: 0.66,  // 벽은 바닥보다 잘 튕긴다
  friction: 0.88,    // 바닥에 닿을 때마다 가로 속도에 곱한다
  air: 0.35,         // 공기저항. 벽 사이 무한 왕복을 막는 종료 보장
  rest: 90,          // 이보다 느리면 멈춘 것으로 본다
};
export const MAX_FLIGHT_MS = 3200;
// 비행 상한에 걸렸을 때. 좌표를 옮기면 눈에 띄게 끊기므로, 대신 무겁고 안 튀게 만들어 떨군다.
export const HURRY_GRAVITY = 2.5;
export const HURRY_BOUNCE = 0.3;

/** 한 스텝 적분. impact는 이번 스텝에 부딪힌 곳('floor'|'wall'|'ceiling') 또는 null. */
export function tossStep(body, dt, bounds) {
  if (body.resting) return body;
  const scale = bounds.scale ?? 1;
  const hurrying = body.hurry === true;
  const gravity = TOSS.gravity * scale * (hurrying ? HURRY_GRAVITY : 1);
  const floorBounce = TOSS.bounce * (hurrying ? HURRY_BOUNCE : 1);
  const wallBounce = TOSS.wallBounce * (hurrying ? HURRY_BOUNCE : 1);
  const rest = TOSS.rest * scale;
  const drag = Math.max(0, 1 - TOSS.air * dt);
  let vx = body.vx * drag;
  let vy = body.vy * drag - gravity * dt;
  let x = body.x + vx * dt;
  let y = body.y + vy * dt;
  let impact = null;
  // 미끄러지는 동안에는 매 프레임이 접촉이다. 연출이 도배되지 않게 느린 접촉은 보고하지 않는다.
  if (x < bounds.left || x > bounds.right) {
    const side = x < bounds.left ? 1 : -1;
    const hit = Math.abs(vx);
    x = side > 0 ? bounds.left : bounds.right;
    vx = side * hit * wallBounce;
    if (hit >= rest) impact = 'wall';
  }
  if (y > bounds.top) {
    const hit = Math.abs(vy);
    y = bounds.top;
    vy = -hit * wallBounce;
    if (hit >= rest) impact = 'ceiling';
  }
  if (y < 0) {
    const hit = Math.abs(vy);
    y = 0;
    vy = hit * floorBounce;
    vx *= TOSS.friction;
    if (vy < rest) vy = 0;
    if (hit >= rest) impact = 'floor';
  }
  const resting = y === 0 && vy === 0 && Math.abs(vx) < rest;
  return { x, y, vx: resting ? 0 : vx, vy, resting, impact, hurry: body.hurry === true };
}

// 걸음은 거리와 무관하게 0.8초였다. 짧게 옮기면 굼뜨고 멀리 가면 순간이동처럼 보였다.
// 이제 일정한 속도로 걷되, 상한이 WALK_MS라 패트롤의 5초 복귀 불변식은 그대로다.
export const WALK_SPEED = 420;
export const WALK_MIN_MS = 200;
export function walkDuration(distancePx) {
  const distance = Math.abs(Number(distancePx)) || 0;
  return Math.min(WALK_MS, Math.max(WALK_MIN_MS, Math.round(distance / WALK_SPEED * 1000)));
}

/** 기분 + 무입력 시간 + 패트롤 단계 → CSS가 쓸 포즈 이름. */
export function poseFor(mood, idleMs, patrolPhase) {
  if (mood === 'held' || mood === 'thrown' || mood === 'dizzy' || mood === 'pet') return mood;
  if (mood === 'watch') return 'watch';
  if (mood === 'cheer') return 'cheer';
  if (mood === 'perfect') return 'spin';
  if (mood === 'fail') return 'fail';
  if (mood === 'last') return 'last';
  if (mood === 'aim') {
    if (patrolPhase === 'exit' || patrolPhase === 'enter') return 'walk';
    if (patrolPhase === 'wait') return 'walk';
    return idleMs >= IDLE_YAWN_MS ? 'yawn' : 'walk';
  }
  return idleMs >= IDLE_YAWN_MS ? 'yawn' : 'stand';
}
