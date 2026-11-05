function random(seed, student, segment, channel) {
  let value = (seed + student * 1009 + segment * 9176 + channel * 7919) >>> 0;
  value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 2246822507) >>> 0;
  value = (value ^ (value >>> 13)) >>> 0;
  value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
  return value / 4294967296;
}

function waypoint(seed, student, segment) {
  return {x: .12 + .76 * random(seed, student, segment, 1),
    y: .12 + .76 * random(seed, student, segment, 2)};
}

export function studentsAt(seed, round, seconds) {
  return Array.from({length: round + 1}, (_, i) => {
    let remaining = Math.max(0, seconds), segment = 0;
    let from = waypoint(seed, i, 0);
    while (true) {
      const to = waypoint(seed, i, segment + 1);
      const speed = .12 + .30 * random(seed, i, segment, 3);
      const duration = Math.max(.6, Math.hypot(to.x - from.x, to.y - from.y) / speed);
      if (remaining <= duration) {
        const t = remaining / duration;
        return {x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t};
      }
      remaining -= duration;
      from = to;
      segment++;
    }
  });
}

export function collision(seed, round, launchedMs, distance, answer) {
  const ratio = Math.min(1.35, distance / answer);
  for (let step = 0; step <= 112; step++) {
    const t = step / 100, p = t / 1.12;
    const students = studentsAt(seed, round, launchedMs / 1000 + .288 + t);
    const student = students.findIndex(s => Math.hypot(ratio * p - s.x, ratio * p - s.y) <= .065);
    if (student !== -1) return {student, progress: (.288 + t) / 1.6};
  }
  return null;
}
