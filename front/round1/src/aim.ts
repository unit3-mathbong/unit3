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
