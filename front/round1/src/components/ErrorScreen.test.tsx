import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorScreen } from "./ErrorScreen";

describe("ErrorScreen", () => {
  it("shows the message and calls onRetry", async () => {
    const user = userEvent.setup();
    const handleRetry = vi.fn();
    render(
      <ErrorScreen
        message="네트워크 오류가 발생했습니다."
        onRetry={handleRetry}
      />
    );

    expect(
      screen.getByText("네트워크 오류가 발생했습니다.")
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "처음부터 다시" }));

    expect(handleRetry).toHaveBeenCalled();
  });
});
