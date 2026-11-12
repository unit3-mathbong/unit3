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

// 서버 play.py의 BALL_COLLISION_SCALE과 같은 값. 바꾸면 양쪽 다 바꿀 것.
const BALL_COLLISION_SCALE = .97;

/** 직진하는 공이 가장 먼저 맞히는 핀 하나와 그 핀이 튕겨 나가는 단위 방향. 미리보기용, 채점은 서버가 한다. */
export function firstHit(pins: { id: number; x: number; y: number }[], aim: number, diameter: number) {
  // 거터 공은 서버에서도 핀과 충돌하지 않는다.
  if (aim - diameter / 2 < 0 || aim + diameter / 2 > LANE_WIDTH_CM) return null;
  const reach = diameter * BALL_COLLISION_SCALE / 2 + PIN_RADIUS_CM;
  let hit: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  let hitAt = Infinity;
  for (const pin of pins) {
    const dx = pin.x - aim;
    if (Math.abs(dx) >= reach) continue;
    // 정지한 핀은 접촉 법선(공 중심 → 핀 중심) 방향으로 출발한다.
    const dy = Math.sqrt(reach * reach - dx * dx);
    // 동시 접촉이면 먼저 나온(번호가 작은) 핀 하나만 남긴다.
    if (pin.y - dy < hitAt) { hitAt = pin.y - dy; hit = { ...pin, dx: dx / reach, dy: dy / reach }; }
  }
  return hit;
}

/** 공이 지나가면서 실제로 닿는 핀들 (애니메이션용). 채점은 서버가 한다. */
export function knockedPins(pins: number[], ballX: number, ballDiameter: number, pinShift = 0): number[] {
  const reach = ballDiameter / 2 + PIN_RADIUS_CM;
  return pins.filter((pin) => Math.abs(ballX - PIN_POSITIONS[pin] - pinShift) < reach);
}
