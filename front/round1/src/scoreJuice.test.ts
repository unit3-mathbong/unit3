import { expect, it, vi } from "vitest";
import { playScoreJuice, revealSteps } from "./scoreJuice";

function board() {
  const score = document.createElement("strong");
  const gain = document.createElement("span");
  const wrap = document.createElement("div");
  score.textContent = "13";
  document.body.append(wrap, score, gain);
  return { board: wrap, score, gain };
}

it("rolls the score up to the final value and hides the gain", () => {
  const elements = board();
  const timeline = playScoreJuice({ ...elements, from: 3, to: 13 })!;
  timeline.progress(.5);
  expect(Number(elements.score.textContent)).toBeGreaterThanOrEqual(3);
  expect(Number(elements.score.textContent)).toBeLessThanOrEqual(13);
  timeline.progress(1);
  expect(elements.score.textContent).toBe("13");
  expect(elements.gain.style.opacity).toBe("0");
});

it("skips the kick when nothing was scored", () => {
  const elements = board();
  const timeline = playScoreJuice({ ...elements, from: 13, to: 13 })!;
  timeline.progress(1);
  expect(elements.score.textContent).toBe("13");
  expect(elements.board.style.transform).toBe("");
});

it("animates nothing when the visitor asked for reduced motion", () => {
  vi.mocked(window.matchMedia).mockReturnValueOnce({ matches: true } as MediaQueryList);
  const elements = board();
  expect(playScoreJuice({ ...elements, from: 3, to: 13 })).toBeNull();
  expect(elements.score.textContent).toBe("13");
});

it("reveals solution steps one at a time and leaves them visible", () => {
  const steps = [1, 2, 3].map(() => document.body.appendChild(document.createElement("p")));
  const tween = revealSteps(steps)!;
  tween.progress(.2);
  expect(Number(steps[2].style.opacity)).toBeLessThan(1);
  tween.progress(1);
  expect(steps.every(step => step.style.opacity === "")).toBe(true);
});

it("skips the reveal when there are no steps", () => {
  expect(revealSteps([])).toBeNull();
  expect(revealSteps(null)).toBeNull();
});
