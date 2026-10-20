import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PerspectiveLane } from './PerspectiveLane';
import type { BowlResult } from '../types';

it('keeps distant pins smaller and replays impact only at its recorded time', () => {
  const pins = [{ id: 1, x: 53, y: 70 }, { id: 2, x: 43, y: 124 }];
  const result: BowlResult = { position: 53, fallen: [1], points: 0, turn: 1, stage: 'playing', pins_total: 1,
    frames: [
      { t: 0, bodies: pins.map(pin => ({ ...pin, tilt: 0, angle: 0 })) },
      { t: 1, bodies: pins.map(pin => ({ ...pin, tilt: pin.id === 1 ? 1 : 0, angle: 0 })) },
    ] };
  const { rerender } = render(<PerspectiveLane pins={pins} diameter={20} position={53} result={result} elapsed={0} />);
  const near = screen.getByAltText('1번 핀, 중심 (53, 70)cm');
  const far = screen.getByAltText('2번 핀, 중심 (43, 124)cm');
  expect(parseFloat(near.parentElement!.style.width)).toBeGreaterThan(parseFloat(far.parentElement!.style.width));
  expect(near.style.transform).toContain('rotate(0deg)');
  rerender(<PerspectiveLane pins={pins} diameter={20} position={53} result={result} elapsed={1} />);
  expect(near.style.transform).toContain('rotate(85deg)');
  expect(far.style.transform).toContain('rotate(0deg)');
});
