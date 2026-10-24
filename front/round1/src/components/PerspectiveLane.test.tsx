import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveLane } from './PerspectiveLane';
import { cmToPct } from '../lane';
import type { BowlResult } from '../types';

const lane = { diameter: 20, startX: 53, arrowY: 24.8 };

describe('drag aiming', () => {
  const rect = { left: 25, top: 40, width: 600, height: 448 } as DOMRect;
  const at = (x: number, y: number, pointerId = 1) => {
    const point = projectLane(x, y);
    return { clientX: rect.left + point.x / 100 * rect.width, clientY: rect.top + point.y / 100 * rect.height, pointerId, button: 0, buttons: 1 };
  };
  const props = { ...lane, pins: [], aim: 90, result: null, elapsed: 0 };
  beforeEach(() => { vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect); });
  afterEach(() => vi.restoreAllMocks());

  it('reports pressed and dragged floor angles and captures the pointer', () => {
    const onAim = vi.fn();
    const { container } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector<HTMLElement>('.perspective-lane')!;
    floor.setPointerCapture = vi.fn();
    expect(floor).toHaveClass('is-aimable');
    fireEvent.pointerDown(floor, at(53, 70));
    expect(floor.setPointerCapture).toHaveBeenCalledWith(1);
    expect(onAim).toHaveBeenLastCalledWith(90);
    fireEvent.pointerMove(floor, at(73, 70));
    expect(onAim).toHaveBeenLastCalledWith(106);
    fireEvent.pointerMove(floor, at(33, 70));
    expect(onAim).toHaveBeenLastCalledWith(74);
  });

  it.each(['pointerUp', 'pointerCancel', 'lostPointerCapture'] as const)('ignores movement before a press and after %s', end => {
    const onAim = vi.fn();
    const { container } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector('.perspective-lane')!;
    fireEvent.pointerMove(floor, at(73, 70));
    expect(onAim).not.toHaveBeenCalled();
    fireEvent.pointerDown(floor, at(53, 70));
    fireEvent[end](floor, at(53, 70));
    fireEvent.pointerMove(floor, at(33, 70));
    expect(onAim).toHaveBeenCalledTimes(1);
  });

  it('ignores right clicks and unrelated pointers without ending the active drag', () => {
    const onAim = vi.fn();
    const { container } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector('.perspective-lane')!;
    fireEvent.pointerDown(floor, { ...at(73, 70), button: 2, buttons: 2 });
    expect(onAim).not.toHaveBeenCalled();
    fireEvent.pointerDown(floor, at(53, 70));
    fireEvent.pointerDown(floor, at(33, 70, 2));
    fireEvent.pointerMove(floor, at(33, 70, 2));
    fireEvent.pointerUp(floor, at(33, 70, 2));
    fireEvent.pointerCancel(floor, at(33, 70, 2));
    fireEvent.lostPointerCapture(floor, at(33, 70, 2));
    expect(onAim).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(floor, at(73, 70));
    expect(onAim).toHaveBeenLastCalledWith(106);
  });

  it('releases capture when disabled and never resumes a stale drag', () => {
    const onAim = vi.fn();
    const { container, rerender } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector<HTMLElement>('.perspective-lane')!;
    floor.hasPointerCapture = vi.fn(() => true);
    floor.releasePointerCapture = vi.fn();
    fireEvent.pointerDown(floor, at(53, 70));
    rerender(<PerspectiveLane {...props} />);
    expect(floor.releasePointerCapture).toHaveBeenCalledWith(1);
    expect(floor).not.toHaveClass('is-aimable');
    fireEvent.pointerDown(floor, at(73, 70));
    fireEvent.pointerMove(floor, at(73, 70));
    rerender(<PerspectiveLane {...props} onAim={onAim} />);
    fireEvent.pointerMove(floor, at(73, 70));
    expect(onAim).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(floor, at(33, 70));
    expect(onAim).toHaveBeenLastCalledWith(74);
  });

  it('ignores zero-sized lanes and keeps outside-lane aiming finite', () => {
    const onAim = vi.fn();
    const { container } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector('.perspective-lane')!;
    vi.spyOn(floor, 'getBoundingClientRect').mockReturnValueOnce({ ...rect, width: 0 });
    fireEvent.pointerDown(floor, at(53, 70));
    expect(onAim).not.toHaveBeenCalled();
    for (const clientY of [-1000, 1000]) {
      fireEvent.pointerMove(floor, { ...at(1000, 70), clientY });
      const aim = onAim.mock.lastCall![0];
      expect(Number.isInteger(aim)).toBe(true);
      expect(aim).toBeGreaterThanOrEqual(0);
      expect(aim).toBeLessThanOrEqual(180);
    }
  });

  it.each(['touch', 'pen'])('accepts %s input and releases capture on unmount', pointerType => {
    const onAim = vi.fn();
    const { container, unmount } = render(<PerspectiveLane {...props} onAim={onAim} />);
    const floor = container.querySelector<HTMLElement>('.perspective-lane')!;
    floor.setPointerCapture = vi.fn();
    floor.hasPointerCapture = vi.fn(() => true);
    floor.releasePointerCapture = vi.fn();
    fireEvent.pointerDown(floor, { ...at(73, 70), pointerType });
    expect(onAim).toHaveBeenLastCalledWith(106);
    unmount();
    expect(floor.releasePointerCapture).toHaveBeenCalledWith(1);
  });
});

it.each([0, 0.000001, 1, 25, 45, 90, 135, 155, 179, 179.999999, 180])('clips the %i degree ray to finite lane coordinates', aim => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={aim} result={null} elapsed={0} />);
  const path = container.querySelector('path')!.getAttribute('d')!;
  expect(path).not.toMatch(/NaN|Infinity/);
  const [x, y, endX, endY] = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  expect([x, y, endX, endY].every(Number.isFinite)).toBe(true);
  expect(endX).toBeGreaterThanOrEqual(cmToPct(0, endY) - 1e-10);
  expect(endX).toBeLessThanOrEqual(cmToPct(105, endY) + 1e-10);
  expect(endY).toBeLessThanOrEqual(y);
  if (aim < 90) expect(endX).toBeLessThan(x);
  if (aim > 90) expect(endX).toBeGreaterThan(x);
  if (aim === 90) expect(endX).toBeCloseTo(projectLane(53, 49.6).x);
  if (aim <= 25 || aim >= 155) expect(container.querySelector('circle')).not.toBeInTheDocument();
  else expect(container.querySelector('circle')).toBeInTheDocument();
  if (aim === 0 || aim === 180) expect(endY).toBe(y);
});

it.each([80, 90, 100])('extends aim %i along the same projected direction, not to the pins', aim => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={aim} result={null} elapsed={0} />);
  const start = projectLane(53, 0), mark = projectLane(53 - 24.8 / Math.tan(aim * Math.PI / 180), 24.8), end = projectLane(53 - 49.6 / Math.tan(aim * Math.PI / 180), 49.6);
  const coordinates = container.querySelector('path')!.getAttribute('d')!.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  [start.x, start.y, end.x, end.y].forEach((value, i) => expect(coordinates[i]).toBeCloseTo(value));
  const circle = container.querySelector('circle')!;
  expect(Number(circle.getAttribute('cx'))).toBeCloseTo(mark.x);
  expect(Number(circle.getAttribute('cy'))).toBeCloseTo(mark.y);
  expect(circle).toHaveAttribute('r', '1.3');
  expect((mark.x - start.x) * (end.y - start.y) - (mark.y - start.y) * (end.x - start.x)).toBeCloseTo(0);
  expect(end.y).toBeLessThan(mark.y);
  expect(end.y).toBeGreaterThan(projectLane(53, 70).y);
});


it.each([11.25, 13.125, 15, 16.875, 18.75, 20.625, 22.5])('keeps the thin guide beneath a %icm ball at the physical arrow row', diameter => {
  const { container, rerender } = render(<PerspectiveLane {...lane} diameter={diameter} pins={[]} aim={90} result={null} elapsed={0} />);
  for (const aim of [80, 90, 100]) {
    rerender(<PerspectiveLane {...lane} diameter={diameter} pins={[]} aim={aim} result={null} elapsed={0} />);
    const ball = container.querySelector<HTMLElement>('.is-ball')!;
    const guide = container.querySelector<SVGSVGElement>('.aim-projection')!;
    const endpoint = guide.querySelector('circle')!;
    expect(guide.querySelectorAll('path')).toHaveLength(1);
    expect(guide.querySelector('.aim-head')).not.toBeInTheDocument();
    expect(Number(guide.style.zIndex)).toBeLessThan(Number(ball.style.zIndex));
    const x = Number(endpoint.getAttribute('cx')), y = Number(endpoint.getAttribute('cy'));
    expect(x).toBeCloseTo(projectLane(53 - 24.8 / Math.tan(aim * Math.PI / 180), 24.8).x);
    expect(y).toBeCloseTo(projectLane(53 - 24.8 / Math.tan(aim * Math.PI / 180), 24.8).y);
    for (const viewport of [320, 390, 1200]) {
      const width = Math.min(viewport - 40, 640), height = width * 896 / 1200;
      const ballWidth = parseFloat(ball.style.width) / 100 * width;
      const ballLeft = parseFloat(ball.style.left) / 100 * width - ballWidth / 2;
      const ballTop = .92 * height - ballWidth * .7;
      const overlaps = x / 100 * width >= ballLeft && x / 100 * width <= ballLeft + ballWidth
        && y / 100 * height >= ballTop && y / 100 * height <= ballTop + ballWidth;
      // The ball intentionally occludes the guide; never displace the physical target.
      if (overlaps) expect(Number(guide.style.zIndex)).toBeLessThan(Number(ball.style.zIndex));
      expect(y / 100 * height + 2.5 / 100 * height).toBeLessThan(height - 20);
      // Include the original circle radius and its .5-unit border.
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
      expect((right.x - left.x - 12 * .6823548 * left.scale) / 100 * width).toBeGreaterThan(7);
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
  expect(parseFloat(body.style.width)).toBeCloseTo(12 * .6823548 * point.scale);
  expect(container.querySelector('.is-pin span')).not.toBeInTheDocument();
});

it('omits decorative arrows and pin badges while retaining accessible pin names and aiming', () => {
  const { container } = render(<PerspectiveLane {...lane} pins={[{ id: 7, x: 23, y: 124 }]} aim={76} result={null} elapsed={0} />);
  expect(screen.getByAltText('7번 핀, 중심 (23, 124)cm')).toBeInTheDocument();
  expect(container.querySelector('.is-pin span')).not.toBeInTheDocument();
  expect(screen.queryByText('7')).not.toBeInTheDocument();
  expect(container.querySelector('.lane-arrow')).not.toBeInTheDocument();
  expect(screen.getByText('화살표 줄')).toBeInTheDocument();
  expect(container.querySelector('.aim-projection path')).toBeInTheDocument();
  expect(container.querySelector('.aim-projection circle')).toBeInTheDocument();
});

it('grounds every pin in the illustrated floor perspective and pivots at its base', () => {
  const pins = [23, 43, 63, 83].map((x, i) => ({ id: i + 7, x, y: 124 }));
  render(<PerspectiveLane {...lane} pins={pins} aim={90} result={null} elapsed={0} />);
  for (const pin of pins) {
    const image = screen.getByAltText(`${pin.id}번 핀, 중심 (${pin.x}, 124)cm`);
    const body = image.parentElement!;
    const top = parseFloat(body.style.top);
    expect(top).toBeCloseTo(67.072165);
    expect(parseFloat(body.style.left)).toBeCloseTo(cmToPct(pin.x, top));
    expect(image).toHaveStyle({ transformOrigin: '50% 100%' });
    expect(parseFloat(body.style.width)).toBeCloseTo(12 * .6823548 * 76 / (1 + 124 / 70) / 105);
  }
});

it('projects the preview from server coordinates and removes it during replay', () => {
  const props = { diameter: 20, startX: 51, arrowY: 31, pins: [], aim: 90, elapsed: 0 };
  const { container, rerender } = render(<PerspectiveLane {...props} result={null} />);
  const top = 53 + 39 / (1 + 62 / 70);
  expect(container.querySelector('.aim-projection path')).toHaveAttribute('d', `M${cmToPct(51, 92)} 92 L${projectLane(51, 62).x} ${top}`);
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
  const near = screen.getByAltText('1번 핀, 중심 (53, 70)cm');
  const far = screen.getByAltText('2번 핀, 중심 (43, 124)cm');
  expect(parseFloat(near.parentElement!.style.width)).toBeGreaterThan(parseFloat(far.parentElement!.style.width));
  expect(near.style.transform).toContain('rotate(0deg)');
  rerender(<PerspectiveLane {...lane} pins={pins} aim={90} result={result} elapsed={1} />);
  expect(near.style.transform).toContain('rotate(85deg)');
  expect(far.style.transform).toContain('rotate(0deg)');
});

it('starts the ball at the centre and extends the guide twice as far while retaining the physical arrow marker', () => {
  const { container } = render(<PerspectiveLane {...lane} pins={[]} aim={90} result={null} elapsed={0} />);
  const arrowTop = 53 + 39 / (1 + 49.6 / 70);

  expect(screen.queryByTestId('lane-arrow')).not.toBeInTheDocument();
  expect(screen.getByAltText('볼링공').parentElement).toHaveStyle({ left: `${cmToPct(53, 92)}%`, top: '92%' });
  expect(container.querySelector('.aim-projection path')).toHaveAttribute(
    'd', `M${cmToPct(53, 92)} 92 L${cmToPct(53, arrowTop)} ${arrowTop}`
  );
});
