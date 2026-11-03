// Keep the ball at (0, 2): a*p*p + q = 2.
export function fromVertex(p, q) {
  const a = (2 - q) / (p * p);
  return { a, b: -2 * a * p };
}

// Snap a dragged vertex to the 0.1 grid inside the p/q input ranges.
export function snapVertex(p, q) {
  const snap = (v, min, max) => String(Math.round(Math.min(max, Math.max(min, v)) * 10) / 10);
  return { p: snap(p, 1, 12), q: snap(q, 2.5, 9) };
}
