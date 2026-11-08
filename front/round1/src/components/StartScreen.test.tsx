import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StartScreen } from "./StartScreen";

describe("StartScreen", () => {
  it("explains start position, three throws and the 40 point total", () => {
    render(<StartScreen onStart={vi.fn()} loading={false} />);
    expect(screen.getByText("① 공의 반지름 구하기")).toBeInTheDocument();
    expect(screen.getByText("② 공의 출발 위치 정하기")).toBeInTheDocument();
    expect(screen.getByText("③ 10핀 도전 후 특별 배치 2번")).toBeInTheDocument();
    expect(screen.getByText("공 크기를 맞추면 10점 + 3번 투구 각 최대 10점 = 총 40점이에요.")).toBeInTheDocument();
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
