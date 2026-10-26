import type { BallProblem } from "../types";
import schoolAisle from "../../../shared/school-aisle.png";
import { AttemptCounter } from "./AttemptCounter";
import { NumberAnswerForm } from "./NumberAnswerForm";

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
          <svg viewBox="0 0 320 240" role="img" aria-label="공의 둘레를 나타내는 호와 중심에서 가장자리까지의 반지름 r">
            <path d="M 91 166 A 82 82 0 1 1 229 166" fill="none" stroke="#b84d16" strokeWidth="5" />
            <path d="m 216 162 13 4 3 -14" fill="none" stroke="#b84d16" strokeWidth="4" />
            <circle cx="160" cy="120" r="5" fill="#fffbea" />
            <path d="M 160 120 H 228" stroke="#fffbea" strokeWidth="4" />
            <text x="184" y="109" fill="#fffbea" fontSize="19" fontWeight="bold">r = ?</text>
            <text x="160" y="224" textAnchor="middle" fill="#193d57" fontSize="16">호: 문제에 주어진 둘레</text>
          </svg>
        </figure>
        <p className="ball-answer-note">구할 값: 지름이 아닌 <b>반지름 r (cm)</b> · 원주율은 3</p>
      </section>
      <div className="w-72">
        <NumberAnswerForm onSubmit={onSubmit} disabled={submitting} />
      </div>
      <AttemptCounter attemptsUsed={attemptsUsed} />
      <aside className="ball-formula-guide" aria-label="단풍이의 원 둘레 공식"><p>원 둘레의 공식은<br /><b>둘레 = 2 × 원주율 × 반지름</b>이야!</p><img src="/danpung-front.png" alt="단풍이" width="160" height="120" /></aside>
      {feedback && <p className="text-red-700">{feedback}</p>}
    </div>
  );
}
