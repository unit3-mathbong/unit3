// 단풍이 버디의 순수 로직. DOM을 전혀 건드리지 않아서 node --test로 돌릴 수 있다.
// 숫자는 buddy-tune.js, 화면은 buddy.js, 대사는 buddy-lines.js.
import {
  EDGE, ENTER_X, HURRY_BOUNCE, HURRY_GRAVITY, IDLE_YAWN_MS, LEAVE_MS, OFFSCREEN_X,
  PATROL, ROAM_MIN_STEP, SPEAK_COOLDOWN, TOSS, WALK_MIN_MS, WALK_MS, WALK_SPEED,
} from './buddy-tune.js?v=danpoong-4';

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

/** 원인이 붙은 오답은 연속으로 틀린 횟수만큼 뒤쪽(더 큰 힌트) 대사를 고른다. */
export const hintLine = (pool, streak) => pool[Math.min(streak, pool.length - 1)] ?? null;

/** 실패 힌트 말풍선이 떠 있는 동안에는 '마지막 기회' 인사를 미룬다. 기다릴 ms를 돌려준다.
 *  농구는 두 번째 실패 직후 곧바로 마지막 조준으로 넘어가서, 안 미루면 힌트가 바로 덮인다. */
export const hintWait = (mood, hintUntil, now) => (mood === 'last' ? Math.max(0, hintUntil - now) : 0);

/** 조준 상태로 이만큼 아무 일도 없으면 인사하고 밖으로 나간다. 사건 기분은 금세 지나가므로 뺀다. */
export const shouldLeave = (mood, idleMs) => (mood === 'aim' || mood === 'last') && idleMs >= LEAVE_MS;

// 화면 밖에 머무는 시간. buddy-tune.js의 OFFSCREEN_LIMIT_MS 아래여야 하고, 테스트가 막는다.
export const MAX_OFFSCREEN_MS = PATROL.waitMax + PATROL.enter + WALK_MS;

/** 현재 위치에서 최소 ROAM_MIN_STEP 떨어진 새 목표. 양끝은 조금 비워 둔다. */
export function nextTarget(current, random = Math.random) {
  for (let tries = 0; tries < 8; tries++) {
    const x = EDGE + random() * (1 - 2 * EDGE);
    if (Math.abs(x - current) >= ROAM_MIN_STEP) return x;
  }
  return current > 0.5 ? EDGE : 1 - EDGE;
}

export const patrolOffscreen = phase => phase === 'wait';

/** roam → exit → wait(화면 밖) → enter → roam. 시간이 안 됐으면 그대로 둔다. */
export function patrolStep(state, now, random = Math.random) {
  if (now < state.until) return state;
  switch (state.phase) {
    case 'roam': {
      const side = random() < 0.5 ? -1 : 1;
      return { phase: 'exit', side, until: now + PATROL.exit, x: side < 0 ? -OFFSCREEN_X : 1 + OFFSCREEN_X };
    }
    case 'exit':
      return { ...state, phase: 'wait', until: now + PATROL.waitMin + random() * (PATROL.waitMax - PATROL.waitMin) };
    case 'wait': {
      const side = random() < 0.5 ? -1 : 1;
      return { phase: 'enter', side, until: now + PATROL.enter, x: side < 0 ? ENTER_X : 1 - ENTER_X };
    }
    default:
      return { ...state, phase: 'roam', until: now + PATROL.roamMin + random() * (PATROL.roamMax - PATROL.roamMin), x: nextTarget(state.x, random) };
  }
}

/** 한 스텝 적분. impact는 이번 스텝에 부딪힌 곳('floor'|'wall'|'ceiling') 또는 null.
 *  y는 바닥에서 띄운 높이(px), 위가 +. bounds.scale로 기기 크기에 맞춘다. */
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
export function walkDuration(distancePx) {
  const distance = Math.abs(Number(distancePx)) || 0;
  return Math.min(WALK_MS, Math.max(WALK_MIN_MS, Math.round(distance / WALK_SPEED * 1000)));
}

/** 기분 + 무입력 시간 + 패트롤 단계 → CSS가 쓸 포즈 이름.
 *  walking을 안 주면 서 있는 것으로 본다. */
export function poseFor(mood, idleMs, patrolPhase, walking = false) {
  if (mood === 'held' || mood === 'thrown' || mood === 'dizzy' || mood === 'pet') return mood;
  // Returning from outside the screen must walk, even during a last-round cue.
  if (walking) return 'walk';
  if (mood === 'watch') return 'watch';
  if (mood === 'cheer') return 'cheer';
  if (mood === 'perfect') return 'spin';
  if (mood === 'fail') return 'fail';
  if (mood === 'last') return 'last';
  if (mood === 'aim') {
    // 걷는 중이거나 나들이 단계면 걷기. 도착해 서 있으면 숨쉬기(오래 쉬면 하품).
    if (patrolPhase !== 'roam' || walking) return 'walk';
    return idleMs >= IDLE_YAWN_MS ? 'yawn' : 'stand';
  }
  return idleMs >= IDLE_YAWN_MS ? 'yawn' : 'stand';
}
