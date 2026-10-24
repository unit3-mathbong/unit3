export function aimDirection(aim: number) {
  const theta = aim * Math.PI / 180;
  return { dx: aim === 90 ? 0 : -Math.cos(theta), dy: aim === 0 || aim === 180 ? 0 : Math.sin(theta) };
}

export function aimAtRow(startX: number, aim: number, y: number) {
  const { dx, dy } = aimDirection(aim);
  if (dy <= 0) return null;
  const x = startX + y * dx / dy;
  return Number.isFinite(x) && x >= 0 && x <= 105 ? x : null;
}

// Inverse of aimDirection: the integer angle that points from the start column at (x, y).
export function aimFromPoint(startX: number, x: number, y: number): number {
  const degrees = Math.atan2(y, startX - x) * 180 / Math.PI;
  return Math.min(180, Math.max(0, Math.round(degrees)));
}
