import type { BallProblem } from "../types";
import schoolAisle from "../../../shared/school-aisle.png";
import { AttemptCounter } from "./AttemptCounter";
import { NumberAnswerForm } from "./NumberAnswerForm";
import { MobileHint } from "./MobileHint";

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
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-cover p-8"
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
      <MobileHint><section className="bowling-guide" aria-label="공 크기 풀이 도움말">
        <h2>고양이의 힌트 · 반지름을 구해요</h2>
        <p>둘레는 공을 한 바퀴 둘러싼 길이, 반지름은 중심에서 가장자리까지의 길이예요.</p>
        <p><b>둘레 = 2 × 3 × 반지름</b><br />따라서 <b>반지름 = 문제의 둘레 ÷ 6</b>이에요.</p>
        <p>예: 둘레가 60cm라면 60 ÷ 6 = 10cm. 아래에는 지름이 아닌 <b>반지름 숫자만</b> 입력하세요.</p>
        <p>지금 구한 반지름은 다음 핀 조준 문제에서도 사용해요. 각 단계는 3번까지 도전할 수 있어요!</p>
      </section></MobileHint>
      <div className="w-72">
        <NumberAnswerForm onSubmit={onSubmit} disabled={submitting} />
      </div>
      <AttemptCounter attemptsUsed={attemptsUsed} />
      {feedback && <p className="text-red-700">{feedback}</p>}
    </div>
  );
}
