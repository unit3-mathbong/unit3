import { describe, expect, it } from "vitest";
import { cmToPct, firstHit, knockedPins, laneWidthPct, pctToCm } from "./lane";

describe("laneWidthPct", () => {
  it("collapses at the vanishing row", () => {
    expect(laneWidthPct(53)).toBe(0);
  });

  it("has the full width at the ball start", () => {
    expect(laneWidthPct(92)).toBe(76);
  });

  it("has half the width halfway to the vanishing row", () => {
    expect(laneWidthPct(72.5)).toBe(38);
  });
});

describe("lane coordinate projection", () => {
  it.each([
    [92, 11, 87],
    [72.5, 30, 68],
    [53, 49, 49],
  ])("projects endpoints and center at row %s", (top, left, right) => {
    expect(cmToPct(0, top)).toBeCloseTo(left, 12);
    expect(cmToPct(52.5, top)).toBe(49);
    expect(cmToPct(105, top)).toBeCloseTo(right, 12);
  });

  it.each([67, 72, 72.5, 92])("roundtrips lane positions at row %s", (top) => {
    for (const cm of [0, 7, 22, 52.5, 83, 98, 105]) {
      expect(pctToCm(cmToPct(cm, top), top)).toBeCloseTo(cm, 10);
    }
  });

  it("inverts hand-derived endpoints and center at the start row", () => {
    expect(pctToCm(11, 92)).toBe(0);
    expect(pctToCm(49, 92)).toBe(52.5);
    expect(pctToCm(87, 92)).toBe(105);
  });

  it("defaults projection to the pin row but inverse projection to the ball start", () => {
    // Row 72 is 19/39 of the way from the vanishing row to the start.
    expect(cmToPct(105)).toBeCloseTo(49 + 722 / 39, 12);
    expect(cmToPct(105)).toBe(cmToPct(105, 72));
    expect(pctToCm(87)).toBe(105);
    expect(pctToCm(87)).toBe(pctToCm(87, 92));
    expect(pctToCm(cmToPct(105))).toBeCloseTo(1015 / 13, 12);
    expect(pctToCm(cmToPct(105), 72)).toBeCloseTo(105, 12);
  });
});

describe("knockedPins", () => {
  it("returns no hits for an empty pin list", () => {
    expect(knockedPins([], 53, 20)).toEqual([]);
  });

  it("returns no hits when the ball misses all supplied pins", () => {
    expect(knockedPins([4, 5, 6], 0, 20)).toEqual([]);
  });

  it("returns multiple hits in input order without modifying the input", () => {
    const pins = [10, 9, 4, 5, 8, 7, 6];
    const original = [...pins];
    expect(knockedPins(pins, 53, 24)).toEqual([9, 5, 8]);
    expect(pins).toEqual(original);
  });

  // Pin 5 is at 53 cm; a 20 cm ball and a 6 cm pin radius give 16 cm reach.
  it.each([37, 69])("excludes exact tangency at ball position %s", (ballX) => {
    expect(knockedPins([5], ballX, 20)).toEqual([]);
  });

  it.each([37.001, 68.999])("includes just-inside contact at ball position %s", (ballX) => {
    expect(knockedPins([5], ballX, 20)).toEqual([5]);
  });

  it("uses half the ball diameter to determine reach", () => {
    expect(knockedPins([5], 35, 20)).toEqual([]);
    expect(knockedPins([5], 35, 26)).toEqual([5]);
  });

  it.each([
    [10, 76],
    [-10, 30],
  ])("moves pin centers by a signed shift of %s cm", (shift, ballX) => {
    expect(knockedPins([5], ballX, 20)).toEqual([]);
    expect(knockedPins([5], ballX, 20, shift)).toEqual([5]);
  });
});

describe("firstHit", () => {
  const rack = Array.from({ length: 4 }, (_, row) => Array.from({ length: row + 1 }, (_, column) => (
    { id: row * (row + 1) / 2 + column + 1, x: 53 + (column - row / 2) * 20, y: 70 + row * 18 }
  ))).flat();
  const only = (...ids: number[]) => rack.filter(pin => ids.includes(pin.id));

  it("sends the head pin straight back on a centred throw", () => {
    expect(firstHit(rack, 53, 20)).toMatchObject({ id: 1, dx: 0, dy: 1 });
  });

  it("deflects the first pin away from the ball's side", () => {
    const hit = firstHit(rack, 50, 20)!;
    expect(hit.id).toBe(1);
    expect(hit.dx).toBeGreaterThan(0);
    expect(Math.hypot(hit.dx, hit.dy)).toBeCloseTo(1);
  });

  it("picks the nearest pin along the path, not every pin the ball reaches", () => {
    expect(firstHit(only(5, 7), 20, 20)?.id).toBe(7);
    expect(firstHit(rack, 43, 20)?.id).toBe(1);
  });

  it("keeps a single pin when two are struck at once", () => {
    expect(firstHit(only(4, 5, 7), 43, 20)?.id).toBe(4);
  });

  it("returns nothing for a miss or a gutter ball", () => {
    expect(firstHit(only(5, 7), 90, 20)).toBeNull();
    expect(firstHit(rack, 5, 20)).toBeNull();
    expect(firstHit(rack, 100, 20)).toBeNull();
  });
});
