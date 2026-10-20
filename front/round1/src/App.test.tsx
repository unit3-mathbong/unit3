import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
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

  it("moves to the split stage with the server's question", async () => {
    const user = userEvent.setup();
    vi.mocked(api.submitBallSize).mockResolvedValue({
      correct: true,
      explanation: "68.6 ÷ (2×3.14) = 10.9cm.",
      attempts_used: 1,
      points: 3,
      stage: "split",
      problem: splitProblem,
    });
    await startGame(user);

    await user.type(await screen.findByLabelText("답 입력"), "10.9");
    await user.click(screen.getByRole("button", { name: "확인" }));
    await user.click(await screen.findByRole("button", { name: "다음 단계로" }));

    expect(await screen.findByText(/공 중심이 어디를 지나야 할까요/)).toBeInTheDocument();
  });

  it("shows the error screen when the API fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api.startGame).mockRejectedValue(new api.ApiError("네트워크 오류가 발생했습니다."));
    await startGame(user);

    expect(await screen.findByText("네트워크 오류가 발생했습니다.")).toBeInTheDocument();
  });
});
