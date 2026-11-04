// 단풍이 버디의 순수 로직. DOM을 전혀 건드리지 않아서 node --test로 돌릴 수 있다.
// 화면 쪽은 buddy.js, 대사는 buddy-lines.js.

export const SPEAK_COOLDOWN = 10000;
export const IDLE_YAWN_MS = 15000;
export const BUBBLE_MS = 2500;

// 사건은 쿨다운을 무시한다. 사건이 곧 재미고, 침묵하면 반응이 없는 것처럼 보인다.
const PRIORITY = new Set(['perfect', 'fail', 'cheer', 'last', 'held', 'thrown', 'dizzy', 'pet']);
export const isPriority = mood => PRIORITY.has(mood);

/** 라운드·기분·실패원인으로 대사 후보를 고른다. 없으면 공용으로 떨어진다. */
export function pickPool(lines, round, mood, why) {
  const game = lines[round] ?? {};
  if (mood === 'fail') {
    const causes = game.fail ?? {};
    return causes[why] ?? lines.common.fail ?? [];
  }
  return game[mood] ?? lines.common[mood] ?? [];
}

/** 쿨다운 안이면 null. 직전에 한 말은 다시 고르지 않는다. */
export function pickLine(pool, state, now, mood, random = Math.random) {
  if (!pool?.length) return null;
  if (!isPriority(mood) && now - state.lastSpokenAt < SPEAK_COOLDOWN) return null;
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
export const TOSS = { gravity: 2600, bounce: 0.42, friction: 0.72, rest: 110 };
// 아무리 세게 던져도 이만큼 지나면 바닥으로 내려 보낸다. 공중 체류 상한.
export const MAX_FLIGHT_MS = 2200;

/** 한 스텝 적분. 벽·천장·바닥에서 튕기고, 느려지면 resting으로 끝난다. */
export function tossStep(body, dt, bounds) {
  if (body.resting) return body;
  let vx = body.vx;
  let vy = body.vy - TOSS.gravity * dt;
  let x = body.x + vx * dt;
  let y = body.y + vy * dt;
  let bounced = false;
  if (x < bounds.left) { x = bounds.left; vx = -vx * TOSS.bounce; bounced = true; }
  else if (x > bounds.right) { x = bounds.right; vx = -vx * TOSS.bounce; bounced = true; }
  if (y > bounds.top) { y = bounds.top; vy = -Math.abs(vy) * TOSS.bounce; bounced = true; }
  if (y < 0) {
    y = 0;
    bounced = true;
    vy = Math.abs(vy) * TOSS.bounce;
    vx *= TOSS.friction;
    if (vy < TOSS.rest) vy = 0;
  }
  const resting = y === 0 && vy === 0 && Math.abs(vx) < TOSS.rest;
  return { x, y, vx: resting ? 0 : vx, vy, resting, bounced };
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
