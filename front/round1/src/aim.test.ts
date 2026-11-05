import { describe, expect, it } from "vitest";
import { aimAtRow, aimDirection } from "./aim";

describe("aimDirection", () => {
  it.each([
    [0, -1, 0],
    [90, 0, 1],
    [180, 1, 0],
  ])("returns exact cardinal components at %s degrees", (aim, dx, dy) => {
    expect(aimDirection(aim)).toEqual({ dx, dy });
  });

  it.each([
    [45, -Math.SQRT1_2, Math.SQRT1_2],
    [135, Math.SQRT1_2, Math.SQRT1_2],
  ])("returns a signed unit diagonal at %s degrees", (aim, dx, dy) => {
    const direction = aimDirection(aim);
    expect(direction.dx).toBeCloseTo(dx, 12);
    expect(direction.dy).toBeCloseTo(dy, 12);
    expect(Math.hypot(direction.dx, direction.dy)).toBeCloseTo(1, 12);
  });
});

describe("aimAtRow", () => {
  it("keeps the starting position for a straight shot", () => {
    expect(aimAtRow(37, 90, 80)).toBe(37);
  });

  it.each([
    [45, 32.5],
    [135, 72.5],
  ])("projects a %s-degree shot to the row", (aim, expected) => {
    expect(aimAtRow(52.5, aim, 20)).toBeCloseTo(expected, 12);
  });

  it.each([0, 105])("includes the lane edge at %s cm", (edge) => {
    expect(aimAtRow(edge, 90, 50)).toBe(edge);
  });

  it.each([45, 135])("rejects a %s-degree shot beyond the lane", (aim) => {
    expect(aimAtRow(52.5, aim, 60)).toBeNull();
  });

  it.each([0, 180, 225, 270, 315])("rejects horizontal or backward aim %s", (aim) => {
    expect(aimAtRow(52.5, aim, 20)).toBeNull();
  });

  it.each([
    [NaN, 90, 20],
    [Infinity, 90, 20],
    [-Infinity, 90, 20],
    [52.5, NaN, 20],
    [52.5, Infinity, 20],
    [52.5, -Infinity, 20],
    [52.5, 45, NaN],
    [52.5, 45, Infinity],
    [52.5, 45, -Infinity],
  ])("rejects a nonfinite intersection from (%s, %s, %s)", (startX, aim, y) => {
    expect(aimAtRow(startX, aim, y)).toBeNull();
  });
});
