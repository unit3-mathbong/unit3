import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimError } from './aimValidation.js';

test('q=10 gives an explicit range error rather than silently hiding trajectory', () => {
  assert.match(aimError('5', '10'), /2.5~9/);
  assert.match(aimError('5', '10'), /궤적/);
  assert.equal(aimError('5', '9'), '');
  assert.equal(aimError('1.5', '2.8'), '');
});
test('empty, nonfinite and unsupported trajectories explain how to correct them', () => {
  for (const p of ['', 'NaN', 'Infinity', '0', '13']) assert.ok(aimError(p, '5'));
  for (const q of ['', 'NaN', 'Infinity', '2', '10']) assert.ok(aimError('5', q));
  assert.match(aimError('1', '9'), /조합/);
});
