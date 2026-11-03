import test from 'node:test';
import assert from 'node:assert/strict';
import { rounds, evaluate, animateShot, simulateShot, impactPoints, radius, rimRadius } from './physics.js';
import { fromVertex } from './vertex.js';

test('vertex controls preserve the release point and allow every round to be cleared', () => {
  const { a, b } = fromVertex(5.3, 6.5);
  assert.ok(Math.abs(a * 5.3 ** 2 + 6.5 - 2) < 1e-10);
  assert.ok(Math.abs(-b / (2 * a) - 5.3) < 1e-10);
  for (const level of rounds) {
    let found = false;
    for (let pi = 10; pi <= 120 && !found; pi++) {
      for (let qi = 25; qi <= 90; qi++) {
        const shot = fromVertex(pi / 10, qi / 10);
        if (shot.a >= -2 && shot.a <= -.01 && shot.b >= .1 && shot.b <= 8 && evaluate(shot.a, shot.b, level).perfect) { found = true; break; }
      }
    }
    assert.ok(found, `vertex input must allow a perfect shot: ${level.name}`);
  }
});

test('every round has a perfect shot with supported coefficient precision', () => {
  for (const level of rounds) {
    let solution = false;
    for (let ai = -200; ai < 0; ai++) {
      const a = ai / 100, b = Math.round((level.y - 2 - a * level.x ** 2) / level.x * 100) / 100;
      if (b >= .1 && b <= 8 && evaluate(a, b, level).perfect) { solution = true; break; }
    }
    assert.ok(solution, level.name);
  }
});

test('low shots fail and all valid coefficient extremes yield finite endpoints', () => {
  for (const level of rounds) {
    assert.equal(evaluate(-2, .1, level).success, false);
    for (const a of [-2, -.16, -.01]) for (const b of [.1, 1.7, 8]) {
      const result = evaluate(a, b, level);
      assert.ok(Number.isFinite(result.end) && result.end > 0 && result.end <= 15.5);
    }
  }
});

test('backboard reflects a bank shot into the rim without a swish bonus', () => {
  const level = { x: 9, y: 3.5, rim: .62, obstacles: [] };
  const result = evaluate(-.1, 1.14, level);
  assert.equal(result.success, true);
  assert.equal(result.perfect, false);
  assert.equal(result.bank, true);
  const frames = animateShot(-.1, 1.14, level, result);
  const scored = frames.findIndex(frame => frame.scored);
  assert.ok(scored > 0);
  assert.ok(frames.slice(scored).some(frame => Math.abs(frame.net) > .2));
  const floor = frames.findIndex((frame, i) => i > scored && frame.y === radius);
  assert.ok(floor > scored);
  assert.ok(frames.slice(floor + 1).some(frame => frame.y > radius + .1));
  assert.equal(frames.at(-1).y, radius);
  assert.ok(frames.every(frame => Number.isFinite(frame.x) && frame.y >= radius));
});

test('frames carry the age of the goal so the court effect can fade itself out', () => {
  const level = { x: 9, y: 3.5, rim: .62, obstacles: [] };
  const frames = animateShot(-.1, 1.14, level);
  const scored = frames.findIndex(frame => frame.scored);
  assert.ok(scored > 0);
  assert.ok(frames.slice(0, scored).every(frame => frame.since === -1));
  assert.ok(frames[scored].since >= 0 && frames[scored].since < .05);
  // 골 이후로는 단조 증가해야 연출이 한 번만 재생된다.
  const after = frames.slice(scored).map(frame => frame.since);
  assert.ok(after.every((value, i) => i === 0 || value > after[i - 1]));
  assert.ok(after.at(-1) > 1.1);

  const missed = animateShot(-.4, 1.14, level);
  assert.ok(missed.every(frame => frame.since === -1));
});

test('a wall before the backboard deflects the shot away instead of ending it', () => {
  const result = evaluate(-.1, 1.14, { x: 9, y: 3.5, rim: .62, obstacles: [{ x: 4, width: .6, bottom: 0, top: 8 }] });
  assert.equal(result.success, false);
  assert.equal(result.bank, false);
  assert.equal(result.deflected, true);
});

// 서버 app/physics.py의 같은 이름 테스트와 짝이다. 둘이 어긋나면 기록이 거부된다.
test('a deflected ball that still drops through the hoop scores', () => {
  const level = { x: 9, y: 3.5, rim: .62, obstacles: [{ x: 3, width: .3, bottom: 0, top: 4 }] };
  const result = evaluate(-.09, 1.018, level);
  assert.equal(result.success, true);
  assert.equal(result.deflected, true);
  assert.equal(result.perfect, false);
});

test('impacts keep the collision that decided the shot and drop the floor rest', () => {
  const blocked = simulateShot(-.1, 1.14, { x: 9, y: 3.5, rim: .62, obstacles: [{ x: 4, width: .6, bottom: 0, top: 8 }] });
  // 바닥에 내려앉은 뒤로도 접촉이 쌓여서 대부분이 floor다. 그대로 그리면 바닥이 파편밭이 된다.
  assert.ok(blocked.contacts.filter(hit => hit.kind === 'floor').length > 100);
  const impacts = impactPoints(blocked.contacts);
  assert.deepEqual(impacts.map(hit => hit.kind), ['wall']);
  assert.ok(impacts.every(hit => Number.isFinite(hit.nx) && Number.isFinite(hit.ny) && Number.isFinite(hit.t)));

  // 백보드를 맞고 들어간 슛은 그 백보드 접촉이 남아야 한다.
  const banked = simulateShot(-.1, 1.14, { x: 9, y: 3.5, rim: .62, obstacles: [] });
  assert.equal(banked.bank, true);
  assert.ok(impactPoints(banked.contacts).some(hit => hit.kind === 'board'));
});

test('rim contact can bounce in or out, and never awards a swish bonus', () => {
  const level = {x:9,y:3.5,rim:.62,obstacles:[]};
  for(const [b,success] of [[1.1,true],[1.12,false]]) {
    const result=simulateShot(-.1,b,level);
    assert.equal(result.success,success);
    assert.equal(result.perfect,false);
    assert.ok(result.contacts.some(c=>c.kind==='rim'));
    for(const frame of result.frames)for(const rimX of [level.x-level.rim,level.x+level.rim]) {
      assert.ok(Math.hypot(frame.x-rimX,frame.y-level.y)>=radius+rimRadius-1e-6);
    }
  }
});

test('the entire rebound and floor animation collides with the back of a wall', () => {
  const level={x:9,y:3.5,rim:.62,obstacles:[{x:7,width:.6,bottom:0,top:3}]};
  const result=simulateShot(-.1,1.21,level);
  assert.ok(result.contacts.some(c=>c.kind==='board'));
  assert.ok(result.contacts.some(c=>c.kind==='wall'&&c.nx===1&&c.vx>0));
  for(const frame of result.frames) {
    const dx=frame.x-Math.max(7,Math.min(7.6,frame.x));
    const dy=frame.y-Math.max(0,Math.min(3,frame.y));
    assert.ok(Math.hypot(dx,dy)>=radius-1e-6);
  }
});

test('animation and scoring agree after repeated rim and board contacts', () => {
  const level={x:9,y:3.5,rim:.62,obstacles:[]};
  for(const b of [1.1,1.11,1.12,1.14,1.3]) {
    const result=evaluate(-.1,b,level), animation=simulateShot(-.1,b,level);
    assert.equal(animation.success,result.success);
    assert.equal(animation.perfect,result.perfect);
    assert.equal(animation.frames.some(frame=>frame.scored),result.success);
  }
});
