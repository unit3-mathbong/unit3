import { useEffect, useRef, useState } from "react";
import { submitBowl } from "../api";
import type { BowlResult, SplitProblem } from "../types";
import { ResultScreen } from "./ResultScreen";
import { PerspectiveLane } from "./PerspectiveLane";

export function BowlingPlay({ problem, gameId, number, onRestart }: { problem: SplitProblem; gameId: string; number: number; onRestart: () => void }) {
  const [position, setPosition] = useState(53);
  const [turn, setTurn] = useState(1);
  const [phase, setPhase] = useState<'aim' | 'rolling' | 'result' | 'finished'>('aim');
  const [result, setResult] = useState<BowlResult | null>(null);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [score, setScore] = useState(problem.ball_points ?? 0);
  const animation = useRef(0);
  const pending = useRef<{ position: number; turn: number } | null>(null);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); cancelAnimationFrame(animation.current); }, []);
  const pins = problem.play_pins ?? [];
  async function roll() {
    if (lock.current || phase !== 'aim') return;
    lock.current = true;
    pending.current ??= { position, turn };
    setError('');
    setPhase('rolling');
    try {
      const response = await submitBowl(gameId, pending.current.position, pending.current.turn);
      setResult(response);
      setElapsed(0);
      const started = performance.now();
      const duration = response.duration ?? 1.4;
      const animate = (now: number) => {
        const time = Math.min(duration, (now - started) / 1000);
        setElapsed(time);
        if (time < duration) animation.current = requestAnimationFrame(animate);
      };
      animation.current = requestAnimationFrame(animate);
      timer.current = setTimeout(() => {
        cancelAnimationFrame(animation.current);
        setElapsed(duration);
        setScore(response.score ?? score + response.points);
        setPhase('result');
        pending.current = null;
        lock.current = false;
      }, duration * 1000);
    } catch {
      setPhase('aim');
      setError('투구를 확인하지 못했어요. 같은 투구로 다시 확인해 주세요.');
      lock.current = false;
    }
  }
  function next() {
    if (turn === 3 && result) {
      window.parent.postMessage({ type: 'round-complete', round: 1, recordId: number, proof: gameId }, location.origin);
      setPhase('finished');
    } else {
      setTurn(turn + 1); setPosition(53); setResult(null); setElapsed(0); setPhase('aim');
    }
  }
  if (phase === 'finished' && result) return <ResultScreen result={{ ...result, stage: 'finished', correct: true, attempts_used: 3, outcome: 'spare', explanation: result.explanation ?? '' }} number={number} gameId={gameId} onRestart={onRestart} />;
  return <div className="bowling-play">
    <h2>직접 조준하는 볼링 · {turn} / 3</h2>
    <p>공 지름 {problem.ball_diameter}cm · 핀 지름 {problem.pin_diameter ?? 12}cm</p>
    <p>현재 점수 {score} / 40점</p>
    <p className="bowl-rule">매번 새 핀 10개! 핀 1개당 1점, 투구당 최대 10점. 공이 레인 밖으로 나가면 거터예요.</p>
    <PerspectiveLane pins={pins} diameter={problem.ball_diameter} position={position} result={result} elapsed={elapsed} />
    <div className="bowl-controls">
      <label htmlFor="bowl-position">공 중심 위치 <strong>{position}cm</strong></label>
      <input id="bowl-position" type="range" min="0" max="105" step="1" value={position} disabled={phase !== 'aim' || Boolean(error)} onChange={e => setPosition(Number(e.target.value))} />
      <div className="bowl-actions">
        <button disabled={phase !== 'aim' || Boolean(error) || position === 0} onClick={() => setPosition(position - 1)} aria-label="왼쪽으로 1cm">−1</button>
        {phase === 'result' ? <button onClick={next}>{turn === 3 ? '볼링 결과 보기' : '다음 투구 →'}</button> : <button onClick={roll} disabled={phase !== 'aim'}>{phase === 'rolling' ? '공이 굴러갑니다…' : error ? '같은 투구 다시 확인' : '공 굴리기!'}</button>}
        <button disabled={phase !== 'aim' || Boolean(error) || position === 105} onClick={() => setPosition(position + 1)} aria-label="오른쪽으로 1cm">+1</button>
      </div>
      <p role="status">{phase === 'result' && result ? `${result.fallen.length === 10 ? '스트라이크! ' : ''}${result.fallen.length} / 10핀 · +${result.points}점` : '드래그로 1cm씩 조준한 뒤 공을 굴려 보세요.'}</p>
      {error && <p role="alert">{error}</p>}
    </div>
    <details className="pin-coordinates" open><summary>핀 중심 좌표 (x, y) · 지름 12cm</summary><div>{pins.map(pin => <span key={pin.id}>{pin.id}번 ({pin.x}, {pin.y})</span>)}</div><p>원점은 레인 아래 왼쪽, y는 앞쪽 거리예요. 공과 핀이 실제로 닿으면 충격이 전달되고, 움직이는 핀이 다른 핀에 부딪혀 넘어뜨려요.</p></details>
  </div>;
}
