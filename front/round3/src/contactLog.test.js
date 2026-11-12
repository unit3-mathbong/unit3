import test from 'node:test';
import assert from 'node:assert/strict';
import { rounds, simulateShot } from './physics.js';
import { fromVertex } from './vertex.js';
import { contactLog } from './contactLog.js';

// 낮게 깔리는 슛. x=4에 서 있는 상자(높이 4.8)를 넘지 못하고 부딪힌다.
const { a, b } = fromVertex(6, 3);

test('고정 장애물에 맞은 접촉은 obstacle로 남는다', () => {
  const level = rounds[0];
  const log = contactLog(simulateShot(a, b, level).contacts, level);
  assert.equal(log[0].kind, 'obstacle');
  assert.ok(!log.some(hit => hit.kind === 'wall' || hit.kind === 'defender'));
});

test('같은 자리의 수비수에 맞은 접촉은 defender로 남는다', () => {
  const level = { ...rounds[0], obstacles: [],
    defenders: [{ x: 4, width: .6, height: 4.8, minX: 4, maxX: 4, travel: 0, jumpHeight: 0, motionSeed: 1 }] };
  const log = contactLog(simulateShot(a, b, level).contacts, level);
  assert.equal(log[0].kind, 'defender');
  assert.ok(!log.some(hit => hit.kind === 'wall' || hit.kind === 'obstacle'));
});

test('기록은 16개까지, 소수 3자리까지만 남긴다', () => {
  const contacts = Array.from({ length: 40 }, (_, i) => ({ t: i / 7, x: 1 / 3, y: 2 / 3, nx: 0, ny: 1, vx: 1 / 9, vy: -1 / 9, kind: 'floor' }));
  const log = contactLog(contacts, rounds[0]);
  assert.equal(log.length, 16);
  assert.deepEqual(log[1], { t: .143, x: .333, y: .667, vx: .111, vy: -.111, kind: 'floor' });
  assert.ok(JSON.stringify({ contacts: log }).length < 2000);
});
