import { useEffect, useState } from "react";
import { startGame, submitBallSize, submitSplit, ApiError } from "./api";
import type { BallProblem, SplitProblem, SplitStageResponse } from "./types";
import { StartScreen } from "./components/StartScreen";
import { BallSizeScreen } from "./components/BallSizeScreen";
import { SplitScreen } from "./components/SplitScreen";
import { StageResultScreen } from "./components/StageResultScreen";
import { ResultScreen } from "./components/ResultScreen";
import { ErrorScreen } from "./components/ErrorScreen";
import { BowlingPlay } from "./components/BowlingPlay";

type GameState =
  | { screen: "idle"; loading: boolean }
  | {
      screen: "ball_size";
      gameId: string;
      problem: BallProblem;
      attemptsUsed: number;
      feedback: string;
      submitting: boolean;
    }
  | {
      screen: "ball_size_result";
      gameId: string;
      correct: boolean;
      explanation: string;
      nextProblem: SplitProblem;
    }
  | {
      screen: "split";
      gameId: string;
      problem: SplitProblem;
      attemptsUsed: number;
      submitting: boolean;
      lastThrow: SplitStageResponse | null;
      lastAnswer: number | null;
    }
  | { screen: "finished"; gameId: string; result: SplitStageResponse; problem: SplitProblem; lastAnswer: number }
  | { screen: "error"; message: string };

const initialState: GameState = { screen: "idle", loading: false };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "알 수 없는 오류가 발생했습니다.";
}

export function App() {
  const [state, setState] = useState<GameState>(initialState);
  const [number, setNumber] = useState(0); // 방문객 번호. 결과 화면에서 쓴다

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [state.screen]);

  async function handleStart() {
    setState({ screen: "idle", loading: true });
    try {
      const res = await startGame();
      setNumber(res.number);
      setState({
        screen: "ball_size",
        gameId: res.id,
        problem: res.problem,
        attemptsUsed: 0,
        feedback: "",
        submitting: false,
      });
    } catch (error) {
      setState({ screen: "error", message: errorMessage(error) });
    }
  }

  async function handleBallSizeSubmit(value: number) {
    if (state.screen !== "ball_size") return;
    const { gameId, problem } = state;
    setState({ ...state, submitting: true, feedback: "" });
    try {
      const res = await submitBallSize(gameId, value);
      if (res.stage === "split" && res.problem) {
        setState({
          screen: "ball_size_result",
          gameId,
          correct: res.correct,
          explanation: res.explanation,
          nextProblem: res.problem,
        });
      } else {
        setState({
          screen: "ball_size",
          gameId,
          problem,
          attemptsUsed: res.attempts_used,
          feedback: "오답입니다. 다시 시도해보세요.",
          submitting: false,
        });
      }
    } catch (error) {
      setState({ screen: "error", message: errorMessage(error) });
    }
  }

  function handleContinueToSplit() {
    if (state.screen !== "ball_size_result") return;
    setState({
      screen: "split",
      gameId: state.gameId,
      problem: state.nextProblem,
      attemptsUsed: 0,
      submitting: false,
      lastThrow: null,
      lastAnswer: null,
    });
  }

  async function handleSplitSubmit(value: number) {
    if (state.screen !== "split") return;
    const { gameId, problem } = state;
    setState({ ...state, submitting: true });
    try {
      const res = await submitSplit(gameId, value);
      setState({
        screen: "split",
        gameId,
        problem,
        attemptsUsed: res.attempts_used,
        submitting: false,
        lastThrow: res,
        lastAnswer: value,
      });
    } catch (error) {
      setState({ screen: "error", message: errorMessage(error) });
    }
  }

  function handleThrowShown() {
    if (state.screen !== "split" || !state.lastThrow) return;
    if (state.lastThrow.stage !== "finished") return;
    window.parent.postMessage({ type: "round-complete", round: 1, recordId: number, proof: state.gameId }, window.location.origin);
    setState({
      screen: "finished",
      gameId: state.gameId,
      result: state.lastThrow,
      problem: state.problem,
      lastAnswer: state.lastAnswer ?? 0,
    });
  }

  function handleRestart() {
    setState(initialState);
  }

  switch (state.screen) {
    case "idle":
      return <StartScreen onStart={handleStart} loading={state.loading} />;
    case "ball_size":
      return (
        <BallSizeScreen
          problem={state.problem}
          attemptsUsed={state.attemptsUsed}
          feedback={state.feedback}
          submitting={state.submitting}
          onSubmit={handleBallSizeSubmit}
        />
      );
    case "ball_size_result":
      return (
        <StageResultScreen
          correct={state.correct}
          explanation={state.explanation}
          buttonLabel="다음 단계로"
          onContinue={handleContinueToSplit}
        />
      );
    case "split":
      if (state.problem.play_pins) return <BowlingPlay problem={state.problem} gameId={state.gameId} number={number} onRestart={handleRestart} />;
      return (
        <SplitScreen
          problem={state.problem}
          attemptsUsed={state.attemptsUsed}
          submitting={state.submitting}
          lastThrow={state.lastThrow}
          lastAnswer={state.lastAnswer}
          onSubmit={handleSplitSubmit}
          onThrowShown={handleThrowShown}
        />
      );
    case "finished":
      return <ResultScreen result={state.result} number={number} gameId={state.gameId} onRestart={handleRestart} />;
    case "error":
      return <ErrorScreen message={state.message} onRetry={handleRestart} />;
  }
}
