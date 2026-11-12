import { useCallback, useEffect, useRef, useState } from 'react';
import Court from './Court';
import { simulateShot, impactPoints, height, rounds as defaultRounds } from './physics';
import { contactLog, milli } from './contactLog';
import { request } from './api';
import { prepareGame } from './prepareGame';
import { fromVertex, snapVertex } from './vertex';
import ShotControls from './ShotControls';
import { aimError } from './aimValidation';
import { releaseTime } from './shooter';
import { playScoreJuice } from './scoreJuice';

// 점수판은 0150처럼 네 자리로 채워 쓴다. 굴러가는 동안에도 자릿수가 변하지 않도록
// 같은 표기를 scoreJuice에 넘긴다.
const pad4 = value => String(value).padStart(4, '0');
// 쉘의 단풍이 버디에게 보내는 신호. 기록과 무관하고, 쉘이 없으면 아무 일도 안 한다.
const buddy = (mood, why) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'buddy', round: 3, mood, why }, location.origin);
};
// 쉘의 행동 기록 큐(shared/track.js)로 보낸다. 채점과 무관하고, 쉘이 없으면 아무 일도 안 한다.
const track = (event, data) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'track', round: 3, event, data }, location.origin);
};

// 수비수와 천장은 솔버에서 둘 다 kind:'wall'이다. physics.js는 서버와 공유하므로
// 건드리지 않고, 접촉 높이로만 가른다. 천장 장애물의 아랫면은 7 이상이다.
function failCause(outcome, level, a, b) {
  const wall = outcome.contacts?.find(hit => hit.kind === 'wall');
  if (wall) return wall.y < 6 ? 'defender' : 'ceiling';
  if (outcome.rimHit || outcome.bank) return 'rim';
  // 멈춘 자리(outcome.end)로 가르면 골대 밑으로 지나간 공도 long이 된다. 골대 x에서의 높이로 가른다.
  return height(level.x, a, b) < level.y ? 'short' : 'long';
}


const fresh = () => ({ round: 0, attempts: 0, points: 0, goals: 0, phase: 'aim', history: [], shots: [[], [], []], results: [], roundPoints: [], ball: null, contacts: [], message: '꼭짓점을 옮겨 수비수 너머로! p는 좌우 위치, q는 최고 높이예요.', id: crypto.randomUUID() });
const formatDuration = ms => { const seconds = Math.round(ms / 1000); return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`; };

function Leaderboard({ refresh }) {
  const [period, setPeriod] = useState('all');
  const [state, setState] = useState({ loading: true, entries: [] });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, entries: [] });
    request(`/rankings?period=${period}&limit=8`, { signal: controller.signal })
      .then(data => setState({ entries: data.entries }))
      .catch(error => { if (!controller.signal.aborted) setState({ entries: [], error: error.message }); });
    return () => controller.abort();
  }, [period, refresh, retry]);
  return <aside className="ranking board" aria-labelledby="ranking-title">
    <div className="board-bolts" /><p className="eyebrow">THE HONOR BOARD</p>
    <h2 id="ranking-title">오늘의 슛,<br /><em>학교의 기록.</em></h2>
    <div className="ranking-tabs" aria-label="랭킹 기간">{[['all', '전체 기록'], ['week', '최근 7일']].map(([key, title]) => <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{title}</button>)}</div>
    <div className="rank-heading"><span>선수 / 순위</span><span>POINTS</span></div>
    <div className="rank-list" aria-live="polite">
      {state.loading ? <p className="rank-empty">기록을 불러오는 중...</p> : state.error ? <div className="rank-empty"><p>기록실에 연결할 수 없어요.</p><button className="text-button" onClick={() => setRetry(v => v + 1)}>다시 연결하기 ↗</button></div> : !state.entries.length ? <p className="rank-empty">아직 등록된 기록이 없어요.<br />첫 번째 주인공이 되어보세요.</p> : state.entries.map(entry => <div className="rank-row" key={entry.id}><span className="rank-number">{String(entry.rank).padStart(2, '0')}</span><div><strong>{entry.nickname}</strong><small>{entry.goals} GOALS · {entry.grade}</small></div><b>{entry.points.toLocaleString()}</b></div>)}
    </div>
    <p className="ranking-note">한 경기의 기록이 순위에 반영됩니다.<br />동점은 성공 골 수, 먼저 등록한 순서로 결정해요.</p>
    <div className="pennant"><span>MATH CLUB</span><strong>MC</strong><span>PLAY SMART. AIM HIGH.</span></div>
  </aside>;
}

export default function App() {
  const [game, setGame] = useState(fresh);
  const [rounds, setRounds] = useState(defaultRounds);
  const [prepared, setPrepared] = useState(null);
  const courtReady = prepared?.localId === game.id;
  const [courtError, setCourtError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setPrepared(null); setCourtError('');
    const timeout = setTimeout(() => { controller.abort(); setCourtError('경기를 준비하지 못했어요. 연결을 확인하고 다시 불러와 주세요.'); }, 15000);
    prepareGame(request, window.location.search, game.id, controller.signal).then(result => {
      if (controller.signal.aborted || !result) return;
      const { levels, seed } = result;
      setRounds(levels.map(level => ({...level, obstacles: level.obstacles.map(box => ({...box, top: box.top ?? Infinity}))})));
      setPrepared({ localId: game.id, seed });
    }).catch(() => { if (!controller.signal.aborted) setCourtError('경기를 준비하지 못했어요. 연결과 챌린지를 확인하고 다시 불러와 주세요.'); }).finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [game.id]);
  const [p, setP] = useState('1.5'), [q, setQ] = useState('2.8');
  const { a, b } = fromVertex(+p, +q);
  // 첫 진입에는 규칙 설명 화면을 먼저 보여준다. 버튼을 누르면 코트로 들어간다.
  const [started, setStarted] = useState(false);
  const [panel, setPanel] = useState(null);
  const panelRef = useRef(null);
  const [grid, setGrid] = useState(true), [nickname, setNickname] = useState('도전자');
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(null), [saveError, setSaveError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const animation = useRef(0), locked = useRef(false), saveLock = useRef(false);
  const scoreboard = useRef(null), pointsText = useRef(null), gain = useRef(null), juice = useRef(null);
  const courtClock = useRef(performance.now()), startedAt = useRef(Date.now());
  useEffect(() => { courtClock.current = performance.now(); }, [game.round, courtReady]);
  const level = rounds[game.round];
  // 생각 시간: 조준할 수 있게 된 시점(코트가 뜨거나 직전 슛이 끝난 때)부터 슛까지.
  const aimSince = useRef(0);
  useEffect(() => { if (game.phase === 'aim' && started && courtReady) aimSince.current = performance.now(); }, [game.phase, game.round, started, courtReady]);
  useEffect(() => {
    if (!started || !courtReady) return;
    track('level_shown', { round: game.round, hoop_x: level.x, hoop_y: level.y, obstacles: level.obstacles.length, defenders: level.defenders?.length ?? 0 });
  }, [game.round, started, courtReady]);
  // 꼭짓점을 옮긴 과정. 드래그 중 값마다 남기지 않고 300ms 멈췄을 때의 값만 남긴다.
  useEffect(() => {
    if (!started || game.phase !== 'aim') return;
    const id = setTimeout(() => track('param_change', { round: game.round, p: +p, q: +q }), 300);
    return () => clearTimeout(id);
  }, [p, q]);
  const inputError = aimError(p, q);
  const valid = started && courtReady && !inputError;
  useEffect(() => {
    // 설명 화면에서는 다이얼로그가 아직 없다. ref가 비어 있어도 안전하게 넘어간다.
    if (panel) panelRef.current?.showModal();
    else panelRef.current?.close();
  }, [panel]);
  useEffect(() => () => { cancelAnimationFrame(animation.current); juice.current?.kill(); }, []);

  const shoot = useCallback(() => {
    if (panel || locked.current || game.phase !== 'aim' || !valid) return;
    if (window.matchMedia('(max-width: 600px), (pointer: coarse) and (max-width: 950px) and (orientation: landscape)').matches) {
      document.activeElement?.blur();
      document.querySelector('.court-wrap')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    locked.current = true;
    const start = performance.now();
    const startTime = (start - courtClock.current) / 1000 + releaseTime;
    const outcome = simulateShot(+a, +b, level, true, startTime), attempt = game.attempts + 1;
    const shot = { a: +a, b: +b, ...outcome };
    track('shot', { round: game.round, attempt, p: +p, q: +q, a: +a, b: +b, start_time: milli(startTime), think_ms: Math.round(start - aimSince.current) });
    track('shot_result', { round: game.round, attempt, success: outcome.success, perfect: outcome.perfect, bank: outcome.bank,
      rim_hit: outcome.rimHit, deflected: outcome.deflected, contacts: contactLog(outcome.contacts, level) });
    const shots = game.shots.map((items, i) => i === game.round ? [...items, { a: +a, b: +b, start_time: startTime }] : items);
    setGame(g => ({ ...g, phase: 'flying', attempts: attempt, shots, contacts: impactPoints(outcome.contacts), message: '공이 날아갑니다. 포물선을 따라가 보세요!' }));
    buddy('watch');
    const frames = outcome.frames;
    const windup = releaseTime * 1000;
    const duration = frames.at(-1).t * 1000 + windup;
    function frame(now) {
      const elapsed = Math.min(duration, now - start);
      const flightTime = Math.max(0, elapsed - windup);
      const ball = { ...frames[Math.min(frames.length - 1, Math.floor(flightTime / 1000 * 120))], shotTime: elapsed / 1000, held: elapsed < windup };
      if (elapsed < duration) { setGame(g => ({ ...g, ball })); animation.current = requestAnimationFrame(frame); return; }
      const done = outcome.success || attempt === 3;
      const base = (4 - attempt) * 100;
      // 수비수나 장애물에 맞고 들어간 공도 득점이지만, 조준한 대로 들어간 건 아니라 절반이다.
      const bonus = !outcome.success ? 0 : outcome.deflected ? base / 2 : base + (outcome.perfect ? 50 : 0);
      setGame(g => ({ ...g, phase: done ? 'round-end' : 'aim', points: g.points + bonus, goals: g.goals + Number(outcome.success), ball: done ? ball : null, history: outcome.success ? g.history : [...g.history, shot], results: done ? [...g.results, outcome.success] : g.results, roundPoints: done ? [...g.roundPoints, bonus] : g.roundPoints, message: outcome.success ? outcome.deflected ? `맞고 들어갔어요! +${bonus}점. 조준대로 들어가면 ${base}점이에요.` : `${outcome.perfect ? '퍼펙트 스위시!' : outcome.bank ? '뱅크 슛 성공!' : '슛 성공!'} +${bonus}점. 멋진 포물선이에요.` : `${outcome.reason} ${done ? '이번 라운드가 끝났어요.' : `남은 기회 ${3 - attempt}번.`}` }));
      if (outcome.success) buddy(outcome.perfect ? 'perfect' : 'cheer');
      else buddy('fail', failCause(outcome, level, +a, +b));
      // 실패는 기회가 남아 있어 득점 이벤트가 아니다. 들어간 순간에만 점수판을 굴린다.
      if (bonus) {
        if (gain.current) gain.current.textContent = `+${bonus}`;
        juice.current?.kill();
        juice.current = playScoreJuice({ board: scoreboard.current, score: pointsText.current,
          gain: gain.current, from: game.points, to: game.points + bonus, format: pad4 });
      }
      locked.current = false;
    }
    animation.current = requestAnimationFrame(frame);
  }, [a, b, game, level, valid, panel]);

  useEffect(() => { if (game.phase === 'aim' && courtReady) buddy(game.attempts === 2 ? 'last' : 'aim'); }, [game.phase, game.attempts, game.round, courtReady]);
  useEffect(() => {
    const key = event => { if (game.phase === 'aim' && !panel && valid && event.code === 'Space' && !event.repeat && !['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'A'].includes(event.target.tagName)) { event.preventDefault(); shoot(); } };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [shoot, game.phase, panel, valid]);

  function restart() {
    setPrepared(null); setCourtError('');
    cancelAnimationFrame(animation.current); locked.current = false;
    // 굴러가던 타임라인이 초기화된 점수판 위에 옛 점수를 덮어쓰지 않게 먼저 끊는다.
    juice.current?.kill(); juice.current = null;
    startedAt.current = Date.now(); setGame(fresh()); setP('1.5'); setQ('2.8'); setSaved(null); setSaveError('');
  }
  function next() {
    if (!courtReady || game.phase !== 'round-end') return;
    setP('1.5'); setQ('2.8');
    if (game.round === 2) setGame(g => ({ ...g, phase: 'complete', durationMs: Date.now() - startedAt.current }));
    else setGame(g => ({ ...g, round: g.round + 1, attempts: 0, history: [], ball: null, phase: 'aim', message: '새로운 코트, 새로운 도전. 수비수와 천장 사이의 길을 찾아보세요.' }));
  }
  async function save(event) {
    event.preventDefault();
    if (!courtReady || game.phase !== 'complete' || saveLock.current || saved || !nickname.trim()) return;
    saveLock.current = true; setSaving(true); setSaveError('');
    try {
      const data = await request('/games', { method: 'POST', body: JSON.stringify({ submission_id: prepared.seed, randomized: true, nickname: nickname.trim(), rounds: game.shots }) });
      window.parent.postMessage({ type: 'round-complete', round: 3, recordId: data.id, proof: prepared.seed, advance: true }, window.location.origin);
      setSaved(data); setRefresh(v => v + 1);
    } catch (error) { setSaveError(error.message); }
    finally { setSaving(false); saveLock.current = false; }
  }

  const preparationStatus = !courtReady && <p role="status">{courtError || '경기를 준비하고 있어요...'}{courtError && <button className="primary" onClick={restart}>다시 불러오기</button>}</p>;

  if (!started) return <main className="guide-screen basketball-guide"><div className="guide-stage"><h1>체육관 농구</h1><section className="game-guide"><h2>* 체육관 농구 규칙 *</h2><p><b>① p · q 입력</b><br />p는 좌우 위치, q는 최고 높이예요.</p><p><b>② 수비수 위 · 천장 아래로 조준</b><br />코트를 터치해도 꼭짓점이 옮겨져요.</p><p><b>③ 슛! 구간마다 기회 3번</b><br />빨리 넣을수록 점수가 높아요.</p></section>{preparationStatus}<button className="primary" disabled={!courtReady} onClick={() => { if (!courtReady) return; startedAt.current = Date.now(); setStarted(true); }}>이해했어요 · 농구 시작 →</button></div></main>;

  if (game.phase === 'complete') return <main className="gym-shell result-page"><section className="result board"><p className="eyebrow">ROUND 03 COMPLETE</p><div className="result-score"><h2>{game.points}점<small> / 1050</small></h2></div><p>{game.roundPoints.map((points, i) => `${i + 1}구간 ${points}점`).join(' · ')}</p><p>{formatDuration(game.durationMs ?? 0)}</p><p>3라운드 농구 완료!</p><button className="primary" disabled={saving || !courtReady} onClick={save}>{saving ? '기록 저장 중...' : '다음'}</button><p>버튼을 누르면 기록을 저장하고 다음 화면으로 이동해요.</p><p className="error" role="alert">{saveError}</p></section></main>;

  return <div className="gym-shell">
    <header className="game-toolbar"><div><span className="eyebrow">BASKETBALL CHALLENGE</span><h1>포물선 코트</h1></div><nav aria-label="게임 메뉴"><button onClick={() => setPanel('help')}>조작 방법 ?</button></nav></header>
    <main>
      {!courtReady && <p role="status">{courtError || '새 코트를 준비하고 있어요...'}{courtError && <button onClick={restart}>다시 불러오기</button>}</p>}
      <div className="arena-layout"><section className="game-board board" aria-label="이차함수 농구 게임">
        <div className="scoreboard" ref={scoreboard}><div className="home-label">HOME COURT<small>PARABOLA CLUB</small></div><div><small>ROUND</small><strong>{String(game.round + 1).padStart(2, '0')}<span> / 03</span></strong></div><div><small>CHANCES</small><strong className="chances" aria-label={`남은 기회 ${3 - game.attempts}번`}>{[0, 1, 2].map(i => <i key={i} className={i < game.attempts ? 'used' : ''} />)}</strong></div><div><small>GOALS</small><strong>{String(game.goals).padStart(2, '0')}</strong></div><div className="points" aria-label={`현재 점수 ${game.points}점`}><small>POINTS</small><strong ref={pointsText}>{pad4(game.points)}</strong><span className="points-gain" ref={gain} aria-hidden="true" /></div></div>
        <div className="mission"><div><span className="round-badge">0{game.round + 1}</span><div><h2>{level.name}</h2><p>골대 ({level.x}, {level.y}) · 궤적은 x={level.preview}까지 공개</p></div></div></div>
        <div className="court-wrap"><div className="court-label"><span><i /> LIVE PRACTICE</span><button aria-pressed={grid} onClick={() => setGrid(v => !v)}>좌표 {grid ? 'ON' : 'OFF'}</button></div><Court clock={courtClock} level={level} a={+a} b={+b} valid={valid} ball={game.ball} contacts={game.contacts} history={game.history} grid={grid} onAim={game.phase === 'aim' && courtReady ? (x, y) => { const v = snapVertex(x, y); setP(v.p); setQ(v.q); } : undefined} /></div>
        {game.phase === 'round-end' && <div className="round-advance"><strong>{game.round + 1}라운드 종료!</strong><button className="next-round" autoFocus onClick={next}>{game.round === 2 ? '최종 결과 보기' : '다음 라운드로'} →</button></div>}
        <div className={`message ${game.results[game.round] ? 'success' : ''}`} role="status"><span>COACH /</span>{game.message}</div>
        {game.phase === 'round-end' ? null : <><ShotControls p={p} q={q} setP={setP} setQ={setQ} a={a} valid={valid} phase={game.phase} shoot={shoot} /></>}
        <details className="obstacle-details"><summary>수비수 · 천장 정보</summary>{(level.defenders || []).map((defender, i) => <p key={`defender-${i}`}>수비수 {i + 1} · 키 {defender.height} · 좌우 이동 및 점프 블록</p>)}{level.obstacles.map((box, i) => <p key={i}>{box.bottom === 0 ? '수비수' : '천장'} · x={box.x}~{box.x + box.width} · {box.bottom === 0 ? `높이 ${box.top}` : `아랫면 ${box.bottom}`}</p>)}</details>
      </section></div>
    </main>
    <dialog ref={panelRef} className="game-dialog" onCancel={() => setPanel(null)} onClose={() => setPanel(null)} aria-label={panel === 'ranking' ? '게임 랭킹' : '조작 방법'}><button className="dialog-close" onClick={() => setPanel(null)} autoFocus>닫기 ×</button>{panel === 'ranking' ? <Leaderboard refresh={refresh} /> : <section className="help-panel"><p className="eyebrow">HOW TO PLAY</p><h2>꼭짓점을 옮겨 골을 넣으세요.</h2><p><b>p · 좌우 위치</b><br />공이 가장 높이 올라가는 지점을 좌우로 옮깁니다.</p><p><b>q · 최고 높이</b><br />수비수 위로, 천장 아래로 지나도록 높이를 조절합니다.</p><p>y = a(x − p)² + q<br />출발점 (0, 2)을 유지하도록 a = (2 − q) / p²가 자동 계산됩니다. 표시된 a는 반올림값이고 실제 판정은 원래 정밀도를 사용합니다.</p><p>코트를 터치하거나 드래그하면 꼭짓점이 그 자리로 옮겨져요.</p><p>슛 버튼 또는 Space로 던지세요. 각 구간마다 기회는 3번. 실패한 궤적을 보고 다시 조절하세요.</p><p>첫 슛 300점 · 두 번째 200점 · 세 번째 100점. 정중앙 득점 +50점. 수비수나 천장에 맞고 들어가면 절반만 받아요. 3골과 900점 이상이면 S등급!</p></section>}</dialog>
  </div>;
}
