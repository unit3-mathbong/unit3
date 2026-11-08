import { vi } from "vitest";
import { ApiError } from "../api";

export { ApiError };
export const startGame = vi.fn();
export const submitBallSize = vi.fn();
export const submitSplit = vi.fn();
export const submitBowl = vi.fn();
