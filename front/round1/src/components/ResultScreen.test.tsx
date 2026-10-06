import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultScreen } from "./ResultScreen";
import type { SplitStageResponse } from "../types";

const result: SplitStageResponse = {
  correct: true,
  explanation: "5번 핀의 왼쪽 면을 때려야 반대편으로 튕긴다.",
  attempts_used: 2,
  points: 2,
  outcome: "spare",
  stage: "finished",
  answer: 34.5,
  ball_points: 3,
  split_points: 2,
  score: 5,
  duration_ms: 102_000,
  rank: 3,
  top: [
    { number: 12, score: 6, duration_ms: 58_000 },
    { number: 37, score: 5, duration_ms: 102_000 },
  ],
};

describe("ResultScreen", () => {
  it("shows the visitor number, score out of six, stage points, time and rank", () => {
    render(<ResultScreen result={result} number={37} onRestart={vi.fn()} />);

    expect(screen.getByText("방문객 #37")).toBeInTheDocument();
    expect(screen.getByTestId("score")).toHaveTextContent("5점 / 6");
    expect(screen.getByText("1단계 3점 · 2단계 2점")).toBeInTheDocument();
    expect(screen.getByText("1분 42초")).toBeInTheDocument();
    expect(screen.getByText("현재 3등")).toBeInTheDocument();
  });

  it("lists the top players", () => {
    render(<ResultScreen result={result} number={37} onRestart={vi.fn()} />);

    expect(screen.getByText("1 방문객 #12")).toBeInTheDocument();
    expect(screen.getByText("2 방문객 #37")).toBeInTheDocument();
  });

  it("restarts the game", async () => {
    const user = userEvent.setup();
    const onRestart = vi.fn();
    render(<ResultScreen result={result} number={37} onRestart={onRestart} />);

    await user.click(screen.getByRole("button", { name: "다시 하기" }));

    expect(onRestart).toHaveBeenCalled();
  });
});
