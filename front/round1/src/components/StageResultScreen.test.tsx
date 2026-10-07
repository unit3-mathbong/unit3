import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StageResultScreen } from "./StageResultScreen";

describe("StageResultScreen", () => {
  it("shows a success heading, the explanation, and calls onContinue", async () => {
    const user = userEvent.setup();
    const handleContinue = vi.fn();
    render(
      <StageResultScreen
        correct={true}
        explanation="68.6 ÷ 3.14 = 21.8cm."
        buttonLabel="다음 단계로"
        onContinue={handleContinue}
      />
    );

    expect(screen.getByText("정답!")).toBeInTheDocument();
    expect(screen.getByText("68.6 ÷ 3.14 = 21.8cm.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "다음 단계로" }));

    expect(handleContinue).toHaveBeenCalled();
  });

  it("shows a different heading when incorrect", () => {
    render(
      <StageResultScreen
        correct={false}
        explanation="..."
        buttonLabel="다시 하기"
        onContinue={vi.fn()}
      />
    );

    expect(screen.getByText("아쉬워요")).toBeInTheDocument();
  });
});
