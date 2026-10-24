import { describe, expect, it } from 'vitest';
import { aimDirection, aimFromPoint } from './aim';
import { cmToPct, pctToCm } from './lane';

describe('pctToCm', () => {
  it.each([60, 72.5, 92])('inverts cmToPct at top %f', top => {
    for (const cm of [0, 25, 53, 80, 105]) expect(pctToCm(cmToPct(cm, top), top)).toBeCloseTo(cm);
  });
});

describe('aimFromPoint', () => {
  it('aims straight ahead at the start column', () => {
    expect(aimFromPoint(53, 53, 24.8)).toBe(90);
  });

  it.each([[73, 20, 135], [33, 20, 45], [73, 70, 106], [33, 70, 74]])(
    'aims at (%i, %i) as %i degrees', (x, y, expected) => {
      expect(aimFromPoint(53, x, y)).toBe(expected);
    });

  it('clamps a sideways point to the gutter angles', () => {
    expect(aimFromPoint(53, 1000, 0)).toBe(180);
    expect(aimFromPoint(53, -1000, 0)).toBe(0);
  });

  it('round-trips through aimDirection', () => {
    for (const aim of [1, 45, 90, 135, 179]) {
      const { dx, dy } = aimDirection(aim);
      expect(aimFromPoint(53, 53 + dx * 40, dy * 40)).toBe(aim);
    }
  });
});
