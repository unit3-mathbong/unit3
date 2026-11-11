import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BowlingPlay } from './BowlingPlay';
import { submitBowl } from '../api';
import type { BowlResult } from '../types';

vi.mock('../api', () => ({ submitBowl: vi.fn() }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

const problem = {
  question: '', pins: [], target: 1, target_position: 53, direction: 'right' as const, ball_diameter: 20,
  play_pins: [
    { id: 1, x: 53, y: 70 },
    { id: 2, x: 43, y: 88 }, { id: 3, x: 63, y: 88 },
    { id: 4, x: 33, y: 106 }, { id: 5, x: 53, y: 106 }, { id: 6, x: 73, y: 106 },
    { id: 7, x: 23, y: 124 }, { id: 8, x: 43, y: 124 }, { id: 9, x: 63, y: 124 }, { id: 10, x: 83, y: 124 },
  ],
  racks: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [7, 10], [4, 6]], start_x: 53, arrow_ratio: 5, arrow_y: 24.8,
};

const answer = (aim: number, turn: number, fallen: number[], points: number): BowlResult => ({
  aim, turn, fallen, points, pins_total: 0, stage: turn === 3 ? 'finished' : 'playing', score: 13,
});

it.each([
  { metadata: undefined, visual: undefined, expected: 13.2, visible: 13.2 },
  { metadata: 13.2, visual: 18.75, expected: 13.2, visible: 13.2 },
  { metadata: 13.5, visual: 19, expected: 13.5, visible: 13.5 },
  { metadata: 13.5, visual: undefined, expected: 13.5, visible: 13.5 },
])('uses physical $expected diameter for display despite legacy visual $visual', ({ metadata, visual, expected, visible }) => {
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ ...problem, play_ball_diameter: metadata, play_ball_visual_diameter: visual }} />);
  const ball = screen.getByAltText('볼링공').parentElement!;
  expect(parseFloat(ball.style.width)).toBeCloseTo(visible * 76 / 105);
  const diameterText = screen.getByText(/^공 지름 .*cm · 핀 지름 12cm$/).textContent!;
  expect(Number(diameterText.match(/^공 지름 ([\d.]+)cm/)![1])).toBeCloseTo(expected);
  expect(diameterText).toMatch(/^공 지름 \d+\.\d(?!\d)cm/); // 20 * .66 = 13.200000000000001 꼬리 금지
  expect(screen.getByText(/1단계 공\(지름 20cm\)/)).toBeTruthy();
  expect(problem.ball_diameter).toBe(20);
});

async function throwAt(aim: number) {
  fireEvent.change(screen.getByRole('slider'), { target: { value: String(aim) } });
  await act(async () => { fireEvent.click(screen.getByText('공 굴리기!')); });
  await act(async () => { vi.advanceTimersByTime(1400); });
}

it.each([0, 53, 105])('submits X %i cm unchanged', async aim => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockResolvedValue(answer(aim, 1, [], 0));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={problem} />);
  await throwAt(aim);
  expect(submitBowl).toHaveBeenCalledWith('game', aim, 1);
});

it('shows X aim and bounds the alternative one-centimeter buttons', () => {
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={problem} />);
  expect(screen.getByText('조준하는 법 · 핀 좌표').closest('details')).not.toHaveAttribute('open');
  fireEvent.click(screen.getByRole('button', { name: '오른쪽으로 1cm' }));
  expect(screen.getByRole('slider')).toHaveAccessibleName('공의 X좌표 54cm');
  fireEvent.change(screen.getByRole('slider'), { target: { value: '105' } });
  expect(screen.getByRole('button', { name: '오른쪽으로 1cm' })).toBeDisabled();
  fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
  expect(screen.getByRole('button', { name: '왼쪽으로 1cm' })).toBeDisabled();
});

it('locks an uncertain throw for retry and resets controls only after completion', async () => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ ...answer(10, 1, [], 0), score: 10 });
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ ...problem, ball_points: 10 }} />);
  await throwAt(10);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(screen.getByRole('slider')).toBeDisabled();
  expect(screen.getByRole('button', { name: '왼쪽으로 1cm' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '오른쪽으로 1cm' })).toBeDisabled();
  expect(screen.getByRole('slider')).toHaveValue('10');
  await act(async () => { fireEvent.click(screen.getByText('같은 투구 다시 확인')); });
  expect(submitBowl).toHaveBeenNthCalledWith(2, 'game', 10, 1);
  expect(screen.getByRole('slider')).toBeDisabled();
  await act(async () => { vi.advanceTimersByTime(1400); });
  expect(screen.getByLabelText('현재 점수 10 / 40점')).toBeInTheDocument();
  fireEvent.click(screen.getByText('다음 투구 →'));
  expect(screen.getByRole('slider')).toHaveValue('53');
  expect(screen.getByRole('slider')).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('uses server metadata in missions and reports split gutters separately', async () => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockImplementation(async (_, aim, turn) => ({ ...answer(aim, turn, [], 0), gutter: true }));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ ...problem, start_x: 51, arrow_ratio: 4, arrow_y: 31 }} />);
  await throwAt(0);
  fireEvent.click(screen.getByText('다음 투구 →'));
  expect(screen.getByRole('slider')).toHaveValue('51');
  expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '51cm');
  await throwAt(105);
  expect(screen.getByRole('status')).toHaveTextContent('거터! 공이 레인 밖으로 나갔어요 · +0점');
  expect(screen.getByRole('status')).not.toHaveTextContent('옆으로 지나갔어요');
});

it('selects integer start coordinates and completes exactly three throws', async () => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockImplementation(async (_, aim, turn) => answer(aim, turn, turn === 1 ? [1, 7, 10] : [], turn === 1 ? 3 : 0));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={problem} />);
  const slider = screen.getByRole('slider') as HTMLInputElement;
  expect(slider).toHaveAttribute('min', '0');
  expect(slider).toHaveAttribute('max', '105');
  expect(slider).toHaveAttribute('step', '1');
  expect(slider.value).toBe('53');

  for (let turn = 1; turn <= 3; turn++) {
    await throwAt(76);
    expect(submitBowl).toHaveBeenLastCalledWith('game', 76, turn);
    fireEvent.click(screen.getByText(turn === 3 ? '볼링 결과 보기' : '다음 투구 →'));
  }
  expect(submitBowl).toHaveBeenCalledTimes(3);
  expect(screen.getByTestId('score')).toHaveTextContent('13점');
});

it('shows full and split rack counts, IDs, and normalized partial split results', async () => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockImplementation(async (_, aim, turn) =>
    turn === 1 ? answer(aim, turn, problem.racks[0], 10) : turn === 2 ? answer(aim, turn, [10], 5) : answer(aim, turn, [], 0));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={problem} />);

  expect(screen.getByRole('heading', { name: '풀 랙 도전' })).toBeInTheDocument();
  expectRack(problem.racks[0]);
  await throwAt(90);
  expect(screen.getByRole('status')).toHaveTextContent('스트라이크! 10 / 10핀 · +10점');
  fireEvent.click(screen.getByText('다음 투구 →'));

  expect(screen.getByRole('heading', { name: '스플릿 도전' })).toBeInTheDocument();
  expectRack([7, 10]);
  expect(screen.queryByAltText('1번 우유곽 핀, 중심 (53, 70)cm')).not.toBeInTheDocument();
  expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('53');
  await throwAt(104);
  expect(screen.getByRole('status')).toHaveTextContent('1 / 2핀 · +5점');
  expect(screen.getByRole('status')).not.toHaveTextContent('성공');
  fireEvent.click(screen.getByText('다음 투구 →'));

  expectRack([4, 6]);
  await throwAt(83);
  expect(screen.getByRole('status')).toHaveTextContent('0 / 2핀 · +0점');
});

it('accepts a split first and a full rack later without a fixed sequence', async () => {
  vi.useFakeTimers();
  const racks = [[7, 10], problem.racks[0], [4, 6]];
  vi.mocked(submitBowl).mockImplementation(async (_, aim, turn) => answer(aim, turn, racks[turn - 1], 10));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ ...problem, racks }} />);
  expectRack([7, 10]);
  await throwAt(90);
  expect(screen.getByRole('status')).toHaveTextContent('스플릿 성공! 2 / 2핀 · +10점');
  for (let turn = 2; turn <= 3; turn++) {
    fireEvent.click(screen.getByText('다음 투구 →'));
    const full = turn === 2;
    expect(screen.getByRole('heading', { name: full ? '풀 랙 도전' : '스플릿 도전' })).toBeInTheDocument();
    expectRack(racks[turn - 1]);
    await throwAt(90);
    expect(screen.getByRole('status')).toHaveTextContent(full ? '스트라이크! 10 / 10핀 · +10점' : '스플릿 성공! 2 / 2핀 · +10점');
  }
});

it.each([
  { rack: [4, 7, 10], fallen: [4], points: 3 },
  { rack: [4, 7, 10], fallen: [4, 7], points: 6 },
  { rack: [4, 7, 10], fallen: [4, 7, 10], points: 10 },
  { rack: [4, 6, 7, 10], fallen: [4], points: 2 },
  { rack: [4, 6, 7, 10], fallen: [4, 6], points: 5 },
  { rack: [4, 6, 7, 10], fallen: [4, 6, 7], points: 7 },
  { rack: [4, 6, 7, 10], fallen: [4, 6, 7, 10], points: 10 },
])('displays larger split IDs and server score $points', async ({ rack, fallen, points }) => {
  vi.useFakeTimers();
  vi.mocked(submitBowl).mockResolvedValue(answer(90, 1, fallen, points));
  render(<BowlingPlay gameId="game" number={1} onRestart={vi.fn()} problem={{ ...problem, racks: [rack, ...problem.racks.slice(0, 2)] }} />);
  expectRack(rack);
  await throwAt(90);
  expect(screen.getByRole('status')).toHaveTextContent(`${fallen.length} / ${rack.length}핀 · +${points}점`);
});

function expectRack(ids: number[]) {
  expect(screen.getAllByAltText(/번 우유곽 핀, 중심/)).toHaveLength(ids.length);
  for (const id of ids) {
    const pin = problem.play_pins.find(pin => pin.id === id)!;
    expect(screen.getByText(`${id}번 (${pin.x}, ${pin.y})`)).toBeInTheDocument();
    expect(screen.getByAltText(`${id}번 우유곽 핀, 중심 (${pin.x}, ${pin.y})cm`)).toBeInTheDocument();
  }
}
