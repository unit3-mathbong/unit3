import { describe, it, expect, vi, afterEach } from "vitest";
import { startGame, submitBallSize, submitSplit, submitBowl, ApiError } from "./api";
import type { BowlResult, StartGameResponse, BallSizeStageResponse, SplitStageResponse } from "./types";

describe("api", () => {
  it("submits a start X coordinate in aim and turn without the legacy position field", async () => {
    const response: BowlResult = { aim: 76, turn: 2, points: 10, fallen: [7, 10], pins_total: 12, stage: "playing" };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitBowl("game-1", 76, 2)).toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith("/round1/api/games/game-1/bowl", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aim: 76, turn: 2 }),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("startGame posts to /round1/api/games and returns parsed JSON", async () => {
    const mockResponse: StartGameResponse = {
      id: "abc123",
      number: 37,
      stage: "ball_size",
      problem: { question: "이 공의 둘레는 68.6cm입니다. 반지름은 몇 cm일까요?" },
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResponse),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await startGame();

    expect(fetchMock).toHaveBeenCalledWith("/round1/api/games", {
      method: "POST",
      headers: undefined,
      body: undefined,
    });
    expect(result).toEqual(mockResponse);
  });

  it("submitBallSize posts a JSON body with the answer", async () => {
    const mockResponse: BallSizeStageResponse = {
      correct: false,
      explanation: "",
      attempts_used: 1,
      points: 0,
      stage: "ball_size",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResponse),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitBallSize("game-1", 21.8);

    expect(fetchMock).toHaveBeenCalledWith("/round1/api/games/game-1/ball-size", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer: 21.8 }),
    });
    expect(result).toEqual(mockResponse);
  });

  it("submitSplit posts a JSON body with the answer", async () => {
    const mockResponse: SplitStageResponse = {
      correct: true,
      explanation: "ok",
      attempts_used: 1,
      points: 10,
      outcome: "spare",
      stage: "finished",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockResponse),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitSplit("game-1", 69.9);

    expect(fetchMock).toHaveBeenCalledWith("/round1/api/games/game-1/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer: 69.9 }),
    });
    expect(result).toEqual(mockResponse);
  });

  it("throws ApiError when the response is not ok", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal("fetch", fetchMock);

    await expect(startGame()).rejects.toThrow(ApiError);
  });

  it("throws ApiError when fetch itself rejects", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(startGame()).rejects.toThrow(ApiError);
  });
});
