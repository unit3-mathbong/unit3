export type Outcome = "spare" | "thick" | "wrong_side" | "miss" | "gutter";

export interface BallProblem {
  question: string;
}

export interface SplitProblem {
  ball_points?: number;
  play_pins?: { id: number; x: number; y: number }[];
  pin_diameter?: number;
  racks?: number[][];
  start_x?: number;
  arrow_ratio?: number;
  arrow_y?: number;
  pin_shift?: number;
  question: string;
  pins: number[];
  target: number;
  target_position: number;
  direction: "left" | "right";
  ball_diameter: number;
  play_ball_diameter?: number;
  play_ball_visual_diameter?: number;
}

export interface BowlResult {
  frames?: { t: number; bodies: { id: number; x: number; y: number; tilt: number; angle: number }[] }[];
  duration?: number;
  gutter?: boolean;
  contacts?: { pin: number; from: number; t: number }[];
  aim: number; // Integer degrees: 0 left, 90 straight, 180 right.
  fallen: number[];
  points: number;
  turn: number;
  stage: "playing" | "finished";
  pins_total: number;
  max_score?: number;
  score?: number;
  ball_points?: number;
  split_points?: number;
  duration_ms?: number;
  explanation?: string;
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
