import { useEffect, useState } from "react";
import type { BallProblem } from "../types";
import schoolAisle from "../../../shared/school-aisle.webp";
import { AttemptCounter } from "./AttemptCounter";
import { NumberAnswerForm } from "./NumberAnswerForm";

// 쉘의 단풍이 버디에게 기분을 보낸다. shared에서 import하면 tsc -b가 깨진다.
const buddy = (mood: string, why?: string) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'buddy', round: 1, mood, why }, location.origin);
};

interface BallSizeScreenProps {
  problem: BallProblem;
  attemptsUsed: number;
  feedback: string;
  submitting: boolean;
  onSubmit: (value: number) => void;
}

export function BallSizeScreen({
  problem,
  attemptsUsed,
  feedback,
  submitting,
  onSubmit,
}: BallSizeScreenProps) {
  const shake = feedback !== "";
  const [showHint, setShowHint] = useState(false);
  // 이 화면에서는 레인 대사 대신 원 둘레 공식을 말하게 한다.
  useEffect(() => {
    buddy("aim", "formula");
    return () => buddy("aim");
  }, []);
  return (
    <div
      className="ball-size-screen flex min-h-screen flex-col items-center justify-center gap-6 bg-cover p-8"
      style={{ backgroundImage: `url(${schoolAisle})`, backgroundPosition: "center" }}
    >
      <section className="ball-question" aria-labelledby="ball-question-title">
        <h1 id="ball-question-title">이번에 사용할 볼링공의 반지름은?</h1>
        <p>{problem.question}</p>
        <figure className="ball-diagram">
          <img src="/sprites/ball.png" alt="볼링공" className="pixel" data-shake={shake}
            style={shake ? { animation: "shake 0.4s" } : undefined} />
          <svg viewBox="0 0 320 240" role="img" aria-label="공의 중심에서 가장자리까지의 반지름 r">
            <circle cx="160" cy="120" r="5" fill="#fffbea" />
            <path d="M 160 120 H 228" stroke="#fffbea" strokeWidth="4" />
            <text x="236" y="127" fill="#193d57" fontSize="19" fontWeight="bold">r = ?</text>
          </svg>
        </figure>
        <button type="button" className="hint-button" aria-expanded={showHint}
          onClick={() => setShowHint((value) => !value)}>
          💡 {showHint ? "힌트 접기" : "힌트 보기"}
        </button>
        {showHint && <p className="hint-box">원 둘레 = 2 × 원주율 × 반지름</p>}
      </section>
      <div className="w-72">
        <NumberAnswerForm onSubmit={onSubmit} disabled={submitting} />
      </div>
      <AttemptCounter attemptsUsed={attemptsUsed} />
      {feedback && <p className="text-red-700">{feedback}</p>}
    </div>
  );
}
