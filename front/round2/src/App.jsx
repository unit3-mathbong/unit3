import { useEffect, useRef, useState } from 'react';
import { studentsAt, collision } from './obstacles';
import gsap from 'gsap';
import { playScoreJuice, revealSteps } from './scoreJuice';

// This app is served as static files during local development, so no bundler
// environment object is available in the browser.
const API_URL = '/round2';
const MAX_ANSWER_DIGITS = 3;
// 쉘의 단풍이 버디에게 보내는 신호. 기록과 무관하고, 쉘이 없으면 아무 일도 안 한다.
const buddy = (mood, why) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'buddy', round: 2, mood, why }, location.origin);
};
// 쉘의 행동 기록 큐(shared/track.js)로 보낸다. 채점과 무관하고, 쉘이 없으면 아무 일도 안 한다.
const track = (event, data) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'track', round: 2, event, data }, location.origin);
};
const isMobilePlay = () => window.matchMedia('(max-width: 600px), (pointer: coarse) and (max-width: 950px) and (orientation: landscape)').matches;
function randomProblems() {
  const tiers = [
    [[3,4,5],[6,8,10],[5,12,13]],
    [[9,12,15],[8,15,17],[12,16,20]],
    [[7,24,25],[20,21,29],[12,35,37],[9,40,41]],
  ];
  return tiers.map((tier, i) => {
    let [a,b,answer] = tier[Math.floor(Math.random() * tier.length)];
    if (Math.random() < .5) [a,b] = [b,a];
    return {a,b,answer,level:['WARM-UP','CHALLENGE','ALL-STAR'][i],squareA:a*a,squareB:b*b,hint:`${a} × ${a} = ${a*a}, ${b} × ${b} = ${b*b}이에요.`};
  });
}

const demoRankings = [{ nickname: '수학홈런왕', score: 30, completion_time_seconds: 42 }, { nickname: '야구천재', score: 30, completion_time_seconds: 58 }, { nickname: '피타고라스', score: 20, completion_time_seconds: 35 }];

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Number(totalSeconds) || 0);
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}

function BallIcon() { return <span className="baseball" aria-hidden="true">●</span>; }

function EasyPythagoras({ a = 3, b = 4 }) {
  const [open, setOpen] = useState(false);
  return <section className="easy-pythagoras">
    <button type="button" className="hint-button" aria-expanded={open} onClick={() => {
      setOpen(!open);
      if (!open) buddy('aim', 'square');
    }}>{open ? '쉬운 설명 접기' : '좀 더 쉽게 보기 · ²가 뭐예요?'}</button>
    {open && <div className="hint-box">
      <p><b>²는 같은 수를 두 번 곱한다는 뜻이에요.</b><br />{a}² = {a} × {a} = {a * a}</p>
      <p>a² + b² = c²<br /><b>a × a + b × b = c × c</b></p>
      <p>a는 가로, b는 세로, c는 대각선 길이예요.<br />곱하기를 키보드로 쓰면 a*a + b*b = c*c예요.</p>
      <p>이번에는 {a} × {a} + {b} × {b} = {a * a + b * b}!<br />어떤 수를 자기 자신과 곱하면 이 값이 될까요?</p>
      <p>예를 들어 3 × 3 + 4 × 4 = 25이고,<br />5 × 5 = 25이므로 대각선은 5예요.</p>
    </div>}
  </section>;
}

function PixelPlayer({ role, color }) {
  return <div className={`pixel-person ${color}`} aria-hidden="true">
    <i className="cap" /><i className="head" /><i className="body" /><i className="arm arm-left" /><i className="arm arm-right" /><i className="leg leg-left" /><i className="leg leg-right" />
    <span>{role}</span>
  </div>;
}

const tutorialSteps = [
  { title: '1. 가장 짧은 길을 찾아요', text: '내야수에서 1루수까지 바로 던지는 대각선 길이가 오늘 찾을 답이에요.', visual: 'route' },
  { title: '2. 가로와 세로를 제곱해요', text: '가로 x 가로, 세로 x 세로를 먼저 계산해요. 3²는 3 x 3이에요.', visual: 'square' },
  { title: '3. 더한 값으로 송구 거리를 확인해요', text: '9와 16을 더하면 25예요. 이 문제의 대각선 송구 거리는 5 m예요.', visual: 'answer' },
  { title: '4. 이제 직접 던져볼까요?', text: '지도에서 가로와 세로를 확인하고, 대각선 송구 거리를 입력하면 돼요.', visual: 'play' },
];

function TutorialVideo({ onFinish }) {
  const [step, setStep] = useState(0);
  const current = tutorialSteps[step];
  const next = () => step === tutorialSteps.length - 1 ? onFinish() : setStep((value) => value + 1);
  return <main className="page tutorial-page"><section className="tutorial-shell"><div className="video-top"><span><i /> 연습 문제 영상</span><button onClick={onFinish}>건너뛰기 <b>→</b></button></div><div className={`tutorial-screen ${current.visual}`}><div className="film-grain" />{current.visual === 'route' && <><div className="tutorial-characters"><PixelPlayer role="내야수" color="yellow" /><PixelPlayer role="1루수" color="red" /></div><div className="tutorial-route route-a" /><div className="tutorial-route route-b" /><div className="tutorial-route route-c" /><div className="video-equation">대각선 = 가장 짧은 송구 길</div></>}{current.visual === 'square' && <div className="square-lesson"><div className="number-tile"><b>3</b><span>x 3</span><strong>9</strong></div><i>+</i><div className="number-tile"><b>4</b><span>x 4</span><strong>16</strong></div><p>같은 수를 한 번 더 곱해요</p></div>}{current.visual === 'answer' && <div className="answer-lesson"><div><b>9 + 16</b><span>= 25</span></div><i>→</i><div><b>대각선</b><span>= <strong>5 m</strong></span></div><p>대각선 송구 거리를 확인해요!</p></div>}{current.visual === 'play' && <div className="play-lesson"><div className="play-map"><i className="play-horizontal" /><i className="play-vertical" /><i className="play-diagonal" /><b>?</b></div><div className="play-input">송구 거리 <strong>?</strong> m</div><p>지도를 보고 답을 입력해요</p></div>}<span className="video-badge">SM COACH</span></div><div className="tutorial-copy"><span>{String(step + 1).padStart(2, '0')} / {String(tutorialSteps.length).padStart(2, '0')}</span><h2>{current.title}</h2><p>{current.text}</p></div><div className="tutorial-controls"><div className="timeline">{tutorialSteps.map((_, index) => <i key={index} className={index <= step ? 'active' : ''} />)}</div><button className="pixel-button primary" onClick={next}>{step === tutorialSteps.length - 1 ? '게임 시작하기' : '다음 설명'} <span>→</span></button></div></section></main>;
}

// Coordinates share the background's 1200:896 aspect ratio (520:388.27).
const FIELD_HEIGHT = 520 * 896 / 1200;
// 길이가 아니라 가로:세로 비율로 세로 길이를 정한다. 1:1 → 1:2면 2배가 아니라 1.7배,
// 1:2보다 극단적인 비율은 덜 늘린다.
const RATIO_POWER = Math.log(1.5) / Math.log(2), FAR_POWER = .2;
function legScale(a, b) {
  const L = Math.abs(Math.log(b / a)), near = Math.min(L, Math.LN2);
  return Math.exp(Math.sign(b - a) * (RATIO_POWER * near + FAR_POWER * (L - near)));
}
// 가장 세로로 긴 문제(9:40)일 때 나는 원래 그림의 자리에 선다. 다른 문제는 주자 쪽으로 다가온다.
const MAX_LEG = legScale(9, 40);
const depthScale = (y) => .55 + .55 * Math.max(0, Math.min(1, (y - 145) / 220));
const pinStyle = ({ x, y }) => ({
  left: `${x / 520 * 100}%`, top: `${y / FIELD_HEIGHT * 100}%`,
  transform: `translate(-50%, -100%) scale(${depthScale(y)})`,
});

const THROW_SECONDS = 1.6;

// 송구 한 프레임의 좌표를 전부 여기서 만든다. 첫 렌더와 매 프레임이 같은 식을 쓴다.
export function throwFrame(value, { start, landing, end, runner, isOut, topView, groundPoint }) {
  const t = Math.max(0, Math.min((value - .18) / .7, 1));
  const point = (p) => { const ground = groundPoint ? groundPoint(p) : {x: start.x + (landing.x - start.x) * p, y: start.y + (landing.y - start.y) * p}; return {x: ground.x, y: ground.y - (topView ? 0 : 20 * depthScale(ground.y))}; };
  // A safe runner reaches the base before the ball; an out runner stops short.
  const runnerProgress = isOut ? Math.min(value, .88) : Math.min(value / .62, 1);
  const swing = Math.sin(runnerProgress * 50);
  return {
    t, flight: point(t), ground: start.y + (landing.y - start.y) * t,
    scale: topView ? .65 : depthScale(start.y + (landing.y - start.y) * t) * .65,
    trail: [3, 2, 1].map((n) => point(Math.max(0, t - n * .045))),
    runner: `translate(${runner.x + (end.x - 10 - runner.x) * runnerProgress} ${runner.y + (end.y - runner.y) * runnerProgress}) scale(${topView ? .65 : depthScale(runner.y + (end.y - runner.y) * runnerProgress)}) translate(0 ${-24 - (runnerProgress < 1 ? Math.abs(swing) * 3 : 0)})`,
    legs: `M0 -4 L0 12 M-10 ${runnerProgress === 1 ? -12 : 2} L0 0 L10 ${runnerProgress === 1 ? -12 : swing * 7} M0 12 L-8 ${22 + swing * 5} M0 12 L8 ${22 - swing * 5}`,
  };
}

function ThrowAnimation(props) {
  const { start, landing, end, runner, isOut, topView } = props;
  const shadow = useRef(null), ball = useRef(null), body = useRef(null), legs = useRef(null);
  const trail = useRef([]);
  const progress = useRef(0);
  // 포구 링은 CSS 애니메이션이 마운트 시점에 돌기 때문에, 도착한 뒤에 붙여야 한다.
  const [caught, setCaught] = useState(false);
  const frameAt = (value) => throwFrame(Math.min(value, props.hit?.progress ?? 1), props);
  // 타임라인은 ref에만 쓴다. 매 프레임 setState하면 이 SVG 전체가 다시 만들어진다.
  useEffect(() => {
    const paint = (value) => {
      const frame = frameAt(value);
      shadow.current?.setAttribute('cx', frame.flight.x);
      shadow.current?.setAttribute('cy', frame.ground + 8);
      shadow.current?.setAttribute('rx', 13 * frame.scale);
      trail.current.forEach((node, index) => {
        if (!node) return;
        node.setAttribute('cx', frame.trail[index].x);
        node.setAttribute('cy', frame.trail[index].y);
        node.setAttribute('opacity', frame.t < 1 ? .4 - (3 - index) * .08 : 0);
      });
      ball.current?.setAttribute('transform', `translate(${frame.flight.x} ${frame.flight.y}) scale(${frame.scale}) rotate(${frame.t * 1080})`);
      body.current?.setAttribute('transform', frame.runner);
      legs.current?.setAttribute('d', frame.legs);
      progress.current = value;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(1);
      if (isOut) setCaught(true);
      return;
    }
    // 시점을 토글해 좌표가 바뀌면 끝난 송구를 그 자리에 다시 그린다.
    if (progress.current >= 1) { paint(1); return; }
    const flight = { value: progress.current };
    const tween = gsap.to(flight, {
      value: 1, duration: THROW_SECONDS * (1 - progress.current), ease: 'none',
      onUpdate: () => paint(flight.value),
      onComplete: () => { paint(1); if (isOut) setCaught(true); },
    });
    return () => tween.kill();
  }, [topView, start.x, start.y, landing.x, landing.y, end.x, end.y, runner.x, runner.y, isOut]);
  // 리렌더(포구 링 등장) 때 JSX가 좌표를 되돌리지 않도록, 지금 그려진 프레임으로 시작한다.
  const initial = frameAt(progress.current);
  return <svg className="throw-layer" viewBox={`0 0 520 ${FIELD_HEIGHT}`} aria-hidden="true">
    <ellipse ref={shadow} cx={initial.flight.x} cy={initial.ground + 8} rx={13 * initial.scale} ry="5" fill="#193d57" opacity=".22" />
    {[3, 2, 1].map((n, index) => <circle key={n} ref={node => { trail.current[index] = node; }}
      cx={initial.trail[index].x} cy={initial.trail[index].y} r={12 - n * 2} fill="#fffbea"
      opacity={initial.t < 1 ? .4 - n * .08 : 0} />)}
    <g ref={ball} className="flying-baseball" transform={`translate(${initial.flight.x} ${initial.flight.y}) scale(${initial.scale}) rotate(${initial.t * 1080})`}>
      <circle r="13" fill="#fffbea" stroke="#193d57" strokeWidth="2" />
      <path d="M-6 -11 Q5 0 -6 11 M6 -11 Q-5 0 6 11" fill="none" stroke="#d54c40" strokeWidth="2.5" strokeDasharray="3 2" />
      <circle cx="-4" cy="-5" r="3" fill="#fff" />
    </g>
    {caught && <circle className="catch-ring" cx={initial.flight.x} cy={initial.flight.y} r="14" fill="none" stroke="#fffbea" strokeWidth="4" />}
    <g ref={body} className={`base-runner ${isOut ? 'runner-out' : 'runner-safe'}`} transform={initial.runner}>
      <circle cy="-12" r="7" fill="#f3be8d" stroke="#193d57" strokeWidth="2" /><path d="M-8 -16Q0 -26 8 -16H12" fill="#ef8d38" stroke="#193d57" strokeWidth="2" />
      <path ref={legs} d={initial.legs} fill="none" stroke="#193d57" strokeWidth="5" />
      <path d="M0 -3 V10" stroke="#ef8d38" strokeWidth="8" />
    </g>
  </svg>;
}

function FieldMap({ problem, solved, flight, success, seed, round, clockStart }) {
  const [clock, setClock] = useState(0);
  useEffect(() => {
    let frame;
    const tick = () => { setClock((performance.now() - clockStart.current) / 1000); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [clockStart]);
  const [topView, setTopView] = useState(false);
  const reach = legScale(problem.a, problem.b) / MAX_LEG;
  // Both views use the same ground coordinates: me=(0,0), runner=(0,b), friend=(a,b).
  // 주자·친구는 늘 같은 자리에 있고, 나만 비율에 따라 주자 쪽으로 다가오거나 멀어진다.
  const project = (x, y) => {
    const near = (1 - y / problem.b) * reach; // 주자·친구 줄 = 0, 원래 나 자리 = 1
    if (topView) return {x: 100 + x / problem.a * 110, y: 110 + near * 220};
    return {x: 34 + 163 * near + x / problem.a * 373 * 1.6 / (1 + .6 * (1 - near)), y: 168 + 196 * near};
  };
  const start = project(0, 0), runner = project(0, problem.b), end = project(problem.a, problem.b);
  const corner = runner;
  // 직각 표시는 변 길이와 상관없이 화면에서 같은 크기로 그린다.
  const legLength = Math.hypot(start.x - corner.x, start.y - corner.y);
  const down = {x: (start.x - corner.x) / legLength * 18, y: (start.y - corner.y) / legLength * 18};
  const square = [{x: corner.x + down.x, y: corner.y + down.y}, {x: corner.x + down.x + 18, y: corner.y + down.y}, {x: corner.x + 18, y: corner.y}];
  const playerStyle = point => topView ? {...pinStyle(point), transform: 'translate(-50%, -100%) scale(.65)'} : pinStyle(point);
  const ratio = flight ? Math.min(1.35, flight.distance / problem.answer) : 0;
  const landing = { x: start.x + (end.x - start.x) * ratio, y: start.y + (end.y - start.y) * ratio };
  const diagonal = solved ? `${problem.answer} m` : '? m';
  // 채점과 같은 collision으로 송구 신호를 정한다. 입력값이 아니라 정답 거리로 계산해 정답을 떠볼 수 없게 한다.
  const hitAt = ms => collision(seed, round, ms, problem.answer, problem.answer);
  // ponytail: 250ms = 반응 여유값. 너무 쉽거나 어려우면 이 숫자만 조정.
  const signal = flight || solved ? '' : hitAt(clock * 1000) ? ' signal-wait' : hitAt(clock * 1000 + 250) ? ' signal-soon' : ' signal-go';
  return <section className={`field-map clean-field${topView ? ' top-view' : ''}`} aria-label="송구 거리를 찾는 야구장 지도">
    <div className="map-topline"><span>{topView ? 'PLAN VIEW' : 'LIVE FIELD'}</span><b>{flight && !solved ? '송구 중! 1루수에게 닿을까요?' : solved ? success ? 'OUT! 정확한 송구로 수비 성공!' : 'SAFE! 다음 수비를 준비해요' : '주자가 달려오기 전, 송구 작전을 세워요'}</b></div>
    <button className="baseball-view-toggle" aria-pressed={topView} disabled={flight !== null && !solved} onClick={() => setTopView(value => !value)}>{topView ? '기본으로 보기' : '평면으로 보기'}</button>
    <div className={`field-stage ${flight && !solved ? 'is-throwing' : ''}`}>
      <svg className="route-map" viewBox={`0 0 520 ${FIELD_HEIGHT}`} role="img" aria-label={`가로 ${problem.a} m, 세로 ${problem.b} m인 직각삼각형. 대각선 송구 거리는 ${solved ? `${problem.answer} m` : '아직 모릅니다'}.`}>
        <path className="route-line route-horizontal" d={`M${corner.x} ${corner.y} L${end.x} ${end.y}`} />
        <path className="route-line route-vertical" d={`M${start.x} ${start.y} L${corner.x} ${corner.y}`} />
        <path className={`route-line route-diagonal${solved ? ' is-solved' : ''}${signal}`} d={`M${start.x} ${start.y} L${end.x} ${end.y}`} />
        <path d={`M${square[0].x} ${square[0].y}L${square[1].x} ${square[1].y}L${square[2].x} ${square[2].y}`} fill="none" stroke="#193d57" strokeWidth="2" />
        <text className="route-label label-horizontal" x={(corner.x + end.x) / 2} y={corner.y - 14}>가로 {problem.a} m</text>
        <text className="route-label label-vertical" x={(start.x + runner.x) / 2 - 10} y={(start.y + runner.y) / 2} textAnchor="end">세로 {problem.b} m</text>
        <text className="route-label label-diagonal" x={(start.x + end.x) / 2 + 12} y={(start.y + end.y) / 2 - 8}>{diagonal} 대각선 송구</text>
      </svg>
      {!flight && <svg className="throw-layer" viewBox={`0 0 520 ${FIELD_HEIGHT}`} aria-hidden="true">
        <circle cx={start.x + 13} cy={start.y - 26} r="6" fill="#fffbea" stroke="#193d57" strokeWidth="2" />
        <g transform={`translate(${runner.x} ${runner.y}) scale(.6)`}><circle cy="-35" r="8" fill="#f3be8d" /><path d="M0 -26 V-10 M-10 -20 H10 M0 -10 L-8 0 M0 -10 L8 0" stroke="#193d57" strokeWidth="6" /><text y="20" textAnchor="middle" fontSize="18" fill="#193d57">주자</text></g>
      </svg>}
      {flight && <ThrowAnimation key={flight.id} start={start} landing={landing} end={end} runner={runner} topView={topView} groundPoint={p => project(problem.a * ratio * p, problem.b * ratio * p)} hit={flight.hit} isOut={flight.distance === problem.answer && !flight.hit} />}
      <svg className="student-layer" viewBox={`0 0 520 ${FIELD_HEIGHT}`} aria-hidden="true">
        {studentsAt(seed, round, flight ? flight.launchedMs / 1000 + Math.min(Math.max(0, clock - flight.launchedMs / 1000), flight.hit ? flight.hit.progress * 1.6 : 1.6) : clock).map((student, i) => {
          const point = project(student.x * problem.a, student.y * problem.b);
          const hit = flight?.hit?.student === i && clock >= flight.launchedMs / 1000 + flight.hit.progress * 1.6;
          return <g key={i} transform={`translate(${point.x} ${point.y}) scale(${topView ? .65 : depthScale(point.y)})`}>
            <ellipse cy="3" rx="12" ry="4" fill="#193d5733" />
            <circle cy="-35" r="7" fill="#f3be8d" stroke="#193d57" strokeWidth="2" />
            <path d="M-7 -42H7" stroke="#193d57" strokeWidth="5" />
            <path d={`M0 -26V-12M-12 ${-20 + Math.sin(clock * 12 + i) * 5}L0 -23L12 ${-20 - Math.sin(clock * 12 + i) * 5}M0 -12L-8 0M0 -12L8 0`} stroke="#193d57" strokeWidth="5" fill="none" />
            <path d="M0 -26V-13" stroke={['#4586c9','#8a65ad','#39a980'][i]} strokeWidth="10" />
            {hit && <text y="-52" textAnchor="middle" fill="#b33e32" fontSize="16" fontWeight="bold">공에 맞았어요!</text>}
          </g>;
        })}
      </svg>
      <div className={`player-pin player-you ${flight ? 'is-throwing-player' : ''}`} style={playerStyle(start)}><PixelPlayer role="내야수" color="yellow" /><b>나</b></div>
      <div className={`player-pin player-friend ${flight ? 'is-catching-player' : ''} ${solved && success ? 'catch-celebrate' : ''}`} style={playerStyle(end)}><PixelPlayer role="1루수" color="red" /><b>친구</b></div>
      {solved && <div className={`field-verdict ${success ? 'out' : 'safe'}`}>{flight?.hit ? '충돌!' : success ? 'OUT!' : 'SAFE!'}</div>}
    </div>
    <div className="map-legend"><span><i className="blue" />가로: 주자 ↔ 친구 {problem.a} m</span><span><i className="green" />세로: 나 ↔ 주자 {problem.b} m</span><span><i className="orange" />대각선 {diagonal}</span></div>
  </section>;
}

function RankingBoard({ rankings, loading }) {
  return <section className="ranking-board"><div className="ranking-heading"><span>★</span><div><small>SM BASEBALL CLUB</small><h3>명예의 전당</h3></div></div>
    {loading ? <p className="ranking-message">랭킹을 불러오는 중...</p> : <ol>{rankings.map((player, index) => <li key={`${player.nickname}-${index}`}><b>{index + 1}</b><span>{player.nickname}</span><strong>{player.score}점 · {formatDuration(player.completion_time_seconds)}</strong></li>)}</ol>}
    <p className="ranking-note">점수가 높을수록, 같은 점수면 풀이 시간이 짧을수록 높아요.</p>
  </section>;
}

/* screen/onScreenChange를 받으면 바깥(사이드바)에서도 화면을 옮길 수 있고, 없으면 혼자서도 동작한다. */
function App({ screen: controlledScreen, onScreenChange }) {
  const [problems, setProblems] = useState(randomProblems);
  const [localScreen, setLocalScreen] = useState('rules'); const screen = controlledScreen ?? localScreen;
  const [round, setRound] = useState(0); const [answer, setAnswer] = useState(''); const [success, setSuccess] = useState(null); const [score, setScore] = useState(0); const [showHint, setShowHint] = useState(false);
  const [nickname, setNickname] = useState(''); const [rankings, setRankings] = useState(demoRankings); const [rankingLoading, setRankingLoading] = useState(false); const [saved, setSaved] = useState(false); const [saveMessage, setSaveMessage] = useState(''); const [completionTime, setCompletionTime] = useState(0);
  const answerRef = useRef(null); const feedbackRef = useRef(null); const gameStartedAtRef = useRef(null);
  const headerRef = useRef(null); const scoreRef = useRef(null); const gainRef = useRef(null); const juice = useRef(null);
  const savedRecord = useRef(null);
  const verifiedGame = useRef(null), submittedAnswers = useRef([]);
  const launchTimes = useRef([]), clockStart = useRef(performance.now());
  const [seed, setSeed] = useState(0);
  const [ready, setReady] = useState(false);
  // 생각 시간: 문제가 뜬 시점부터 송구까지.
  const shownAt = useRef(0);
  useEffect(() => {
    if (screen !== 'game' || !ready || !problems[round]) return;
    shownAt.current = performance.now();
    track('problem_shown', { i: round, a: problems[round].a, b: problems[round].b, seed });
  }, [screen, ready, round]);
  // 답을 고쳐 쓰는 과정. 글자마다 남기지 않고 300ms 멈췄을 때의 값만 남긴다.
  useEffect(() => {
    if (!answer) return;
    const id = setTimeout(() => track('answer_edit', { i: round, value: answer }), 300);
    return () => clearTimeout(id);
  }, [answer]);
  const [loadError, setLoadError] = useState(false);
  const continueLock = useRef(false);
  const [continuing, setContinuing] = useState(false);
  useEffect(() => {
    const receive = event => {
      if (event.origin === location.origin && event.source === window.parent && event.data?.type === 'round-transition-error') setSaveMessage(String(event.data.message));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const [flight, setFlight] = useState(null);
  const throwLock = useRef(false);
  const flightTimer = useRef(null);
  useEffect(() => () => { clearTimeout(flightTimer.current); juice.current?.kill(); }, []);
  const continueToNext = async () => {
    if (continueLock.current) return;
    continueLock.current = true;
    setContinuing(true);
    try {
      if (!savedRecord.current) {
        const response = await fetch(`${API_URL}/api/games/finish`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ nickname: nickname.trim() || '도전자', game_id: verifiedGame.current, answers: submittedAnswers.current, launch_times: launchTimes.current }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : `기록 저장 오류 (${response.status})`);
        savedRecord.current = data.id;
        setSaved(true);
      }
      window.parent.postMessage({ type: 'round-complete', round: 2, recordId: savedRecord.current, proof: verifiedGame.current, advance: true }, window.location.origin);
    } catch (error) { setSaveMessage(`${error.message || '저장에 실패했어요.'} 다음 버튼을 다시 눌러 주세요.`); }
    finally { continueLock.current = false; setContinuing(false); }
  };
  const problem = problems[round];
  const go = (next) => { setLocalScreen(next); onScreenChange?.(next); };
  const check = () => {
    if (!ready || throwLock.current || success !== null || !answer || !Number.isSafeInteger(Number(answer)) || Number(answer) <= 0 || answer.length > MAX_ANSWER_DIGITS) return;
    throwLock.current = true;
    if (isMobilePlay()) {
      answerRef.current?.blur();
      document.querySelector('.field-map')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    submittedAnswers.current[round] = Number(answer);
    const launchedMs = Math.round(performance.now() - clockStart.current);
    launchTimes.current[round] = launchedMs;
    const hit = collision(seed, round, launchedMs, Number(answer), problem.answer);
    const correct = Number(answer) === problem.answer && !hit;
    track('answer_submit', { i: round, value: Number(answer), a: problem.a, b: problem.b, think_ms: Math.round(performance.now() - shownAt.current), hint_open: showHint });
    // hit: 지나가던 학생과 부딪힌 경우 {student, progress}. seed와 launched_ms로 당시 학생 위치를 studentsAt()으로 재현할 수 있다.
    track('throw_result', { i: round, distance: Number(answer), answer: problem.answer, launched_ms: launchedMs, seed, success: correct, hit, points: Number(answer) === problem.answer ? (hit ? 5 : 10) : 0 });
    setFlight({ distance: Number(answer), id: round, launchedMs, hit });
    buddy('watch');
    flightTimer.current = setTimeout(() => {
      setSuccess(correct);
      if (Number(answer) === problem.answer) setScore((value) => value + (hit ? 5 : 10));
      const points = Number(answer) === problem.answer ? (hit ? 5 : 10) : 0;
      if (correct) buddy(round === problems.length - 1 ? 'perfect' : 'cheer');
      // 여기서 답이 맞았다면 학생에게 막힌 것뿐이다. 답이 틀렸으면 막혔더라도 계산 힌트가 먼저다.
      else buddy('fail', Number(answer) === problem.answer ? 'blocked' : Number(answer) < problem.answer ? 'short' : 'long');
      juice.current?.kill();
      juice.current = playScoreJuice({ board: headerRef.current, score: scoreRef.current, gain: gainRef.current, from: score, to: score + points });
    }, 1900);
  };
  const next = () => { if (success === null) return; setFlight(null); throwLock.current = false; if (round === problems.length - 1) { setCompletionTime(Math.max(0, Math.round((Date.now() - gameStartedAtRef.current) / 1000))); go('finish'); } else { setRound((value) => value + 1); setAnswer(''); setSuccess(null); setShowHint(false); } };
  const loadRankings = async () => { setRankingLoading(true); try { const response = await fetch(`${API_URL}/api/rankings`); if (!response.ok) throw new Error(); const data = await response.json(); setRankings(data.length ? data : demoRankings); } catch { setRankings(demoRankings); } finally { setRankingLoading(false); } };
  useEffect(() => { if (screen === 'ranking') loadRankings(); }, [screen]);
  /* 게임 화면에 들어올 때마다 새 판을 시작한다. 사이드바로 바로 들어와도 마찬가지. */
  useEffect(() => { clearTimeout(flightTimer.current); setFlight(null); throwLock.current = false; if (screen !== 'game') return; setReady(false); setLoadError(false); submittedAnswers.current=[]; fetch(`${API_URL}/api/games`,{method:'POST',...(new URLSearchParams(window.location.search).has('session_id') ? {headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:new URLSearchParams(window.location.search).get('session_id')})} : {})}).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{verifiedGame.current=data.id;setSeed(data.obstacle_seed ?? 0);clockStart.current=performance.now();launchTimes.current=[];setProblems(data.problems.map(({a,b},i)=>({a,b,answer:Math.hypot(a,b),squareA:a*a,squareB:b*b,level:['WARM-UP','CHALLENGE','ALL-STAR'][i],hint:`${a}² + ${b}²를 계산해 보세요.`})));setReady(true);}).catch(()=>setLoadError(true)); savedRecord.current = null; gameStartedAtRef.current = Date.now(); setRound(0); setScore(0); setAnswer(''); setSuccess(null); setShowHint(false); setSaved(false); setSaveMessage(''); setCompletionTime(0); }, [screen]);
  useEffect(() => {
    if (screen === 'game' && ready && success === null && flight === null) buddy(round === problems.length - 1 ? 'last' : 'aim');
  }, [screen, ready, round, success, flight, problems.length]);
  /* 새 문제가 나오면 입력창으로, 채점이 끝나면 풀이로 포커스를 옮긴다. */
  useEffect(() => {
    if (screen !== 'game' || success !== null) return;
    if (isMobilePlay()) window.scrollTo({ top: 0, behavior: 'instant' });
    else answerRef.current?.focus();
  }, [screen, round, success]);
  useEffect(() => {
    if (success === null) return;
    feedbackRef.current?.focus();
    revealSteps(feedbackRef.current?.querySelectorAll('.solution-steps p'));
  }, [success]);
  const saveRanking = async () => { const cleanName = nickname.trim(); if (!cleanName) { setSaveMessage('이름 또는 별명을 적어 주세요!'); return; } setSaveMessage('저장 중...'); try { const response = await fetch(`${API_URL}/api/games/finish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: cleanName, game_id: verifiedGame.current, answers: submittedAnswers.current, launch_times: launchTimes.current }) }); if (!response.ok) throw new Error(); const record = await response.json(); savedRecord.current = record.id; window.parent.postMessage({ type: 'round-complete', round: 2, recordId: record.id, proof: verifiedGame.current }, window.location.origin); setSaved(true); setSaveMessage('명예의 전당에 기록했어요!'); await loadRankings(); } catch { setSaveMessage('저장에 실패했어요. 기록하기를 다시 눌러 주세요.'); } };

  if (screen === 'game' && !ready) return <main className="page"><p>{loadError?'문제를 불러오지 못했어요.':'문제를 준비하고 있어요...'}</p>{loadError&&<button onClick={()=>location.reload()}>다시 불러오기</button>}</main>;

  if (screen === 'rules') return <main className="page guide-screen baseball-guide"><div className="guide-stage"><h1>운동장 야구</h1><section className="game-guide"><h2>* 운동장 야구 규칙 *</h2><p><b>① 가로·세로 거리 확인</b><br />지도에서 내야수 → 1루수 거리를 봐요.</p><p><b>② 대각선 거리 계산</b><br />가로² + 세로² = 대각선²</p><p><b>③ 거리를 적고 기다려요</b><br />운동장에 뛰어다니는 친구들을 확인해요.</p><p><b>④ 거리가 초록색일 때, 송구!</b><br />나와 1루수 사이 거리가 초록색일 때, 송구 버튼을 클릭!</p><p>문제 1개당 계산 5점 + 송구 타이밍 5점 · 총 30점</p></section><button className="pixel-button primary" onClick={() => go('game')}>이해했어요 · 야구 시작 <span>→</span></button></div></main>;

  if (screen === 'intro') return <main className="page intro-page"><section className="hero-card"><div className="hero-badge"><BallIcon /> SPORTS MATH <BallIcon /></div><p className="hero-kicker">SM BASEBALL FIELD TRIP</p><h1><span>야구 편</span>대각선 송구 작전</h1><p className="hero-description">야구장 속 가장 빠른 길을 찾으며<br />피타고라스의 정리를 배워보자!</p><div className="hero-scene"><div className="hero-field" aria-hidden="true" /><div className="hero-bat" aria-hidden="true" /><div className="hero-baseball" aria-hidden="true" /></div><button className="pixel-button primary" onClick={() => go('lesson')}>작전 회의 시작하기 <span>→</span></button><p className="hero-footnote">초등 고학년부터 중학생까지 · 약 5분</p></section></main>;

  if (screen === 'lesson') return <main className="page lesson-page"><section className="lesson-card"><div className="lesson-ribbon">COACH'S BOARD</div><p className="eyebrow">오늘 배울 수학 개념</p><h2>피타고라스의 정리,<br /><em>가장 짧은 길을 찾는 방법!</em></h2><p className="lesson-lead">가로와 세로가 <b>직각(90°)</b>으로 만날 때,<br />두 끝을 바로 잇는 대각선이 가장 짧은 길이에요.</p><div className="lesson-demo"><div className="mini-field"><span className="mini-h">가로 3 m</span><span className="mini-v">세로 4 m</span><strong>송구<br />5 m</strong></div><div className="lesson-math"><p><b>①</b> 3² + 4² = 9 + 16</p><p><b>②</b> 9 + 16 = 25</p><p><b>③</b> 대각선 송구 거리 = <strong>5 m</strong></p></div></div><div className="term-box"><b>잠깐! ²는 무슨 뜻?</b><span>"제곱"이라고 읽어요. 같은 수를 한 번 더 곱하는 뜻이에요. <i>3² = 3 x 3</i></span></div><button className="pixel-button primary" onClick={() => go('tutorial')}>예시로 더 자세히 알아보기 <span>→</span></button></section></main>;

  if (screen === 'tutorial') return <TutorialVideo onFinish={() => go('game')} />;

  if (screen === 'ranking') return <main className="page ranking-page"><section className="ranking-shell"><RankingBoard rankings={rankings} loading={rankingLoading} /><button className="pixel-button primary" onClick={() => go('game')}>기록에 도전하기 <span>→</span></button></section></main>;

  if (screen === 'finish') {
    const calcPoints = problems.filter((p, i) => submittedAnswers.current[i] === p.answer).length * 5;
    return <main className="page finish-page"><section className="result-card"><p className="eyebrow">ROUND 02 COMPLETE</p><h2>{score}점 <small>/ 30</small></h2><p>계산 {calcPoints}점 · 송구 타이밍 {score - calcPoints}점</p><p>{formatDuration(completionTime)}</p><p>2라운드 야구 완료!</p><button className="pixel-button primary" disabled={continuing} onClick={continueToNext}>{continuing ? '기록 저장 중...' : '다음'}</button><p>버튼을 누르면 기록을 저장하고 다음 화면으로 이동해요.</p><p role="status">{saveMessage}</p></section></main>;
  }

  return <main className="page game-page"><header className="game-header" ref={headerRef}><div className="logo"><BallIcon /> SM <b>BASEBALL</b></div><div className="mission-status"><div className="mission-count"><span>수비 미션</span>{round + 1} <i>/ {problems.length}</i></div><div className="mission-progress" role="progressbar" aria-valuemin={1} aria-valuemax={problems.length} aria-valuenow={round + 1} aria-label={`전체 ${problems.length}문제 중 ${round + 1}번째`}>{problems.map((_, index) => <b key={index} className={index < round || (index === round && success !== null) ? 'done' : index === round ? 'now' : ''} />)}</div></div><div className="points">★ <b ref={scoreRef}>{score}</b>점<span className="points-gain" ref={gainRef} aria-hidden="true" /></div></header><section className="game-layout"><FieldMap problem={problem} solved={success !== null} flight={flight} success={success} seed={seed} round={round} clockStart={clockStart} /><aside className="mission-card"><div className="card-tab">THROW MISSION</div><span className="level">{problem.level}</span><h2>주자를 잡아라!<br /><em>몇 m</em> 송구할까요?</h2><p className="mission-copy">송구 거리를 계산하고, 뛰어다니는 학생이 길을 비킬 때 던지세요.</p><div className="number-flow"><div><small>가로</small><b>{problem.a}²</b></div><i>+</i><div><small>세로</small><b>{problem.b}²</b></div><i>=</i><div className="unknown"><small>대각선</small><b>c²</b></div></div>{success === null ? <><button className="hint-button" aria-expanded={showHint} onClick={() => { track(showHint ? 'hint_close' : 'hint_open', { i: round }); setShowHint((value) => !value); }}>💡 {showHint ? '힌트 접기' : '계산 힌트 보기'}</button>{showHint && <div className="hint-box">{problem.hint}<br />두 값을 더한 뒤, 어떤 수를 제곱하면 그 값이 되는지 찾아보세요.<EasyPythagoras key={round} a={problem.a} b={problem.b} /></div>}<label htmlFor="answer">내가 찾은 송구 거리</label><div className="answer-row"><input id="answer" maxLength={MAX_ANSWER_DIGITS} disabled={flight !== null} ref={answerRef} value={answer} onChange={(event) => setAnswer(event.target.value.replace(/[^0-9]/g, '').slice(0, MAX_ANSWER_DIGITS))} onKeyDown={(event) => event.key === 'Enter' && answer && check()} inputMode="numeric" autoComplete="off" placeholder="?" /><span>m</span></div><button className="pixel-button primary throw-button" disabled={!answer || Number(answer) <= 0 || flight !== null} onClick={check}>{flight ? '공이 날아가는 중...' : '송구! 주자를 잡아라'} <span>→</span></button></> : <div className={`feedback ${success ? 'correct' : 'incorrect'}`} ref={feedbackRef} tabIndex={-1} role="status" aria-live="polite" onKeyDown={(event) => { if (event.key === 'Enter' && !event.repeat) next(); }}><h3>{flight?.hit ? '학생에게 공이 닿았어요! 수비 실패' : success ? 'OUT! 1루수가 잡았어요!' : Number(answer) < problem.answer ? '송구가 짧았어요! 주자는 SAFE.' : '공이 1루수를 넘었어요! 주자는 SAFE.'}</h3>{!success && <p className="given-answer">내가 쓴 답 <b>{answer} m</b></p>}<div className="solution-steps"><p><b>1</b>{problem.a}² + {problem.b}² = {problem.squareA} + {problem.squareB}</p><p><b>2</b>{problem.squareA} + {problem.squareB} = {problem.answer ** 2}</p><p><b>3</b>대각선 송구 거리 = <strong>{problem.answer} m</strong></p></div><p className="explain">대각선으로 던진 공의 거리는 <b>{problem.answer} m</b>예요!</p><button className="pixel-button primary throw-button" onClick={next}>{round === 2 ? '야구 완료 · 다음으로' : '다음 미션'} <span>→</span></button></div>}</aside></section></main>;
}
export default App;
