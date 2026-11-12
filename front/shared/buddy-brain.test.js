import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  MAX_OFFSCREEN_MS,
  hintLine, hintWait, nextTarget, patrolOffscreen, patrolStep, pickLine, pickPool, poseFor, shouldLeave, tossStep, walkDuration,
} from './buddy-brain.js';
// 숫자는 전부 buddy-tune.js에 있다. 이 테스트가 그 파일의 불변식을 지킨다.
import {
  IDLE_YAWN_MS, LEAVE_MS, LEAVE_SPEED_MUL, OFFSCREEN_LIMIT_MS, PATROL, SPEAK_COOLDOWN, TOSS, WALK_MIN_MS, WALK_MS,
} from './buddy-tune.js';
import { LINES } from './buddy-lines.js';

const first = () => 0;

test('moving pets use their side walking pose during game cues', () => {
  for (const mood of ['aim', 'last', 'watch', 'cheer', 'perfect', 'fail']) {
    assert.equal(poseFor(mood, 0, 'enter', true), 'walk');
  }
  assert.equal(poseFor('last', 0, 'roam', false), 'last');
  assert.equal(poseFor('held', 0, 'roam', true), 'held');
});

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
  // 입장 안내는 쿨다운에 삼켜지면 통째로 사라진다. force가 그걸 막는다.
  const warm = { lastLine: '', lastSpokenAt: 1000 };
  assert.equal(pickLine(['가'], warm, 1001, 'aim', first), null);
  assert.equal(pickLine(['가'], warm, 1001, 'aim', first, true), '가');
});

test('pickPool은 실패 원인별로 갈리고 모르는 원인은 공용으로 떨어진다', () => {
  assert.equal(pickPool(LINES, 2, 'fail', 'short')[0], '대각선은 가로, 세로보다 길다옹.');
  assert.notDeepEqual(pickPool(LINES, 3, 'fail', 'defender'), pickPool(LINES, 3, 'fail', 'ceiling'));
  assert.deepEqual(pickPool(LINES, 3, 'fail', undefined), LINES.common.fail);
  assert.deepEqual(pickPool(LINES, 1, 'held'), LINES.common.held);
  assert.deepEqual(pickPool(LINES, 9, 'aim'), []);
  // 객체 풀은 fail 전용이 아니다. 반지름 화면은 aim에 why를 붙여 쓴다.
  assert.deepEqual(pickPool(LINES, 1, 'aim', 'formula'), ['원 둘레의 공식은 2 × 원주율 × 반지름이다옹.']);
  assert.deepEqual(pickPool(LINES, 1, 'aim'), LINES[1].aim.default);
  assert.deepEqual(pickPool(LINES, 1, 'aim', '없는원인'), LINES[1].aim.default);
  // 볼링 칭찬도 갈린다. 일부만 쓰러뜨리면 이유를 말하고, 전부면 그냥 칭찬한다.
  assert.equal(pickPool(LINES, 1, 'cheer', 'partial'), LINES[1].cheer.partial);
  assert.equal(pickPool(LINES, 1, 'cheer'), LINES[1].cheer.default);
  // 야구에서 막힌 건 답이 맞았을 때만 온다. 첫마디가 그걸 말해 줘야 한다.
  assert.match(pickPool(LINES, 2, 'fail', 'blocked')[0], /계산은 맞았/u);
});

test('연속으로 틀릴수록 뒤쪽(더 큰) 힌트가 나오고 끝에서 멈춘다', () => {
  const pool = ['작은', '중간', '큰'];
  assert.deepEqual([0, 1, 2, 3, 9].map(streak => hintLine(pool, streak)), ['작은', '중간', '큰', '큰', '큰']);
  assert.equal(hintLine([], 0), null);
  // 라운드별 원인 풀은 전부 3단계여야 단계가 게임마다 같은 속도로 커진다.
  for (const round of [1, 2, 3]) {
    for (const [why, lines] of Object.entries(LINES[round].fail)) assert.equal(lines.length, 3, `${round}.fail.${why}`);
  }
});

test('힌트가 떠 있는 동안에는 마지막 기회 인사를 미룬다', () => {
  assert.equal(hintWait('last', 3000, 1000), 2000);
  assert.equal(hintWait('last', 3000, 3000), 0, '힌트가 끝났으면 바로 말한다');
  assert.equal(hintWait('last', 0, 1000), 0, '힌트가 없었으면 바로 말한다');
  for (const mood of ['aim', 'watch', 'cheer', 'perfect', 'fail']) assert.equal(hintWait(mood, 3000, 1000), 0, `${mood}는 안 미룬다`);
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

const COURT = { left: 40, right: 760, top: 620, scale: 1 };
const fall = (body, bounds = COURT, limit = 60 * 10) => {
  let steps = 0;
  let current = body;
  while (!current.resting && steps < limit) {
    current = tossStep(current, 1 / 60, bounds);
    steps++;
  }
  return { body: current, steps };
};

test('던진 단풍이는 유한 시간에 바닥에서 멈추고 경계를 못 벗어난다', () => {
  let body = { x: 400, y: 40, vx: 1900, vy: 1500, resting: false };
  let steps = 0;
  while (!body.resting && steps < 60 * 10) {
    body = tossStep(body, 1 / 60, COURT);
    assert.ok(body.x >= COURT.left - 1e-6 && body.x <= COURT.right + 1e-6, `x=${body.x} 경계 밖`);
    assert.ok(body.y >= 0 && body.y <= COURT.top + 1e-6, `y=${body.y} 경계 밖`);
    steps++;
  }
  assert.ok(body.resting, `10초 안에 멈추지 않는다 (${steps}프레임)`);
  assert.equal(body.y, 0);
  assert.equal(body.vx, 0);
});

test('hurry를 켜면 순간이동 없이 훨씬 빨리 착지한다', () => {
  const launch = { x: 400, y: 300, vx: 900, vy: 1400, resting: false };
  const normal = fall({ ...launch });
  const hurried = fall({ ...launch, hurry: true });
  assert.ok(hurried.body.resting && normal.body.resting);
  assert.ok(hurried.steps < normal.steps * 0.6, `hurry ${hurried.steps} vs 보통 ${normal.steps} — 충분히 안 빠르다`);
  assert.equal(hurried.body.y, 0);
});

test('부딪힌 곳을 종류로 알려준다', () => {
  const wall = tossStep({ x: 755, y: 200, vx: 1200, vy: 0, resting: false }, 1 / 60, COURT);
  assert.equal(wall.impact, 'wall');
  assert.ok(wall.vx < 0, '벽에서 안 튕긴다');

  const ceiling = tossStep({ x: 400, y: 618, vx: 0, vy: 1200, resting: false }, 1 / 60, COURT);
  assert.equal(ceiling.impact, 'ceiling');
  assert.equal(ceiling.y, COURT.top);
  assert.ok(ceiling.vy < 0, '천장을 뚫고 올라간다');

  const floor = tossStep({ x: 400, y: 2, vx: 0, vy: -1200, resting: false }, 1 / 60, COURT);
  assert.equal(floor.impact, 'floor');
  assert.ok(floor.vy > 0, '바닥에서 안 튕긴다');

  const flying = tossStep({ x: 400, y: 300, vx: 100, vy: 0, resting: false }, 1 / 60, COURT);
  assert.equal(flying.impact, null, '허공에서 충돌이 보고된다');
});

test('바닥을 미끄러지는 동안에는 충돌을 도배하지 않는다', () => {
  // 느린 접촉까지 보고하면 먼지와 진동이 매 프레임 터진다.
  let body = { x: 400, y: 0, vx: 400, vy: 0, resting: false };
  let reported = 0;
  for (let i = 0; i < 180 && !body.resting; i++) {
    body = tossStep(body, 1 / 60, COURT);
    if (body.impact) reported++;
  }
  assert.equal(reported, 0, `미끄러지는데 충돌을 ${reported}번 보고했다`);
});

test('공기저항이 에너지를 단조 감소시킨다', () => {
  // 이게 있어야 벽 사이를 영원히 왕복하지 않는다.
  assert.ok(TOSS.air > 0);
  let body = { x: 400, y: 400, vx: 1500, vy: 0, resting: false };
  let previous = Infinity;
  for (let i = 0; i < 30; i++) {
    body = tossStep(body, 1 / 60, { ...COURT, top: 10000 });
    const speed = Math.abs(body.vx);
    assert.ok(speed <= previous + 1e-9, '수평 속도가 저절로 늘었다');
    previous = speed;
  }
});

test('물리 상수가 화면 크기에 맞춰 늘어난다', () => {
  // 작은 폰에서 손가락 속도도 작아지므로, 스케일이 없으면 포물선만 쪼그라든다.
  const small = tossStep({ x: 100, y: 200, vx: 0, vy: 0, resting: false }, 1 / 60, { left: 0, right: 400, top: 800, scale: 0.5 });
  const large = tossStep({ x: 100, y: 200, vx: 0, vy: 0, resting: false }, 1 / 60, { left: 0, right: 400, top: 800, scale: 2 });
  assert.ok(large.vy < small.vy, '큰 화면에서 중력이 더 세야 한다');
});

test('멈춘 단풍이는 혼자 떨지 않는다', () => {
  const resting = { x: 100, y: 0, vx: 0, vy: 0, resting: true };
  assert.equal(tossStep(resting, 1 / 60, COURT), resting);
});

test('걸음 시간은 거리에 비례하고 상한이 WALK_MS다', () => {
  assert.equal(walkDuration(0), WALK_MIN_MS);
  assert.equal(walkDuration(-200), walkDuration(200), '방향은 상관없다');
  // 표본 거리는 상한(WALK_MS)에 안 걸려야 한다. 걸리면 비례가 아니라 상한을 재는 테스트가 된다.
  assert.ok(walkDuration(100) < walkDuration(200), '거리가 멀면 더 오래 걸어야 한다');
  assert.ok(walkDuration(200) < walkDuration(240));
  for (const distance of [0, 50, 300, 1200, 100000, NaN, undefined]) {
    const ms = walkDuration(distance);
    assert.ok(ms >= WALK_MIN_MS && ms <= WALK_MS, `${distance} -> ${ms}ms 범위 밖`);
  }
});

test('포즈는 기분을 따르고, 오래 쉬면 하품한다', () => {
  assert.equal(poseFor('perfect', 0, 'roam'), 'spin');
  assert.equal(poseFor('fail', 0, 'roam'), 'fail');
  assert.equal(poseFor('watch', 0, 'roam'), 'watch');
  assert.equal(poseFor('aim', 0, 'exit'), 'walk');
  assert.equal(poseFor('aim', IDLE_YAWN_MS, 'roam'), 'yawn');
  // 도착해 서 있으면 걷기 애니메이션을 멈춘다. walking을 안 주면 서 있는 것으로 본다.
  assert.equal(poseFor('aim', 0, 'roam'), 'stand');
  assert.equal(poseFor('aim', 0, 'roam', true), 'walk');
  assert.equal(poseFor('aim', IDLE_YAWN_MS, 'roam', true), 'walk', '걷는 중엔 하품하지 않는다');
  assert.equal(poseFor('held', IDLE_YAWN_MS, 'roam'), 'held', '잡혀 있으면 하품하지 않는다');
  assert.equal(poseFor('idle', IDLE_YAWN_MS - 1, 'roam'), 'stand');
});

test('오래 막히면 떠나고 사건 중에는 안 떠난다', () => {
  assert.ok(shouldLeave('aim', LEAVE_MS));
  assert.ok(!shouldLeave('aim', LEAVE_MS - 1));
  assert.ok(shouldLeave('last', LEAVE_MS), '마지막 투구도 같은 문제를 붙잡고 있는 상태다');
  for (const mood of ['watch', 'cheer', 'fail', 'perfect', 'held', 'thrown', 'dizzy', 'pet']) {
    assert.ok(!shouldLeave(mood, LEAVE_MS * 10), `${mood}는 사건이라 떠나지 않는다`);
  }
  assert.ok(LEAVE_MS > IDLE_YAWN_MS, '하품보다 먼저 떠나면 하품을 볼 일이 없다');
  assert.ok(LEAVE_SPEED_MUL > 1, '나갈 때는 평소보다 빨라야 한다');
});

test('마찰과 반발이 에너지를 줄이는 쪽이다', () => {
  assert.ok(TOSS.bounce > 0 && TOSS.bounce < 1);
  assert.ok(TOSS.friction > 0 && TOSS.friction < 1);
});

test('CSS 걸음 전환이 패트롤 단계보다 길지 않다', () => {
  // 전환이 더 길면 단계가 끝나도 아직 걷고 있어서, 화면 밖 체류가 계산보다 늘어난다.
  const css = readFileSync(new URL('./buddy.css', import.meta.url), 'utf8');
  const fallback = Number(/\.buddy-stage\s*\{[^}]*transition:\s*transform\s+var\(--walk-dur,\s*(\d+)ms\)/u.exec(css)[1]);
  assert.equal(fallback, WALK_MS, 'buddy.css의 --walk-dur 기본값과 WALK_MS가 어긋났다');
  const seconds = fallback / 1000;
  assert.ok(WALK_MS <= PATROL.exit && WALK_MS <= PATROL.enter);
});
