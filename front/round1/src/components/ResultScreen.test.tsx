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
  ball_points: 10,
  split_points: 20,
  score: 30,
  duration_ms: 102_000,
  rank: 3,
  top: [
    { number: 12, score: 6, duration_ms: 58_000 },
    { number: 37, score: 30, duration_ms: 102_000 },
  ],
};

describe("ResultScreen", () => {
  it("shows the visitor number, score out of six, stage points and time", () => {
    render(<ResultScreen result={result} number={37} gameId="private-bowling-id" onRestart={vi.fn()} />);

    expect(screen.getByText("방문객 #37")).toBeInTheDocument();
    expect(screen.getByTestId("score")).toHaveTextContent("30점 / 40");
    expect(screen.getByText("공 크기 10점 · 볼링 투구 20점")).toBeInTheDocument();
    expect(screen.getByText("1분 42초")).toBeInTheDocument();
    expect(screen.getByText("1라운드 볼링 완료!")).toBeInTheDocument();
  });

  it("requests the next round with the completed record when embedded", async () => {
    const user = userEvent.setup();
    const postMessage = vi.fn();
    vi.spyOn(window, "parent", "get").mockReturnValue({ postMessage } as unknown as Window);
    render(<ResultScreen result={result} number={37} gameId="private-bowling-id" onRestart={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "2라운드 야구로 →" }));
    expect(postMessage).toHaveBeenCalledWith(
      { type: "round-complete", round: 1, recordId: 37, proof: "private-bowling-id", advance: true },
      window.location.origin
    );
    vi.restoreAllMocks();
  });

  it("restarts the game", async () => {
    const user = userEvent.setup();
    const onRestart = vi.fn();
    render(<ResultScreen result={result} number={37} gameId="private-bowling-id" onRestart={onRestart} />);

    await user.click(screen.getByRole("button", { name: "다시 하기" }));

    expect(onRestart).toHaveBeenCalled();
  });
});
