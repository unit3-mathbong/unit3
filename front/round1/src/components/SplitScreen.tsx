import { useEffect, useRef, useState } from "react";
import type { Outcome, SplitProblem, SplitStageResponse } from "../types";
import { knockedPins, PIN_POSITIONS } from "../lane";
import { LaneView, ROLL_MS } from "./LaneView";
import { AttemptCounter } from "./AttemptCounter";
import { NumberAnswerForm } from "./NumberAnswerForm";
import { MobileHint } from "./MobileHint";

// 같은 답을 두 번 던지면 left/top이 안 바뀌어 transitionend가 안 온다. 그 경우를 덮는 폴백.
const ARRIVAL_FALLBACK_MS = ROLL_MS + 200;
// 마지막 시도가 오답이어도 결과 문구를 잠깐 보여준 뒤 정답 위치로 굴린다.
const WRONG_RESULT_DISPLAY_MS = 1200;
// 아직 시도가 남았으면 결과를 보여준 뒤 공을 출발선으로 되돌리고 핀을 다시 세운다.
export const RETURN_DELAY_MS = 1200;

interface SplitScreenProps {
  problem: SplitProblem;
  attemptsUsed: number;
  submitting: boolean;
  lastThrow: SplitStageResponse | null;
  lastAnswer: number | null;
  onSubmit: (value: number) => void;
  onThrowShown: () => void;
}

const OUTCOME_TEXT: Record<Outcome, string> = {
  spare: "옆면 명중! 스페어.",
  thick: "핀 가운데 쪽을 맞혀서 핀이 뒤로 밀렸어요.",
  wrong_side: "반대쪽 면을 맞혀서 핀이 반대 방향으로 튕겼어요.",
  miss: "핀을 못 맞히고 지나갔어요.",
  gutter: "공이 레인 밖으로 빠졌어요.",
};

function fallenPins(problem: SplitProblem, outcome: Outcome, answer: number): number[] {
  if (outcome === "spare") return problem.pins;
  if (outcome === "gutter") return [];
  if (outcome === "thick" || outcome === "wrong_side") return [problem.target];
  return knockedPins(
    problem.pins.filter((pin) => pin !== problem.target),
    answer,
    problem.ball_diameter,
    problem.pin_shift ?? 0
  );
}

export function SplitScreen({
  problem,
  attemptsUsed,
  submitting,
  lastThrow,
  lastAnswer,
  onSubmit,
  onThrowShown,
}: SplitScreenProps) {
  const [arrived, setArrived] = useState(false);
  const [demo, setDemo] = useState(false); // 3회 소진 후 정답 위치로 한 번 더 굴리는 중
  const [returned, setReturned] = useState(false); // 다음 시도를 위해 공이 출발선으로 돌아온 상태
  // 투구 하나당 한 번만 처리하기 위한 가드. ref라서 transitionend가 여러 번(속성마다) +
  // 폴백 타이머까지 겹쳐 불려도 handleBallArrived의 결과는 그대로다.
  const handledRef = useRef({ throw: false, demo: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    setArrived(false);
    setDemo(false);
    setReturned(false);
    handledRef.current = { throw: false, demo: false };
  }, [lastThrow]);

  // 시도가 남았으면 결과를 잠깐 보여준 뒤 공을 출발선으로 되돌리고 핀을 다시 세운다.
  // 타이머를 이 effect에 두는 이유: 다음 투구가 시작되면 cleanup이 옛 타이머를 지워
  // 굴러가는 공을 뒤늦게 출발선으로 끌어당기지 않는다.
  useEffect(() => {
    if (!arrived || !lastThrow || lastThrow.stage === "finished") return;
    const timer = setTimeout(() => setReturned(true), RETURN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [arrived, lastThrow]);

  // 공이 던진 위치에 도착했다는 신호는 보통 onTransitionEnd로 오지만, 이번 답이
  // 직전 답과 같으면 left/top이 안 바뀌어 전이 자체가 시작되지 않는다. 그러면
  // 이 폴백이 대신 handleBallArrived를 불러 진행을 이어간다.
  useEffect(() => {
    if (!lastThrow) return;
    const timer = setTimeout(handleBallArrived, ARRIVAL_FALLBACK_MS);
    return () => clearTimeout(timer);
    // handleBallArrived는 매 렌더마다 새로 만들어지지만, 여기서는 일부러 이
    // 투구가 시작된 시점의 lastThrow/demo 스냅샷을 써야 한다(그래야 나중 렌더의
    // 상태가 아니라 "이번 투구"의 도착을 판정한다).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [lastThrow]);

  // 정답 시연 롤도 같은 이유로(정답이 직전 위치와 같으면) 폴백이 필요하다.
  useEffect(() => {
    if (!demo) return;
    const timer = setTimeout(handleBallArrived, ARRIVAL_FALLBACK_MS);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  function handleBallArrived() {
    if (!lastThrow) return;
    if (demo) {
      if (handledRef.current.demo) return;
      handledRef.current.demo = true;
      timers.current.push(setTimeout(onThrowShown, 1000));
      return;
    }
    if (handledRef.current.throw) return;
    handledRef.current.throw = true;
    setArrived(true);
    if (lastThrow.stage !== "finished") return;
    if (lastThrow.correct) {
      timers.current.push(setTimeout(onThrowShown, 1000));
      return;
    }
    // 틀린 채로 끝났으면: 이번 결과 문구를 잠깐 보여준 뒤 정답 위치로 한 번 더 굴린다
    timers.current.push(setTimeout(() => setDemo(true), WRONG_RESULT_DISPLAY_MS));
  }

  // returned면 공은 출발선(null), 핀은 다시 선 상태 — 다음 시도를 같은 조건에서 시작한다
  const ballX = demo ? lastThrow?.answer ?? null : returned ? null : lastAnswer;
  const fallen = demo
    ? problem.pins
    : !returned && arrived && lastThrow && lastAnswer !== null
      ? fallenPins(problem, lastThrow.outcome, lastAnswer)
      : [];

  return (
    <div className="flex min-h-screen flex-col items-center gap-4 p-6">
      <h2 className="text-xl">2단계 — 스플릿 문제</h2>
      <LaneView
        pinShift={problem.pin_shift}
        pins={problem.pins}
        target={problem.target}
        direction={problem.direction}
        ballDiameter={problem.ball_diameter}
        ballX={ballX}
        fallen={fallen}
        onBallArrived={handleBallArrived}
      />
      <p className="max-w-2xl text-lg">{problem.question}</p>
      <MobileHint><section className="bowling-coach" aria-label="스페어 작전판">
        <strong>스페어 작전: {problem.direction === "left" ? "왼쪽" : "오른쪽"}으로 핀 보내기</strong>
        <p>① 공 반지름 {problem.ball_diameter / 2} + 핀 반지름 6 = 간격 {problem.ball_diameter / 2 + 6}cm</p>
        <p>② 목표 핀 위치 {PIN_POSITIONS[problem.target] + (problem.pin_shift ?? 0)}cm에서
          {problem.direction === "left" ? " 간격을 더해요 (+)" : " 간격을 빼요 (-)"}.</p>
        <p>공 중심 = {PIN_POSITIONS[problem.target] + (problem.pin_shift ?? 0)} {problem.direction === "left" ? "+" : "−"} {problem.ball_diameter / 2 + 6} = ? cm</p>
      </section></MobileHint>
      <AttemptCounter attemptsUsed={attemptsUsed} />
      <div className="w-72">
        <NumberAnswerForm
          onSubmit={onSubmit}
          disabled={submitting || (lastThrow !== null && !returned) || lastThrow?.stage === "finished"}
        />
      </div>
      {arrived && lastThrow && (
        <p className="text-lg">
          {demo ? `정답은 ${lastThrow.answer}cm였어요.` : OUTCOME_TEXT[lastThrow.outcome]}
        </p>
      )}
    </div>
  );
}
