import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LaneView } from "./LaneView";
import { BALL_START_TOP_PCT, LANE_WIDTH_CM, PIN_POSITIONS, PIN_ROW_PCT, cmToPct, laneWidthPct } from "../lane";

const base = {
  pins: [5, 10],
  target: 5,
  direction: "right" as const,
  ballDiameter: 25,
  fallen: [] as number[],
  onBallArrived: vi.fn(),
};

describe("LaneView", () => {
  it("places the ball at the thrown centimetre position", () => {
    render(<LaneView {...base} ballX={34.5} />);

    expect(screen.getByAltText("볼링공")).toHaveStyle({ left: `${cmToPct(34.5)}%` });
  });

  it("parks the ball at the start line before a throw", () => {
    render(<LaneView {...base} ballX={null} />);

    expect(screen.getByAltText("볼링공")).toHaveStyle({ left: `${cmToPct(LANE_WIDTH_CM / 2, BALL_START_TOP_PCT)}%` });
  });

  it("draws the direction arrow on the side the pin must fly to", () => {
    render(<LaneView {...base} ballX={null} />);

    expect(screen.getByTestId("direction-arrow")).toHaveTextContent("→");
  });

  it("shows fallen pins with the down sprite", () => {
    render(<LaneView {...base} ballX={34.5} fallen={[5]} />);

    expect(screen.getByTestId("pin-5")).toHaveAttribute("src", "/sprites/pin-down.png");
    expect(screen.getByTestId("pin-10")).toHaveAttribute("src", "/sprites/pin.png");
  });

  it("reports when the ball finished rolling", () => {
    const onBallArrived = vi.fn();
    render(<LaneView {...base} ballX={34.5} onBallArrived={onBallArrived} />);

    fireEvent.transitionEnd(screen.getByAltText("볼링공"), { propertyName: "top" });

    expect(onBallArrived).toHaveBeenCalled();
  });

  it("projects shifted rear pins and the ball onto the same floor depth", () => {
    render(<LaneView {...base} target={10} pinShift={-3} ballX={80} />);
    expect(screen.getByTestId("pin-10")).toHaveStyle({
      left: `${cmToPct(PIN_POSITIONS[10] - 3, PIN_ROW_PCT[10])}%`,
      top: `${PIN_ROW_PCT[10]}%`,
    });
    expect(screen.getByAltText("볼링공")).toHaveStyle({
      left: `${cmToPct(80, PIN_ROW_PCT[10])}%`,
      top: `${PIN_ROW_PCT[10]}%`,
      width: `${base.ballDiameter / LANE_WIDTH_CM * laneWidthPct(PIN_ROW_PCT[10])}%`,
    });
  });

  it("shrinks the ball on approach and ignores return transitions", () => {
    const onBallArrived = vi.fn();
    const { rerender } = render(<LaneView {...base} ballX={null} onBallArrived={onBallArrived} />);
    const ball = screen.getByAltText("볼링공");
    const startWidth = parseFloat(ball.style.width);
    fireEvent.transitionEnd(ball, { propertyName: "top" });
    expect(onBallArrived).not.toHaveBeenCalled();
    rerender(<LaneView {...base} ballX={34.5} onBallArrived={onBallArrived} />);
    expect(parseFloat(ball.style.width)).toBeLessThan(startWidth);
    fireEvent.transitionEnd(ball, { propertyName: "width" });
    expect(onBallArrived).not.toHaveBeenCalled();
    fireEvent.transitionEnd(ball, { propertyName: "top" });
    expect(onBallArrived).toHaveBeenCalledTimes(1);
  });
});
