export type Outcome = "spare" | "thick" | "wrong_side" | "miss" | "gutter";

export interface BallProblem {
  question: string;
}

export interface SplitProblem {
  pin_shift?: number;
  question: string;
  pins: number[];
  target: number;
  target_position: number;
  direction: "left" | "right";
  ball_diameter: number;
}

export interface RankingEntry {
  number: number;
  score: number;
  duration_ms: number;
}

export interface StartGameResponse {
  id: string;
  number: number;
  stage: "ball_size";
  problem: BallProblem;
}

export interface BallSizeStageResponse {
  correct: boolean;
  explanation: string;
  attempts_used: number;
  points: number;
  stage: "ball_size" | "split";
  problem?: SplitProblem;
}

export interface SplitStageResponse {
  correct: boolean;
  explanation: string;
  attempts_used: number;
  points: number;
  outcome: Outcome;
  stage: "split" | "finished";
  answer?: number;
  ball_points?: number;
  split_points?: number;
  score?: number;
  duration_ms?: number;
  rank?: number;
  top?: RankingEntry[];
}
