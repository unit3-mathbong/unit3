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
  7: 14, 8: 14, 9: 14, 10: 14,
  4: 26, 5: 26, 6: 26,
};

export const LANE_WIDTH_CM = 105;
export const PIN_RADIUS_CM = 6;

// hallway.png(320px 폭)에서 레인 바닥의 좌우 가장자리가 x=40px, x=280px.
export const LANE_LEFT_PCT = 12.5;
export const LANE_RIGHT_PCT = 87.5;

export function cmToPct(cm: number): number {
  return LANE_LEFT_PCT + (cm / LANE_WIDTH_CM) * (LANE_RIGHT_PCT - LANE_LEFT_PCT);
}

/** 공이 지나가면서 실제로 닿는 핀들 (애니메이션용). 채점은 서버가 한다. */
export function knockedPins(pins: number[], ballX: number, ballDiameter: number): number[] {
  const reach = ballDiameter / 2 + PIN_RADIUS_CM;
  return pins.filter((pin) => Math.abs(ballX - PIN_POSITIONS[pin]) < reach);
}
