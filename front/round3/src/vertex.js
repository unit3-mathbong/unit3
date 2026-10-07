// Keep the ball at (0, 2): a*p*p + q = 2.
export function fromVertex(p, q) {
  const a = (2 - q) / (p * p);
  return { a, b: -2 * a * p };
}
