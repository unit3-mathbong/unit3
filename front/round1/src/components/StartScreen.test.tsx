import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StartScreen } from "./StartScreen";

describe("StartScreen", () => {
  it("explains the centre start, arrows and spares before the game", () => {
    render(<StartScreen onStart={vi.fn()} loading={false} />);
    expect(screen.getByText("② 가운데에서 화살표 보고 굴리기")).toBeInTheDocument();
    expect(screen.getByText("③ 풀 랙 또는 스플릿으로 3번 투구")).toBeInTheDocument();
    expect(screen.getByText(/핀 2~4개의 스플릿 배치가 한 게임 안에서 중복 없이/)).toBeInTheDocument();
    expect(screen.getByText(/10 × 쓰러뜨린 핀 수 ÷ 배치된 핀 수로 계산하고 소수점은 버려요/)).toBeInTheDocument();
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
