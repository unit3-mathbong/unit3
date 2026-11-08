import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import * as api from "./api";

vi.mock("./api");

const splitProblem = {
  question: "5·10번 핀이 남았습니다. … 공 중심이 어디를 지나야 할까요?",
  pins: [5, 10],
  target: 5,
  target_position: 53,
  direction: "right" as const,
  ball_diameter: 25,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.mocked(api.startGame).mockResolvedValue({
    id: "g1",
    number: 37,
    stage: "ball_size",
    problem: { question: "이 공의 둘레는 68.6cm입니다. 반지름은 몇 cm일까요?" },
  });
});

async function startGame(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await user.click(screen.getByRole("button", { name: "이해했어요 · 볼링 시작" }));
}

describe("App", () => {
  it("shows the question text sent by the server", async () => {
    const user = userEvent.setup();
    await startGame(user);

    expect(await screen.findByText(/68.6cm/)).toBeInTheDocument();
  });

  it("keeps the player in stage one after a wrong answer", async () => {
    const user = userEvent.setup();
    vi.mocked(api.submitBallSize).mockResolvedValue({
      correct: false,
      explanation: "",
      attempts_used: 1,
      points: 0,
      stage: "ball_size",
    });
    await startGame(user);

    await user.type(await screen.findByLabelText("답 입력"), "5");
    await user.click(screen.getByRole("button", { name: "확인" }));

    expect(await screen.findByText("오답입니다. 다시 시도해보세요.")).toBeInTheDocument();
    expect(screen.getByText("시도 1/3")).toBeInTheDocument();
  });

  it("retains the legacy split stage when the server omits play_pins", async () => {
    const user = userEvent.setup();
    vi.mocked(api.submitBallSize).mockResolvedValue({
      correct: true,
      explanation: "68.6 ÷ (2×3.14) = 10.9cm.",
      attempts_used: 1,
      points: 10,
      stage: "split",
      problem: splitProblem,
    });
    await startGame(user);

    await user.type(await screen.findByLabelText("답 입력"), "10.9");
    await user.click(screen.getByRole("button", { name: "확인" }));
    await user.click(await screen.findByRole("button", { name: "다음 단계로" }));

    expect(await screen.findByText(/공 중심이 어디를 지나야 할까요/)).toBeInTheDocument();
  });

  it("enters bowling with server rack and score metadata and submits a start coordinate", async () => {
    const user = userEvent.setup();
    vi.mocked(api.submitBallSize).mockResolvedValue({
      correct: true, explanation: "68.6 ÷ (2×3.14) = 10.9cm.",
      attempts_used: 1, points: 10, stage: "split",
      problem: { ...splitProblem, ball_points: 10, start_x: 51,
        play_ball_diameter: 13.2, play_pins: [{ id: 5, x: 53, y: 106 }, { id: 10, x: 83, y: 124 }],
        racks: [[5, 10], [5], [10]] },
    });
    vi.mocked(api.submitBowl).mockResolvedValue({
      aim: 62, turn: 1, fallen: [5], points: 5, score: 15, pins_total: 1, stage: "playing",
    });
    await startGame(user);
    await user.type(await screen.findByLabelText("답 입력"), "10.9");
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(api.submitBallSize).toHaveBeenCalledWith("g1", 10.9);
    await user.click(await screen.findByRole("button", { name: "다음 단계로" }));
    expect(screen.getByLabelText("현재 점수 10 / 40점")).toBeInTheDocument();
    expect(screen.getByRole("slider")).toHaveValue("51");
    expect(screen.getAllByAltText(/번 우유곽 핀, 중심/)).toHaveLength(2);
    vi.useFakeTimers();
    try {
      fireEvent.change(screen.getByRole("slider"), { target: { value: "62" } });
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "공 굴리기!" })); });
      expect(api.submitBowl).toHaveBeenCalledWith("g1", 62, 1);
      expect(api.submitSplit).not.toHaveBeenCalled();
      await act(async () => { vi.advanceTimersByTime(1400); });
      expect(screen.getByRole("status")).toHaveTextContent("1 / 2핀 · +5점");
      expect(screen.getByLabelText("현재 점수 15 / 40점")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the error screen when the API fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api.startGame).mockRejectedValue(new api.ApiError("네트워크 오류가 발생했습니다."));
    await startGame(user);

    expect(await screen.findByText("네트워크 오류가 발생했습니다.")).toBeInTheDocument();
  });
});
