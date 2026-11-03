export const PIN_POSITIONS: Record<number, number> = {
  4: 22,
  5: 53,
  6: 83,
  7: 7,
  8: 37,
  9: 68,
  10: 98,
};

// 4번째 줄(7·8·9·10)이 더 멀고, 3번째 줄(4·5·6)이 앞이다. 화면 위쪽이 멀다.
export const PIN_ROW_PCT: Record<number, number> = {
  7: 67, 8: 67, 9: 67, 10: 67,
  4: 72, 5: 72, 6: 72,
};

export const LANE_WIDTH_CM = 105;
export const PIN_RADIUS_CM = 6;

export const BALL_START_TOP_PCT = 92;
const VANISHING_TOP_PCT = 53;
const VANISHING_LEFT_PCT = 49;

// Project onto the floor of school-aisle.png; top is the object's ground contact.
export function laneWidthPct(top: number): number {
  return 76 * (top - VANISHING_TOP_PCT) / (BALL_START_TOP_PCT - VANISHING_TOP_PCT);
}

export function cmToPct(cm: number, top = PIN_ROW_PCT[5]): number {
  return VANISHING_LEFT_PCT + (cm / LANE_WIDTH_CM - 0.5) * laneWidthPct(top);
}

// Inverse of cmToPct: screen left % on a floor row back to lane cm.
export function pctToCm(pct: number, top = BALL_START_TOP_PCT): number {
  return ((pct - VANISHING_LEFT_PCT) / laneWidthPct(top) + 0.5) * LANE_WIDTH_CM;
}

/** 공이 지나가면서 실제로 닿는 핀들 (애니메이션용). 채점은 서버가 한다. */
export function knockedPins(pins: number[], ballX: number, ballDiameter: number, pinShift = 0): number[] {
  const reach = ballDiameter / 2 + PIN_RADIUS_CM;
  return pins.filter((pin) => Math.abs(ballX - PIN_POSITIONS[pin] - pinShift) < reach);
}
