import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LaneView } from "./LaneView";
import { cmToPct } from "../lane";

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

    expect(screen.getByAltText("볼링공")).toHaveStyle({ left: "50%" });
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

    fireEvent.transitionEnd(screen.getByAltText("볼링공"));

    expect(onBallArrived).toHaveBeenCalled();
  });
});
