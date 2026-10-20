import type {
  StartGameResponse,
  BallSizeStageResponse,
  SplitStageResponse,
} from "./types";

export class ApiError extends Error {}

export function submitBowl(gameId: string, position: number, turn: number): Promise<import('./types').BowlResult> {
  return postJson(`/round1/api/games/${gameId}/bowl`, { position, turn });
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("네트워크 오류가 발생했습니다.");
  }
  if (!response.ok) {
    throw new ApiError(`요청 실패 (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function startGame(): Promise<StartGameResponse> {
  return postJson<StartGameResponse>("/round1/api/games");
}

export function submitBallSize(
  gameId: string,
  answer: number
): Promise<BallSizeStageResponse> {
  return postJson<BallSizeStageResponse>(`/round1/api/games/${gameId}/ball-size`, {
    answer,
  });
}

export function submitSplit(
  gameId: string,
  answer: number
): Promise<SplitStageResponse> {
  return postJson<SplitStageResponse>(`/round1/api/games/${gameId}/split`, {
    answer,
  });
}
