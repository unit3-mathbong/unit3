import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PerspectiveLane } from './PerspectiveLane';
import { BALL_START_TOP_PCT, cmToPct, pctToCm } from '../lane';
import type { BowlResult } from '../types';

const lane = { diameter: 20, startX: 53, arrowY: 24.8 };

it.each([0, 1, 10, 25, 45, 53, 75, 90, 100, 104, 105])('projects the %i cm start to a finite straight lane path', aim => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={aim} result={null} elapsed={0} />);
  const path = container.querySelector('.aim-projection path')!.getAttribute('d')!;
  expect(path).not.toMatch(/NaN|Infinity/);
  const [x, y, endX, endY] = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  expect([x, y, endX, endY].every(Number.isFinite)).toBe(true);
  expect(endX).toBeGreaterThanOrEqual(cmToPct(0, endY) - 1e-10);
  expect(endX).toBeLessThanOrEqual(cmToPct(105, endY) + 1e-10);
  expect(endY).toBeLessThanOrEqual(y);
  expect(x).toBeCloseTo(projectLane(aim, 0).x);
  expect(y).toBe(92);
  expect(endX).toBeCloseTo(projectLane(aim, 140).x);
  expect(endY).toBe(66);
  expect(container.querySelector('.aim-projection circle')).not.toBeInTheDocument();
});

it.each([25, 53, 80])('extends start X %i straight to the end of the lane', aim => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={aim} result={null} elapsed={0} />);
  const start = projectLane(aim, 0), mark = projectLane(aim, 70), end = projectLane(aim, 140);
  const coordinates = container.querySelector('.aim-projection path')!.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  [start.x, start.y, end.x, end.y].forEach((value, i) => expect(coordinates[i]).toBeCloseTo(value));
  expect((mark.x - start.x) * (end.y - start.y) - (mark.y - start.y) * (end.x - start.x)).toBeCloseTo(0);
  expect(end.y).toBeLessThan(mark.y);
  expect(end.y).toBe(66);
});


it.each([11.25, 13.125, 15, 16.875, 18.75, 20.625, 22.5])('keeps the straight guide beneath a %icm ball', diameter => {
  const { container, rerender } = render(<PerspectiveLane {...lane} diameter={diameter} pins={[]} aim={90} result={null} elapsed={0} />);
  for (const aim of [80, 90, 100]) {
    rerender(<PerspectiveLane {...lane} diameter={diameter} pins={[]} aim={aim} result={null} elapsed={0} />);
    const ball = container.querySelector<HTMLElement>('.is-ball')!;
    const guide = container.querySelector<SVGSVGElement>('.aim-projection')!;
    const coordinates = guide.querySelector('path')!.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    expect(guide.querySelectorAll('path')).toHaveLength(1);
    expect(guide.querySelector('.aim-head')).not.toBeInTheDocument();
    expect(Number(guide.style.zIndex)).toBeLessThan(Number(ball.style.zIndex));
    const [, , x, y] = coordinates;
    expect(x).toBeCloseTo(projectLane(aim, 140).x);
    expect(y).toBeCloseTo(projectLane(aim, 140).y);
    expect(parseFloat(ball.style.width)).toBeCloseTo(diameter * 76 / 105);
    for (const viewport of [320, 390, 1200]) {
      const width = Math.min(viewport - 40, 640), height = width * 896 / 1200;
      const ballWidth = parseFloat(ball.style.width) / 100 * width;
      const ballLeft = parseFloat(ball.style.left) / 100 * width - ballWidth / 2;
      const ballTop = .92 * height - ballWidth;
      const overlaps = x / 100 * width >= ballLeft && x / 100 * width <= ballLeft + ballWidth
        && y / 100 * height >= ballTop && y / 100 * height <= ballTop + ballWidth;
      // The ball intentionally occludes the guide; never displace the physical target.
      if (overlaps) expect(Number(guide.style.zIndex)).toBeLessThan(Number(ball.style.zIndex));
      expect(y / 100 * height + 2.5 / 100 * height).toBeLessThan(height - 20);
      // Keep the end of the guide inside the viewport.
      expect((x - 1.3 - .25) / 100 * width).toBeGreaterThan(0);
      expect((x + 1.3 + .25) / 100 * width).toBeLessThan(width);
    }
  }
});

function projectLane(x: number, y: number) {
  const width = 76 / (1 + y / 70);
  return { x: 49 + (x / 105 - .5) * width, y: 53 + 39 / (1 + y / 70), scale: width / 105 };
}

it.each([280, 320, 390, 430, 640, 1200])('keeps the full rack readable and inside a %ipx lane', width => {
  const pins = Array.from({ length: 4 }, (_, row) => Array.from({ length: row + 1 }, (_, column) => ({
    id: row * (row + 1) / 2 + column + 1, x: 53 + (column - row / 2) * 20, y: 70 + row * 18,
  }))).flat();
  const { container } = render(<PerspectiveLane {...lane} pins={pins} aim={90} result={null} elapsed={0} />);
  const bodies = [...container.querySelectorAll<HTMLElement>('.is-pin')];
  expect(bodies).toHaveLength(10);
  for (const body of bodies) {
    const spriteWidth = parseFloat(body.style.width) / 100 * width;
    const x = parseFloat(body.style.left) / 100 * width;
    const ground = parseFloat(body.style.top) / 100 * width * 896 / 1200;
    // After removing the source's side padding, visible height is twice its width.
    expect(spriteWidth).toBeGreaterThan(5.9);
    expect(spriteWidth * 2).toBeGreaterThan(11.8);
    expect(x - spriteWidth / 2).toBeGreaterThan(0);
    expect(x + spriteWidth / 2).toBeLessThan(width);
    expect(ground - spriteWidth * 2).toBeGreaterThan(0);
    const top = parseFloat(body.style.top);
    expect(x - spriteWidth / 2).toBeGreaterThan(cmToPct(0, top) / 100 * width);
    expect(x + spriteWidth / 2).toBeLessThan(cmToPct(105, top) / 100 * width);
  }
  for (const y of [70, 88, 106, 124]) {
    const row = pins.filter(pin => pin.y === y);
    for (let i = 1; i < row.length; i++) {
      const left = projectLane(row[i - 1].x, y), right = projectLane(row[i].x, y);
      expect((right.x - left.x - 12 * left.scale) / 100 * width).toBeGreaterThan(5);
    }
  }
});

it.each([7, 8, 9, 10])('keeps spare %i at the same readable size and centre as the full rack', id => {
  const pin = { id, x: 23 + (id - 7) * 20, y: 124 };
  const { container } = render(<PerspectiveLane {...lane} pins={[pin]} aim={90} result={null} elapsed={0} />);
  const body = container.querySelector<HTMLElement>('.is-pin')!;
  const point = projectLane(pin.x, pin.y);
  expect(parseFloat(body.style.left)).toBeCloseTo(point.x);
  expect(parseFloat(body.style.top)).toBeCloseTo(point.y);
  expect(parseFloat(body.style.width)).toBeCloseTo(12 * point.scale);
  expect(container.querySelector('.is-pin span')).not.toBeInTheDocument();
});

it('omits decorative arrows and pin badges while retaining accessible pin names and aiming', () => {
  const { container } = render(<PerspectiveLane {...lane} pins={[{ id: 7, x: 23, y: 124 }]} aim={76} result={null} elapsed={0} />);
  expect(screen.getByAltText('7번 우유곽 핀, 중심 (23, 124)cm')).toBeInTheDocument();
  expect(container.querySelector('.is-pin span')).not.toBeInTheDocument();
  expect(screen.queryByText('7')).not.toBeInTheDocument();
  expect(container.querySelector('.lane-arrow')).not.toBeInTheDocument();
  expect(screen.getByLabelText('바닥 X Y 좌표축과 10cm 격자')).toBeInTheDocument();
  expect(container.querySelector('.aim-projection path')).toBeInTheDocument();
  expect(container.querySelector('.aim-projection circle')).not.toBeInTheDocument();
});

it('grounds every pin in the illustrated floor perspective and pivots at its base', () => {
  const pins = [23, 43, 63, 83].map((x, i) => ({ id: i + 7, x, y: 124 }));
  render(<PerspectiveLane {...lane} pins={pins} aim={90} result={null} elapsed={0} />);
  for (const pin of pins) {
    const image = screen.getByAltText(`${pin.id}번 우유곽 핀, 중심 (${pin.x}, 124)cm`);
    const body = image.parentElement!;
    const top = parseFloat(body.style.top);
    expect(top).toBeCloseTo(67.072165);
    expect(parseFloat(body.style.left)).toBeCloseTo(cmToPct(pin.x, top));
    expect(image).toHaveStyle({ transformOrigin: '50% 100%' });
    expect(parseFloat(body.style.width)).toBeCloseTo(12 * 76 / (1 + 124 / 70) / 105);
  }
});

it('projects the preview from the selected X rather than legacy metadata and removes it during replay', () => {
  const props = { diameter: 20, startX: 51, arrowY: 31, pins: [], aim: 90, elapsed: 0 };
  const { container, rerender } = render(<PerspectiveLane {...props} result={null} />);
  expect(container.querySelector('.aim-projection path')).toHaveAttribute('d', `M${cmToPct(90, 92)} 92L${cmToPct(90, 66)} 66`);
  rerender(<PerspectiveLane {...props} result={{ aim: 90, turn: 1, fallen: [], points: 0, pins_total: 0, stage: 'playing' }} />);
  expect(container.querySelector('.aim-projection')).not.toBeInTheDocument();
});

it('uses the same floor projection for the moving ball and pin during replay', () => {
  const pins = [{ id: 7, x: 23, y: 124 }];
  const bodies = [0, 7].map(id => ({ id, x: 23, y: 124, tilt: 0, angle: 0 }));
  const result: BowlResult = { aim: 76, turn: 2, points: 0, pins_total: 0, stage: 'playing', fallen: [],
    frames: [{ t: 0, bodies }, { t: 1, bodies: bodies.map(body => ({ ...body, x: 25, y: 130 })) }] };
  const { container } = render(<PerspectiveLane {...lane} pins={pins} aim={76} result={result} elapsed={.5} />);
  const ball = container.querySelector<HTMLElement>('.is-ball')!;
  const pin = container.querySelector<HTMLElement>('.is-pin')!;
  expect(ball.style.left).toBe(pin.style.left);
  expect(ball.style.top).toBe(pin.style.top);
  expect(parseFloat(pin.style.top)).toBeCloseTo(projectLane(24, 127).y);
  expect(parseFloat(pin.style.left)).toBeCloseTo(cmToPct(24, parseFloat(pin.style.top)));
});

it('keeps distant pins smaller and replays impact only at its recorded time', () => {
  const pins = [{ id: 1, x: 53, y: 70 }, { id: 2, x: 43, y: 124 }];
  const result: BowlResult = { aim: 90, fallen: [1], points: 0, turn: 1, stage: 'playing', pins_total: 1,
    frames: [
      { t: 0, bodies: pins.map(pin => ({ ...pin, tilt: 0, angle: 0 })) },
      { t: 1, bodies: pins.map(pin => ({ ...pin, tilt: pin.id === 1 ? 1 : 0, angle: 0 })) },
    ] };
  const { rerender } = render(<PerspectiveLane {...lane} pins={pins} aim={90} result={result} elapsed={0} />);
  const near = screen.getByAltText('1번 우유곽 핀, 중심 (53, 70)cm');
  const far = screen.getByAltText('2번 우유곽 핀, 중심 (43, 124)cm');
  expect(parseFloat(near.parentElement!.style.width)).toBeGreaterThan(parseFloat(far.parentElement!.style.width));
  expect(near.style.transform).toContain('rotate(0deg)');
  rerender(<PerspectiveLane {...lane} pins={pins} aim={90} result={result} elapsed={1} />);
  expect(near.style.transform).toContain('rotate(85deg)');
  expect(far.style.transform).toContain('rotate(0deg)');
});

it('starts the ball at the selected X and extends its guide through the lane', () => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={90} result={null} elapsed={0} />);

  expect(screen.queryByTestId('lane-arrow')).not.toBeInTheDocument();
  expect(screen.getByAltText('볼링공').parentElement).toHaveStyle({ left: `${cmToPct(90, 92)}%`, top: '92%' });
  expect(container.querySelector('.aim-projection path')).toHaveAttribute(
    'd', `M${cmToPct(90, 92)} 92L${cmToPct(90, 66)} 66`
  );
});

it.each([0, 37, 53, 105])('maps a drag at the ball row back to %i cm', x => {
  expect(pctToCm(cmToPct(x, BALL_START_TOP_PCT))).toBeCloseTo(x);
});

it('hints where the first struck pin flies, in the top view only and behind the pins', () => {
  const pins = [{ id: 1, x: 53, y: 70 }, { id: 2, x: 43, y: 88 }, { id: 3, x: 63, y: 88 }];
  const top = render(<PerspectiveLane {...lane} view="top" pins={pins} aim={50} result={null} elapsed={0} />);
  const hints = top.container.querySelectorAll('.pin-hint');
  expect(hints).toHaveLength(1);
  expect(Number(hints[0].getAttribute('x1'))).toBe(53);
  expect(Number(hints[0].getAttribute('x2'))).toBeGreaterThan(53);
  // SVG는 문서 순서대로 그린다: 선이 핀보다 앞에 있어야 핀 그림 뒤에 깔린다.
  const pin = top.container.querySelector('g[transform^="translate(53 "]')!;
  expect(hints[0].compareDocumentPosition(pin) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  top.unmount();

  const thrown = { aim: 50, fallen: [], points: 0, turn: 1, stage: 'playing', pins_total: 3 } as BowlResult;
  const after = render(<PerspectiveLane {...lane} view="top" pins={pins} aim={50} result={thrown} elapsed={0} />);
  expect(after.container.querySelector('.pin-hint')).not.toBeInTheDocument();
  after.unmount();

  const perspective = render(<PerspectiveLane {...lane} pins={pins} aim={50} result={null} elapsed={0} />);
  expect(perspective.container.querySelector('.pin-hint')).not.toBeInTheDocument();
});
