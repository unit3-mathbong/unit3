import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BallSizeScreen } from "./BallSizeScreen";

const problem = { question: "이 공의 둘레는 68.6cm입니다. 반지름은 몇 cm일까요?" };

describe("BallSizeScreen", () => {
  it("shows the server question and submits a parsed answer", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    render(
      <BallSizeScreen
        problem={problem}
        attemptsUsed={0}
        feedback=""
        submitting={false}
        onSubmit={handleSubmit}
      />
    );

    expect(screen.getByText(problem.question)).toBeInTheDocument();
    await user.type(screen.getByLabelText("답 입력"), "10.9");
    await user.click(screen.getByRole("button", { name: "확인" }));

    expect(handleSubmit).toHaveBeenCalledWith(10.9);
  });

  it("shakes the ball and shows the attempt count after a wrong answer", () => {
    render(
      <BallSizeScreen
        problem={problem}
        attemptsUsed={2}
        feedback="오답입니다. 다시 시도해보세요."
        submitting={false}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByAltText("볼링공")).toHaveAttribute("data-shake", "true");
    expect(screen.getByText("시도 2/3")).toBeInTheDocument();
    expect(screen.getByText("오답입니다. 다시 시도해보세요.")).toBeInTheDocument();
  });

  it("does not shake the ball before any wrong answer", () => {
    render(
      <BallSizeScreen
        problem={problem}
        attemptsUsed={0}
        feedback=""
        submitting={false}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByAltText("볼링공")).toHaveAttribute("data-shake", "false");
  });
});
