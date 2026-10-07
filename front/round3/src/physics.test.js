import test from 'node:test';
import assert from 'node:assert/strict';
import { rounds, evaluate } from './physics.js';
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
