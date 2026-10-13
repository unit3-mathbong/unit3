import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SplitScreen, RETURN_DELAY_MS } from "./SplitScreen";
import { cmToPct } from "../lane";
import { ROLL_MS } from "./LaneView";
import type { SplitStageResponse } from "../types";

const ARRIVAL_FALLBACK_MS = ROLL_MS + 200;

const problem = {
  question: "5·10번 핀이 남았습니다. 공 중심이 어디를 지나야 할까요?",
  pins: [5, 10],
  target: 5,
  target_position: 53,
  direction: "right" as const,
  ball_diameter: 25,
};

const throwResult = (outcome: SplitStageResponse["outcome"]): SplitStageResponse => ({
  correct: outcome === "spare",
  explanation: "",
  attempts_used: 1,
  points: 0,
  outcome,
  stage: "split",
});

describe("SplitScreen", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the server question and submits the parsed answer", async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={0}
        submitting={false}
        lastThrow={null}
        lastAnswer={null}
        onSubmit={handleSubmit}
        onThrowShown={vi.fn()}
      />
    );

    expect(screen.getByText(problem.question)).toBeInTheDocument();
    await user.type(screen.getByLabelText("답 입력"), "34.5");
    await user.click(screen.getByRole("button", { name: "확인" }));

    expect(handleSubmit).toHaveBeenCalledWith(34.5);
  });

  it("rolls the ball to the thrown position", () => {
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={throwResult("thick")}
        lastAnswer={43}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    expect(screen.getByAltText("볼링공")).toHaveStyle({ left: `${cmToPct(43)}%` });
  });

  it("knocks every pin down on a spare", () => {
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={throwResult("spare")}
        lastAnswer={34.5}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin-down.png");
    expect(screen.getByTestId("pin-10")).toHaveAttribute("src", "/sprites/pin-down.png");
    expect(screen.getByText("옆면 명중! 스페어.")).toBeInTheDocument();
  });

  it("knocks only the target pin down when the hit was too thick", () => {
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={throwResult("thick")}
        lastAnswer={43}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin-down.png");
    expect(screen.getByTestId("pin-10")).toHaveAttribute("src", "/sprites/pin.png");
    expect(screen.getByText("핀 가운데 쪽을 맞혀서 핀이 뒤로 밀렸어요.")).toBeInTheDocument();
  });

  it("knocks nothing over on a gutter", () => {
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={throwResult("gutter")}
        lastAnswer={5}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin.png");
    expect(screen.getByText("공이 레인 밖으로 빠졌어요.")).toBeInTheDocument();
  });

  it("tells the parent once the final throw has been shown", () => {
    vi.useFakeTimers();
    const onThrowShown = vi.fn();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={{ ...throwResult("spare"), stage: "finished" }}
        lastAnswer={34.5}
        onSubmit={vi.fn()}
        onThrowShown={onThrowShown}
      />
    );

    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    expect(onThrowShown).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onThrowShown).toHaveBeenCalled();
  });

  it("shows the wrong-throw outcome before rolling once more to the correct spot", () => {
    vi.useFakeTimers();
    const onThrowShown = vi.fn();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={3}
        submitting={false}
        lastThrow={{ ...throwResult("miss"), stage: "finished", answer: 34.5 }}
        lastAnswer={10}
        onSubmit={vi.fn()}
        onThrowShown={onThrowShown}
      />
    );

    const ball = screen.getByAltText("볼링공");
    // transitionend가 속성마다(left, top) 두 번 오더라도 결과는 한 번만 반영된다 (멱등)
    fireEvent.transitionEnd(ball, { propertyName: "top" });
    fireEvent.transitionEnd(ball, { propertyName: "top" });

    // 마지막 시도가 틀렸어도 정답으로 바로 점프하지 않고, 이번 오답 문구와 오답 위치를 먼저 보여준다
    expect(screen.getByText("핀을 못 맞히고 지나갔어요.")).toBeInTheDocument();
    expect(screen.queryByText("정답은 34.5cm였어요.")).not.toBeInTheDocument();
    expect(ball).toHaveStyle({ left: `${cmToPct(10)}%` });
    expect(onThrowShown).not.toHaveBeenCalled();

    // 잠시 후 정답 위치로 굴러간다
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(ball).toHaveStyle({ left: `${cmToPct(34.5)}%` });

    fireEvent.transitionEnd(ball, { propertyName: "top" });
    fireEvent.transitionEnd(ball, { propertyName: "top" }); // 다시 두 번 와도 onThrowShown은 한 번만 불린다

    expect(screen.getByText("정답은 34.5cm였어요.")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onThrowShown).toHaveBeenCalledTimes(1);
  });

  it("is idempotent when the arrival handler fires more than once for a correct final throw", () => {
    vi.useFakeTimers();
    const onThrowShown = vi.fn();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={{ ...throwResult("spare"), stage: "finished" }}
        lastAnswer={34.5}
        onSubmit={vi.fn()}
        onThrowShown={onThrowShown}
      />
    );

    const ball = screen.getByAltText("볼링공");
    fireEvent.transitionEnd(ball, { propertyName: "top" }); // left
    fireEvent.transitionEnd(ball, { propertyName: "top" }); // top

    act(() => { vi.advanceTimersByTime(1000); });
    expect(onThrowShown).toHaveBeenCalledTimes(1);
  });

  it("falls back to a timer to keep progressing when the same answer is thrown twice in a row", () => {
    vi.useFakeTimers();
    const onThrowShown = vi.fn();
    const { rerender } = render(
      <SplitScreen
        problem={problem}
        attemptsUsed={2}
        submitting={false}
        lastThrow={throwResult("miss")}
        lastAnswer={10}
        onSubmit={vi.fn()}
        onThrowShown={onThrowShown}
      />
    );
    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    // 세 번째 시도도 같은 답(10)을 던졌는데, 이번엔 정답이라 게임이 끝난다.
    // top은 이미 도착 위치, left도 안 바뀌므로 transitionend가 오지 않는다.
    rerender(
      <SplitScreen
        problem={problem}
        attemptsUsed={3}
        submitting={false}
        lastThrow={{ ...throwResult("spare"), stage: "finished" }}
        lastAnswer={10}
        onSubmit={vi.fn()}
        onThrowShown={onThrowShown}
      />
    );

    expect(onThrowShown).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(ARRIVAL_FALLBACK_MS);
    });

    act(() => { vi.advanceTimersByTime(1000); });
    expect(onThrowShown).toHaveBeenCalledTimes(1);
  });

  it("sends the ball back to the start and stands the pins up before the next throw", () => {
    vi.useFakeTimers();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={throwResult("thick")}
        lastAnswer={43}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    const ball = screen.getByAltText("볼링공");
    fireEvent.transitionEnd(ball, { propertyName: "top" });

    // 먼저 이번 투구의 결과를 보여준다
    expect(ball).toHaveStyle({ left: `${cmToPct(43)}%` });
    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin-down.png");

    act(() => {
      vi.advanceTimersByTime(RETURN_DELAY_MS);
    });

    // 다음 시도를 위해 공은 출발선으로, 핀은 다시 선 상태로
    expect(ball).toHaveStyle({ left: "49%", top: "92%" });
    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin.png");
    // 무엇이 일어났는지는 계속 읽을 수 있어야 한다
    expect(screen.getByText("핀 가운데 쪽을 맞혀서 핀이 뒤로 밀렸어요.")).toBeInTheDocument();
    expect(screen.getByLabelText("답 입력")).not.toBeDisabled();
  });

  it("keeps the ball where it landed after the final throw", () => {
    vi.useFakeTimers();
    render(
      <SplitScreen
        problem={problem}
        attemptsUsed={1}
        submitting={false}
        lastThrow={{ ...throwResult("spare"), stage: "finished" }}
        lastAnswer={34.5}
        onSubmit={vi.fn()}
        onThrowShown={vi.fn()}
      />
    );

    const ball = screen.getByAltText("볼링공");
    fireEvent.transitionEnd(ball, { propertyName: "top" });

    act(() => {
      vi.advanceTimersByTime(RETURN_DELAY_MS);
    });

    // 마지막 투구는 되돌리지 않는다 (결과 화면으로 넘어가는 중)
    expect(ball).toHaveStyle({ left: `${cmToPct(34.5)}%` });
    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin-down.png");
  });
});
