import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BowlingPlay } from './BowlingPlay';
import { submitBowl } from '../api';

vi.mock('../api', () => ({ submitBowl: vi.fn() }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

it('uses integer aiming and completes exactly three throws, even after a strike', async () => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockImplementation(async (_, position, turn) => ({ position, turn, fallen: [1,2,3,4,5,6,7,8,9,10], points: 10, pins_total: turn * 10, stage: turn === 3 ? 'finished' : 'playing', score: 40 }));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ question: '', pins: [], target: 1, target_position: 53, direction: 'right', ball_diameter: 20, play_pins: [{ id: 1, x: 53, y: 70 }] }} />);
  expect(screen.getByRole('slider')).toHaveAttribute('step', '1');
  for (let turn = 1; turn <= 3; turn++) {
    fireEvent.change(screen.getByRole('slider'), { target: { value: '54' } });
    await act(async () => { fireEvent.click(screen.getByText('공 굴리기!')); });
    expect(screen.getByRole('slider')).toBeDisabled();
    await act(async () => { vi.advanceTimersByTime(1400); });
    expect(screen.getByRole('status')).toHaveTextContent('스트라이크!');
    expect(submitBowl).toHaveBeenLastCalledWith('game', 54, turn);
    fireEvent.click(screen.getByText(turn === 3 ? '볼링 결과 보기' : '다음 투구 →'));
  }
  expect(submitBowl).toHaveBeenCalledTimes(3);
  expect(screen.getByTestId('score')).toHaveTextContent('40점');
});
