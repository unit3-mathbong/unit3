import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StartScreen } from "./StartScreen";

describe("StartScreen", () => {
  it("explains the centre start, arrows and spares before the game", () => {
    render(<StartScreen onStart={vi.fn()} loading={false} />);
    expect(screen.getByText("② 가운데에서 화살표 보고 굴리기")).toBeInTheDocument();
    expect(screen.getByText("③ 몸풀기 1번 + 스페어 2번")).toBeInTheDocument();
    expect(screen.queryByText(/공 중심을 1cm씩 움직이세요/)).not.toBeInTheDocument();
  });
  it("calls onStart when the button is clicked", async () => {
    const user = userEvent.setup();
    const handleStart = vi.fn();
    render(<StartScreen onStart={handleStart} loading={false} />);

    await user.click(screen.getByRole("button", { name: "이해했어요 · 볼링 시작" }));

    expect(handleStart).toHaveBeenCalled();
  });

  it("shows a loading label and disables the button while loading", () => {
    render(<StartScreen onStart={vi.fn()} loading={true} />);

    expect(
      screen.getByRole("button", { name: "시작하는 중..." })
    ).toBeDisabled();
  });
});
