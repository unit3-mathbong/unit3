import { useEffect, useRef, useState } from "react";
import { submitBowl } from "../api";
import type { BowlResult, SplitProblem } from "../types";
import { ResultScreen } from "./ResultScreen";
import { PerspectiveLane } from "./PerspectiveLane";
import { aimAtRow } from "../aim";

export function BowlingPlay({ problem, gameId, number, onRestart }: { problem: SplitProblem; gameId: string; number: number; onRestart: () => void }) {
  const [aim, setAim] = useState(90);
  const [turn, setTurn] = useState(1);
  const [phase, setPhase] = useState<'aim' | 'rolling' | 'result' | 'finished'>('aim');
  const [result, setResult] = useState<BowlResult | null>(null);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [score, setScore] = useState(problem.ball_points ?? 0);
  const animation = useRef(0);
  const pending = useRef<{ aim: number; turn: number } | null>(null);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); cancelAnimationFrame(animation.current); }, []);
  const allPins = problem.play_pins ?? [];
  const playDiameter = problem.play_ball_diameter ?? problem.ball_diameter * .66;
  const visualDiameter = problem.play_ball_visual_diameter ?? problem.ball_diameter * .9375;
  const startX = problem.start_x ?? 53;
  // 투구마다 서 있는 핀: 1투구는 10개, 2·3투구는 스페어 하나
  const rack = problem.racks?.[turn - 1] ?? allPins.map(pin => pin.id);
  const pins = allPins.filter(pin => rack.includes(pin.id));
  const spare = rack.length === 1 ? pins[0] : undefined;
  function resultText(shown: BowlResult) {
    if (!spare) return `${shown.fallen.length === 10 ? '스트라이크! ' : ''}${shown.fallen.length} / 10핀 · +${shown.points}점`;
    if (shown.fallen.length) return `스페어! ${spare.id}번 핀을 맞혔어요 · +${shown.points}점`;
    if (shown.gutter) return '거터! 공이 레인 밖으로 나갔어요 · +0점';
    const projectedX = aimAtRow(startX, shown.aim, spare.y);
    return projectedX === null
      ? `${spare.id}번 핀을 놓쳤어요. 조준 방향이 핀 줄에 닿기 전에 레인 밖으로 나가요 · +0점`
      : `${spare.id}번 핀 옆으로 지나갔어요. 조준선은 핀 줄에서 x = ${Number(projectedX.toFixed(1))}, 핀은 x = ${spare.x} · +0점`;
  }
  async function roll() {
    if (lock.current || phase !== 'aim') return;
    lock.current = true;
    pending.current ??= { aim, turn };
    setError('');
    setPhase('rolling');
    try {
      const response = await submitBowl(gameId, pending.current.aim, pending.current.turn);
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
      setTurn(turn + 1); setAim(90); setResult(null); setElapsed(0); setPhase('aim');
    }
  }
  if (phase === 'finished' && result) return <ResultScreen result={{ ...result, stage: 'finished', correct: true, attempts_used: 3, outcome: 'spare', explanation: result.explanation ?? '' }} number={number} gameId={gameId} onRestart={onRestart} />;
  return <div className="bowling-play">
    <header className="bowl-header">
      <div><span className="bowl-turn">{turn} / 3 투구</span><h2>{spare ? '스페어 도전' : '몸풀기'}</h2></div>
      <p className="bowl-score" aria-label={`현재 점수 ${score} / 40점`}><strong>{score}</strong> / 40점</p>
    </header>
    <section className="bowl-mission" aria-label="이번 투구 목표">
      <div className="bowl-objective"><h3>{spare ? `${spare.id}번 핀을 맞혀 보세요!` : '핀 10개를 쓰러뜨려 보세요!'}</h3><span>{spare ? '성공 +10점' : '핀마다 +1점'}</span></div>
      <dl className="bowl-givens">
        <div><dt>공 출발</dt><dd>x = {startX}</dd></div>
        {spare && <div><dt>{spare.id}번 핀</dt><dd>x = {spare.x}</dd></div>}
        <div><dt>똑바로</dt><dd>90°</dd></div>
      </dl>
      <p>{spare ? '핀을 향해 투구 각도를 정하세요.' : '화살표를 보고 방향을 정하세요.'}</p>
    </section>
    <PerspectiveLane pins={pins} diameter={visualDiameter} startX={startX} arrowY={problem.arrow_y ?? 24.8} aim={aim} result={result} elapsed={elapsed} />
    <div className="bowl-controls">
      <label htmlFor="bowl-aim">투구 각도 <strong>{aim}°</strong></label>
      <input id="bowl-aim" type="range" min="0" max="180" step="1" value={aim} aria-valuetext={`${aim}도`} aria-describedby="bowl-aim-help" disabled={phase !== 'aim' || Boolean(error)} onChange={e => setAim(Number(e.target.value))} />
      <div id="bowl-aim-help" className="bowl-directions"><span>0° 왼쪽</span><span>90° 직진</span><span>180° 오른쪽</span></div>
      <p className={`bowl-feedback ${phase === 'result' ? 'has-result' : ''}`} role="status">{phase === 'result' && result ? resultText(result) : phase === 'rolling' ? '공이 굴러가고 있어요…' : '동그라미는 화살표 줄의 조준점이에요. 그 전에 레인을 벗어나면 보이지 않아요.'}</p>
      <div className="bowl-actions">
        <button disabled={phase !== 'aim' || Boolean(error) || aim === 0} onClick={() => setAim(aim - 1)} aria-label="왼쪽으로 1도"><svg className="bowl-step-arrow" viewBox="0 0 24 16" aria-hidden="true"><path d="M21 8H3M9 2L3 8L9 14" /></svg>−1°</button>
        {phase === 'result' ? <button onClick={next}>{turn === 3 ? '볼링 결과 보기' : '다음 투구 →'}</button> : <button onClick={roll} disabled={phase !== 'aim'}>{phase === 'rolling' ? '공이 굴러갑니다…' : error ? '같은 투구 다시 확인' : '공 굴리기!'}</button>}
        <button disabled={phase !== 'aim' || Boolean(error) || aim === 180} onClick={() => setAim(aim + 1)} aria-label="오른쪽으로 1도"><svg className="bowl-step-arrow" viewBox="0 0 24 16" aria-hidden="true"><path d="M3 8H21M15 2L21 8L15 14" /></svg>+1°</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
    <details className="pin-coordinates" key={turn}><summary>조준하는 법 · 핀 좌표</summary><p>공은 출발 좌표에서 선택한 각도로 굴러가요. 90°는 직진, 작은 각도는 왼쪽, 큰 각도는 오른쪽이에요. 1°씩 조절할 수 있어요.</p><p>0°와 180°는 옆으로 던져 거터가 돼요. 레인 밖으로 나가면 거터, 0점이에요.</p><p>공 지름 {playDiameter}cm · 핀 지름 {problem.pin_diameter ?? 12}cm</p><div>{pins.map(pin => <span key={pin.id}>{pin.id}번 ({pin.x}, {pin.y})</span>)}</div><p>좌표는 (x, y)예요. 왼쪽 아래가 원점이고, y는 앞쪽 거리예요.</p></details>
  </div>;
}
