import { useEffect, useRef, useState } from "react";
import { submitBowl } from "../api";
import type { BowlResult, SplitProblem } from "../types";
import { ResultScreen } from "./ResultScreen";
import { PerspectiveLane } from "./PerspectiveLane";
import { playScoreJuice } from "../scoreJuice";
import { track } from "../track";

// 쉘의 단풍이 버디에게 보내는 신호. 기록과 무관하고, 쉘이 없으면 아무 일도 안 한다.
const buddy = (mood: string, why?: string) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'buddy', round: 1, mood, why }, location.origin);
};

export function BowlingPlay({ problem, gameId, number, onRestart }: { problem: SplitProblem; gameId: string; number: number; onRestart: () => void }) {
  const [aim, setAim] = useState(problem.start_x ?? 53);
  const [view, setView] = useState<'perspective' | 'top'>('perspective');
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
  const board = useRef<HTMLDivElement>(null);
  const scoreText = useRef<HTMLElement>(null);
  const gain = useRef<HTMLSpanElement>(null);
  const juice = useRef<gsap.core.Timeline | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); cancelAnimationFrame(animation.current); juice.current?.kill(); }, []);
  useEffect(() => { if (phase === 'aim') buddy(turn === 3 ? 'last' : 'aim'); }, [phase, turn]);
  // 생각 시간: 조준 화면이 뜬 시점부터 공을 굴릴 때까지.
  const aimSince = useRef(0);
  useEffect(() => {
    aimSince.current = performance.now();
    track('problem_shown', { stage: 'bowl', turn, rack: problem.racks?.[turn - 1] });
  }, [turn, problem.racks]);
  // 조준을 옮긴 과정. 드래그 중 값마다 남기지 않고 300ms 멈췄을 때의 값만 남긴다.
  useEffect(() => {
    if (phase !== 'aim') return;
    const id = setTimeout(() => track('aim_change', { turn, aim }), 300);
    return () => clearTimeout(id);
  }, [aim, phase, turn]);
  const allPins = problem.play_pins ?? [];
  const playDiameter = problem.play_ball_diameter ?? problem.ball_diameter * .66;
  const visualDiameter = playDiameter;
  const startX = problem.start_x ?? 53;
  // Each turn uses the full or split rack supplied by the server.
  const rack = problem.racks?.[turn - 1] ?? allPins.map(pin => pin.id);
  const pins = allPins.filter(pin => rack.includes(pin.id));
  const fullRack = rack.length === 10;
  function resultText(shown: BowlResult) {
    if (shown.gutter) return '거터! 공이 레인 밖으로 나갔어요 · +0점';
    const cleared = rack.length > 0 && shown.fallen.length === rack.length;
    return `${cleared ? fullRack ? '스트라이크! ' : '스플릿 성공! ' : ''}${shown.fallen.length} / ${rack.length}핀 · +${shown.points}점`;
  }
  async function roll() {
    if (lock.current || phase !== 'aim') return;
    lock.current = true;
    track('throw', { turn, aim, view, retry: pending.current !== null, think_ms: Math.round(performance.now() - aimSince.current) });
    pending.current ??= { aim, turn };
    setError('');
    setPhase('rolling');
    buddy('watch');
    try {
      const response = await submitBowl(gameId, pending.current.aim, pending.current.turn);
      setResult(response);
      // contacts: 서버 시뮬레이션의 충돌 목록. from 0은 공, 그 외는 그 핀이 pin을 쓰러뜨렸다는 뜻.
      track('throw_result', {
        turn: response.turn, aim: response.aim, rack, fallen: response.fallen, points: response.points,
        gutter: Boolean(response.gutter), score: response.score, contacts: response.contacts?.slice(0, 16),
      });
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
        const earned = response.score ?? score + response.points;
        setScore(earned);
        setPhase('result');
        if (response.gutter) buddy('fail', 'gutter');
        else if (response.fallen.length === 0) buddy('fail', 'through');
        else if (response.fallen.length === rack.length) buddy(fullRack ? 'perfect' : 'cheer');
        else buddy('cheer', 'partial');
        juice.current?.kill();
        juice.current = playScoreJuice({ board: board.current, score: scoreText.current, gain: gain.current, from: score, to: earned });
        pending.current = null;
        lock.current = false;
      }, duration * 1000);
    } catch {
      track('throw_error', { turn });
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
      setTurn(turn + 1); setAim(startX); setResult(null); setElapsed(0); setPhase('aim');
    }
  }
  if (phase === 'finished' && result) return <ResultScreen result={{ ...result, stage: 'finished', correct: true, attempts_used: 3, outcome: 'spare', explanation: result.explanation ?? '' }} number={number} gameId={gameId} onRestart={onRestart} />;
  return <div className="bowling-play" ref={board}>
    <header className="bowl-header">
      <div><span className="bowl-turn">{turn} / 3 투구</span><h2>{fullRack ? '풀 랙 도전' : '스플릿 도전'}</h2></div>
      <p className="bowl-score" aria-label={`현재 점수 ${score} / 40점`}><strong ref={scoreText}>{score}</strong> / 40점
        {result && <span ref={gain} className={`bowl-gain ${result.points ? '' : 'is-zero'}`} aria-hidden="true">+{result.points}</span>}
      </p>
    </header>
    <div className={`bowl-game-view ${view === 'top' ? 'is-top-view' : ''}`}>
      <button className="lane-view-toggle" type="button" aria-pressed={view === 'top'} onClick={() => { track('view_change', { view: view === 'top' ? 'perspective' : 'top' }); setView(view === 'top' ? 'perspective' : 'top'); }}>{view === 'top' ? '사선 시점으로 보기' : '위에서 평면으로 보기'}</button>
      <PerspectiveLane view={view} pins={pins} diameter={visualDiameter} startX={startX} arrowY={problem.arrow_y ?? 24.8} aim={aim} result={result} elapsed={elapsed} onAim={phase === 'aim' && !error ? setAim : undefined} />
    </div>
    <div className="bowl-controls">
      <label htmlFor="bowl-aim">공의 X좌표 <strong>{aim}cm</strong></label>
      <input id="bowl-aim" type="range" min="0" max="105" step="1" value={aim} aria-valuetext={`${aim}cm`} aria-describedby="bowl-aim-help" disabled={phase !== 'aim' || Boolean(error)} onChange={e => setAim(Number(e.target.value))} />
      <div id="bowl-aim-help" className="bowl-directions"><span>0cm 왼쪽</span><span>선택한 위치에서 직진</span><span>105cm 오른쪽</span></div>
      <p className={`bowl-feedback ${phase === 'result' ? 'has-result' : ''}`} role="status">{phase === 'result' && result ? resultText(result) : phase === 'rolling' ? '공이 굴러가고 있어요…' : '레인을 좌우로 드래그해 공을 옮겨 보세요. 점선은 공의 직진 경로예요.'}</p>
      <div className="bowl-actions">
        <button disabled={phase !== 'aim' || Boolean(error) || aim === 0} onClick={() => setAim(aim - 1)} aria-label="왼쪽으로 1cm"><svg className="bowl-step-arrow" viewBox="0 0 24 16" aria-hidden="true"><path d="M21 8H3M9 2L3 8L9 14" /></svg>−1cm</button>
        {phase === 'result' ? <button onClick={next}>{turn === 3 ? '볼링 결과 보기' : '다음 투구 →'}</button> : <button onClick={roll} disabled={phase !== 'aim'}>{phase === 'rolling' ? '공이 굴러갑니다…' : error ? '같은 투구 다시 확인' : '공 굴리기!'}</button>}
        <button disabled={phase !== 'aim' || Boolean(error) || aim === 105} onClick={() => setAim(aim + 1)} aria-label="오른쪽으로 1cm"><svg className="bowl-step-arrow" viewBox="0 0 24 16" aria-hidden="true"><path d="M3 8H21M15 2L21 8L15 14" /></svg>+1cm</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
    <details className="pin-coordinates" key={turn}><summary>조준하는 법 · 핀 좌표</summary><p>레인을 좌우로 드래그하거나 공의 X좌표를 1cm씩 옮겨 출발 위치를 정하세요. 충돌 전까지 X좌표를 유지하며 앞으로 굴러가요. 격자는 10cm 간격이에요.</p><p>공의 가장자리가 레인 밖에 있으면 거터, 0점이에요.</p><p>공 지름 {playDiameter.toFixed(1)}cm · 핀 지름 {problem.pin_diameter ?? 12}cm</p><p>게임에서는 1단계 공(지름 {problem.ball_diameter}cm)을 조금 줄여서 굴려요.</p><div>{pins.map(pin => <span key={pin.id}>{pin.id}번 ({pin.x}, {pin.y})</span>)}</div><p>좌표는 (x, y)예요. 왼쪽 아래가 원점이고, y는 앞쪽 거리예요.</p></details>
  </div>;
}
