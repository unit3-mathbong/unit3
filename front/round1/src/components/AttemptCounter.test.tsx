import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AttemptCounter } from "./AttemptCounter";

describe("AttemptCounter", () => {
  it("shows attempts used out of 3 by default", () => {
    render(<AttemptCounter attemptsUsed={1} />);
    expect(screen.getByText("시도 1/3")).toBeInTheDocument();
  });

  it("respects a custom maxAttempts", () => {
    render(<AttemptCounter attemptsUsed={2} maxAttempts={5} />);
    expect(screen.getByText("시도 2/5")).toBeInTheDocument();
  });
});
