import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BowlingPlay } from './BowlingPlay';
import { BallSizeScreen } from './BallSizeScreen';

it('keeps the chosen X coordinate when switching viewpoints', () => {
  render(<BowlingPlay gameId="test" number={1} onRestart={vi.fn()} problem={{
    question: '', pins: [7], target: 7, target_position: 23, direction: 'left', ball_diameter: 20,
    play_pins: [{id: 7, x: 23, y: 124}], racks: [[7]],
  }} />);
  fireEvent.change(screen.getByRole('slider'), {target: {value: '23'}});
  fireEvent.click(screen.getByRole('button', {name: '위에서 평면으로 보기'}));
  expect(screen.getByRole('img', {name: /위에서 본 볼링/})).toBeInTheDocument();
  expect(screen.getByText(/공 출발 \(23, 0\)/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: '사선 시점으로 보기'}));
  expect(screen.getByRole('slider')).toHaveValue('23');
});

it('keeps the circumference formula folded behind a hint button', () => {
  render(<BallSizeScreen problem={{question: '둘레는 60cm'}} attemptsUsed={0} feedback="" submitting={false} onSubmit={vi.fn()} />);
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  expect(screen.queryByText('원 둘레 = 2 × 원주율 × 반지름')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: /힌트 보기/}));
  expect(screen.getByText('원 둘레 = 2 × 원주율 × 반지름')).toBeInTheDocument();
  expect(screen.queryByText(/고양이의 힌트/)).not.toBeInTheDocument();
  expect(screen.queryByText(/÷ 6/)).not.toBeInTheDocument();
});
