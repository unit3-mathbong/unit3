import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  IDLE_YAWN_MS, MAX_OFFSCREEN_MS, OFFSCREEN_LIMIT_MS, PATROL, SPEAK_COOLDOWN, TOSS, WALK_MS,
  nextTarget, patrolOffscreen, patrolStep, pickLine, pickPool, poseFor, tossStep,
} from './buddy-brain.js';
import { LINES } from './buddy-lines.js';

const first = () => 0;

test('쿨다운 안에서는 평범한 기분이 입을 다문다', () => {
  const state = { lastLine: '', lastSpokenAt: 1000 };
  assert.equal(pickLine(['가', '나'], state, 1000 + SPEAK_COOLDOWN - 1, 'aim', first), null);
  assert.equal(pickLine(['가', '나'], state, 1000 + SPEAK_COOLDOWN, 'aim', first), '가');
});

test('사건은 쿨다운을 무시한다', () => {
  const state = { lastLine: '', lastSpokenAt: 1000 };
  for (const mood of ['perfect', 'fail', 'cheer', 'last', 'held', 'thrown']) {
    assert.ok(pickLine(['가', '나'], state, 1001, mood, first), `${mood}는 말해야 한다`);
  }
});

test('직전에 한 말은 다시 고르지 않는다', () => {
  const state = { lastLine: '가', lastSpokenAt: -Infinity };
  for (let i = 0; i < 20; i++) {
    assert.notEqual(pickLine(['가', '나', '다'], state, 0, 'aim', Math.random), '가');
  }
});

test('후보가 하나뿐이면 반복이라도 말한다', () => {
  assert.equal(pickLine(['혼자'], { lastLine: '혼자', lastSpokenAt: -Infinity }, 0, 'aim', first), '혼자');
});

test('pickPool은 실패 원인별로 갈리고 모르는 원인은 공용으로 떨어진다', () => {
  assert.equal(pickPool(LINES, 2, 'fail', 'short')[0], '빗변은 두 변 중 어느 쪽보다도 길다옹.');
  assert.notDeepEqual(pickPool(LINES, 3, 'fail', 'defender'), pickPool(LINES, 3, 'fail', 'ceiling'));
  assert.deepEqual(pickPool(LINES, 3, 'fail', undefined), LINES.common.fail);
  assert.deepEqual(pickPool(LINES, 1, 'held'), LINES.common.held);
  assert.deepEqual(pickPool(LINES, 9, 'aim'), []);
});

test('모든 대사가 한 줄 한 문장이고 28자를 넘지 않는다', () => {
  const walk = (node, path) => {
    if (Array.isArray(node)) {
      for (const line of node) {
        assert.equal(typeof line, 'string', `${path} 대사는 문자열이어야 한다`);
        assert.equal(line, line.trim(), `${path}: "${line}" 앞뒤 공백`);
        assert.ok(!line.includes('\n'), `${path}: "${line}" 줄바꿈 금지`);
        assert.ok(line.length <= 28, `${path}: "${line}" ${line.length}자 — 말풍선이 두 줄 된다`);
        const body = line.replace(/[.!?~…]+$/u, '');
        assert.ok(!/[.!?]/u.test(body), `${path}: "${line}" 한 문장만 — 훈수 뒤에 조언을 붙이지 않는다`);
        assert.ok(body.length > 0, `${path}: "${line}" 내용이 없다`);
      }
      return;
    }
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`);
  };
  walk(LINES, 'LINES');
});

test('패트롤은 roam → exit → wait → enter를 돌고 wait에서만 화면 밖이다', () => {
  let state = { phase: 'roam', until: 0, x: 0.5, side: -1 };
  const seen = [];
  let now = 0;
  for (let i = 0; i < 4; i++) {
    state = patrolStep(state, now, () => 0.99);
    seen.push(state.phase);
    now = state.until;
  }
  assert.deepEqual(seen, ['exit', 'wait', 'enter', 'roam']);
  assert.ok(patrolOffscreen('wait'));
  assert.ok(!patrolOffscreen('roam') && !patrolOffscreen('enter') && !patrolOffscreen('exit'));
});

test('시간이 안 됐으면 패트롤이 그대로 머문다', () => {
  const state = { phase: 'roam', until: 500, x: 0.5, side: -1 };
  assert.equal(patrolStep(state, 499, first), state);
});

test('화면 밖 체류가 5초를 절대 못 넘는다', () => {
  assert.ok(MAX_OFFSCREEN_MS < OFFSCREEN_LIMIT_MS, `${MAX_OFFSCREEN_MS}ms는 5초 한도를 넘는다`);
  // 난수를 최대로 밀어도 wait 끝 + 복귀 걸음이 한도 안이어야 한다.
  let state = patrolStep({ phase: 'roam', until: 0, x: 0.5, side: -1 }, 0, () => 0.999999);
  state = patrolStep(state, state.until, () => 0.999999);
  const offscreenFrom = state.until - (PATROL.waitMin + (PATROL.waitMax - PATROL.waitMin) * 0.999999);
  const back = patrolStep(state, state.until, () => 0.999999).until;
  assert.ok(back - offscreenFrom < OFFSCREEN_LIMIT_MS, `${back - offscreenFrom}ms 동안 사라져 있다`);
});

test('새 목표는 최소 20% 떨어지고 범위 안이다', () => {
  for (let i = 0; i < 200; i++) {
    const current = Math.random();
    const target = nextTarget(current, Math.random);
    assert.ok(target >= 0.08 && target <= 0.92, `${target} 범위 밖`);
    assert.ok(Math.abs(target - current) >= 0.2 || target === 0.08 || target === 0.92);
  }
});

test('던진 단풍이는 유한 시간에 바닥에서 멈추고 경계를 못 벗어난다', () => {
  const bounds = { left: 40, right: 760, top: 260 };
  let body = { x: 400, y: 40, vx: 1900, vy: 1500, resting: false };
  let steps = 0;
  while (!body.resting && steps < 60 * 3) {
    body = tossStep(body, 1 / 60, bounds);
    assert.ok(body.x >= bounds.left - 1e-6 && body.x <= bounds.right + 1e-6, `x=${body.x} 경계 밖`);
    assert.ok(body.y >= 0 && body.y <= bounds.top + 1e-6, `y=${body.y} 경계 밖`);
    steps++;
  }
  assert.ok(body.resting, `3초 안에 멈추지 않는다 (${steps}프레임)`);
  assert.equal(body.y, 0);
  assert.equal(body.vx, 0);
});

test('멈춘 단풍이는 혼자 떨지 않는다', () => {
  const resting = { x: 100, y: 0, vx: 0, vy: 0, resting: true };
  assert.equal(tossStep(resting, 1 / 60, { left: 0, right: 200, top: 100 }), resting);
});

test('천장에 부딪히면 아래로 꺾인다', () => {
  const body = tossStep({ x: 100, y: 99, vx: 0, vy: 900, resting: false }, 1 / 60, { left: 0, right: 200, top: 100 });
  assert.equal(body.y, 100);
  assert.ok(body.vy < 0, '천장을 뚫고 올라간다');
});

test('포즈는 기분을 따르고, 오래 쉬면 하품한다', () => {
  assert.equal(poseFor('perfect', 0, 'roam'), 'spin');
  assert.equal(poseFor('fail', 0, 'roam'), 'fail');
  assert.equal(poseFor('watch', 0, 'roam'), 'watch');
  assert.equal(poseFor('aim', 0, 'exit'), 'walk');
  assert.equal(poseFor('aim', IDLE_YAWN_MS, 'roam'), 'yawn');
  assert.equal(poseFor('held', IDLE_YAWN_MS, 'roam'), 'held', '잡혀 있으면 하품하지 않는다');
  assert.equal(poseFor('idle', IDLE_YAWN_MS - 1, 'roam'), 'stand');
});

test('마찰과 반발이 에너지를 줄이는 쪽이다', () => {
  assert.ok(TOSS.bounce > 0 && TOSS.bounce < 1);
  assert.ok(TOSS.friction > 0 && TOSS.friction < 1);
});

test('CSS 걸음 전환이 패트롤 단계보다 길지 않다', () => {
  // 전환이 더 길면 단계가 끝나도 아직 걷고 있어서, 화면 밖 체류가 계산보다 늘어난다.
  const css = readFileSync(new URL('./buddy.css', import.meta.url), 'utf8');
  const seconds = Number(/\.buddy-stage\s*\{[^}]*transition:\s*transform\s+([\d.]+)s/u.exec(css)[1]);
  assert.equal(seconds * 1000, WALK_MS, 'buddy.css의 전환 시간과 WALK_MS가 어긋났다');
  assert.ok(WALK_MS <= PATROL.exit && WALK_MS <= PATROL.enter);
});
