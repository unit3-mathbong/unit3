// 경기 중 화면 아래를 돌아다니는 단풍이. 쉘(shell.js)이 띄우고, 게임 3개가 postMessage로 기분을 보낸다.
// 로직은 buddy-brain.js, 숫자는 buddy-tune.js, 대사는 buddy-lines.js. 여기는 DOM과 입력만 맡는다.
import { LINES } from './buddy-lines.js?v=danpoong-5';
import {
  MAX_OFFSCREEN_MS,
  hintLine, hintWait, patrolOffscreen, patrolStep, pickLine, pickPool, poseFor, shouldLeave, tossStep, walkDuration,
} from './buddy-brain.js?v=danpoong-5';
import {
  BASE_VIEWPORT, BUBBLE_MS, DIZZY_MS, EDGE, IDLE_YAWN_MS, LEAVE_SPEED_MUL, MAX_CATCH_UP,
  MAX_FLIGHT_MS, MAX_TOSS_SPEED, OFFSCREEN_X, PATROL, PET_MS, PHYSICS_DT, SAMPLE_MS,
  SHADOW_FADE, TYPE_MS, WALK_MS,
} from './buddy-tune.js?v=danpoong-4';
import { track } from './track.js';

const tenth = value => Math.round(value * 10) / 10;

// 그림이 늘어나면 이 표와 아래 POSE_SPRITE만 고치면 된다. box는 PNG에서 투명 여백을 뺀
// 실제 고양이 영역이다. 이 영역만큼만 잘라 써야 클릭 판정이 조준 버튼을 훔치지 않는다.
const SPRITES = {
  side:   { src: '/danpung-side.png',  size: [846, 577],   box: [85, 43, 675, 523] },
  side1:  { src: '/danpung-side-bowling.png', size: [846, 577], box: [81, 19, 679, 547] },
  side2:  { src: '/danpung-side-baseball.png', size: [846, 577], box: [50, 38, 710, 528] },
  side3:  { src: '/danpung-side-basketball.png', size: [846, 577], box: [85, 43, 675, 523] },
  front:  { src: '/danpung-front.png', size: [846, 577],   box: [292, 43, 262, 523] },
  sport1: { src: '/단풍이 볼링.png',   size: [1243, 848],  box: [397, 44, 466, 789] },
  sport2: { src: '/단풍이 야구.png',   size: [1024, 1024], box: [277, 102, 611, 902] },
  sport3: { src: '/단풍이 농구.png',   size: [1024, 1024], box: [307, 117, 558, 885] },
};
// Load both poses before switching so a newly sized crop never shows the old pose.
for (const sprite of Object.values(SPRITES)) {
  const preload = new Image();
  preload.src = encodeURI(sprite.src);
}
// 'sport'는 라운드 복장(볼링·야구·농구)으로 풀린다. 걷기 포즈는 옆모습뿐이라 side를 쓴다.
const POSE_SPRITE = {
  walk: 'side', watch: 'side', held: 'side', thrown: 'side', dizzy: 'side', fail: 'side', yawn: 'side',
  stand: 'sport', cheer: 'sport', spin: 'sport', last: 'sport', pet: 'sport',
};
const HIT_MIN = 44;        // 집을 수 있는 최소 폭. 정면 복장은 56px 높이에서 28px밖에 안 된다
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

let root, stage, faceEl, catEl, imgEl, bubbleEl, shownText, restText, puffEl, shadowEl;
let enabled = true;
let visible = false;
let round = 1, mood = 'aim', why = null;
let bx = 0, by = 0, face = 1;
let patrol = { phase: 'roam', until: 0, x: 0.5, side: -1 };
let currentPose = '', currentSprite = '';
let lastLine = '', lastSpokenAt = -Infinity, idleSince = 0;
let failStreak = 0;   // 연속 오답 수. 클수록 큰 힌트를 말하고, 성공하면 0으로 돌아간다
let hintUntil = 0;    // 실패 힌트 말풍선이 떠 있는 시각(Date.now 기준). 그동안 'last' 인사는 기다린다
let lateTimer = 0;    // 미뤄 둔 'last' 인사
let override = null, drag = null, toss = null;
let offscreenSince = 0;
let logicTimer = 0, watchTimer = 0, raf = 0, bubbleTimer = 0, typeTimer = 0, bumpTimer = 0;
let buzzed = false;
let walkUntil = 0;      // 이 시각까지는 걷는 중이다. 지나면 서 있는 포즈로 바꾼다
let away = false;       // 나가는 중이거나 나가 있다. 다음 문제가 데려온다
let leaveWalkAt = 0;    // 이 시각이 지나면 걸어 나간다. 0이면 이미 나갔다

try { enabled = localStorage.getItem('sm-buddy') !== 'off'; } catch { /* 저장소가 막혀도 버디는 켠다 */ }

const bandWidth = () => root?.clientWidth || window.innerWidth;
const catHeight = () => parseFloat(getComputedStyle(root).getPropertyValue('--cat-h')) || 72;
// 모바일 주소창이 가리는 만큼을 빼야 거기로 날아가 사라지지 않는다.
const viewportHeight = () => window.visualViewport?.height || window.innerHeight;
// 길이 단위 물리 상수를 기기 크기에 맞춘다. 없으면 작은 폰에서 포물선만 쪼그라든다.
const physicsScale = () => viewportHeight() / BASE_VIEWPORT;
const bounds = () => {
  const half = (catEl.offsetWidth || 40) / 2;
  return {
    left: half,
    right: Math.max(half, bandWidth() - half),
    top: Math.max(120, viewportHeight() - (catEl.offsetHeight || 72) - 8),
    scale: physicsScale(),
  };
};

function build() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'danpung-buddy';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
  root.dataset.pose = 'stand';
  root.innerHTML = '<i class="buddy-shadow"></i><div class="buddy-stage"><div class="buddy-face"><div class="buddy-cat"><img alt=""><i class="buddy-puff"></i></div></div>'
    + '<p class="buddy-bubble"><span class="buddy-said"></span><span class="buddy-rest"></span></p></div>'
    + '<button class="buddy-off" type="button" title="단풍이 숨기기">✕</button>';
  stage = root.querySelector('.buddy-stage');
  faceEl = root.querySelector('.buddy-face');
  catEl = root.querySelector('.buddy-cat');
  imgEl = root.querySelector('.buddy-cat img');
  puffEl = root.querySelector('.buddy-puff');
  shadowEl = root.querySelector('.buddy-shadow');
  bubbleEl = root.querySelector('.buddy-bubble');
  shownText = root.querySelector('.buddy-said');
  restText = root.querySelector('.buddy-rest');
  restText.style.visibility = 'hidden';
  root.querySelector('.buddy-off').onclick = () => {
    enabled = false;
    track('buddy_off', {}, round);
    try { localStorage.setItem('sm-buddy', 'off'); } catch { /* 저장 실패해도 이번 세션은 꺼진다 */ }
    hide();
  };
  catEl.addEventListener('pointerdown', grab);
  catEl.addEventListener('pointermove', move);
  catEl.addEventListener('pointerup', release);
  catEl.addEventListener('pointercancel', release);
  document.body.append(root);
  for (const key of ['resize', 'scroll']) window.addEventListener(key, syncViewport, { passive: true });
  window.visualViewport?.addEventListener('resize', syncViewport);
  window.visualViewport?.addEventListener('scroll', syncViewport);
  document.addEventListener('visibilitychange', () => { offscreenSince = 0; });
}

// 모바일 주소창이 올라오면 fixed 요소가 그 아래로 숨는다. 실제 보이는 높이로 밀어 올린다.
function syncViewport() {
  if (!root) return;
  const view = window.visualViewport;
  const gap = view ? Math.max(0, window.innerHeight - (view.height + view.offsetTop)) : 0;
  root.style.setProperty('--buddy-vv-bottom', `${gap}px`);
  if (visible) place(clamp(bx, bounds().left, bounds().right), by);
}

function place(x, y) {
  bx = x; by = y;
  // 소수 한 자리. 정수로 반올림하면 포물선 꼭대기의 느린 구간이 덜덜거린다.
  stage.style.setProperty('--bx', x.toFixed(1));
  stage.style.setProperty('--by', y.toFixed(1));
  // 높이에 따라 그림자가 작아지고 옅어진다. 얼마나 떴는지 읽히는 유일한 단서다.
  const lift = Math.min(1, Math.max(0, y) / SHADOW_FADE);
  shadowEl.style.setProperty('--shadow-x', x.toFixed(1));
  shadowEl.style.setProperty('--shadow-scale', (1 - lift * 0.55).toFixed(3));
  shadowEl.style.setProperty('--shadow-alpha', (0.3 * (1 - lift * 0.8)).toFixed(3));
}

function applySprite(pose) {
  const family = POSE_SPRITE[pose] || 'front';
  const key = SPRITES[`${family}${round}`] ? `${family}${round}` : family === 'sport' ? 'front' : family;
  if (key === currentSprite) return;
  currentSprite = key;
  const sprite = SPRITES[key];
  const [sourceWidth] = sprite.size;
  const [boxX, boxY, boxW, boxH] = sprite.box;
  const scale = catHeight() / boxH;
  // 정면 복장은 가로세로비가 0.5라 모바일에서 폭이 28px까지 내려간다. 손가락으로 못 잡는다.
  // 투명한 여백을 양옆에 둬서 집히는 영역만 넓히고, 그만큼 그림을 가운데로 민다.
  const visible = Math.round(boxW * scale);
  const boxWidth = Math.max(HIT_MIN, visible);
  const pad = Math.round((boxWidth - visible) / 2);
  catEl.style.setProperty('--cat-w', `${boxWidth}px`);
  imgEl.style.setProperty('--img-w', `${Math.round(sourceWidth * scale)}px`);
  imgEl.style.setProperty('--img-x', `${pad - Math.round(boxX * scale)}px`);
  imgEl.style.setProperty('--img-y', `${-Math.round(boxY * scale)}px`);
  // 파일명에 공백과 한글이 있어서 그대로 두면 요청이 깨진다.
  imgEl.src = encodeURI(sprite.src);
}

function setPose(pose) {
  if (pose === currentPose) return;
  currentPose = pose;
  applySprite(pose);
  root.dataset.pose = pose;
}

function setFace(direction) {
  if (direction === face) return;
  face = direction;
  // 옆모습 원본이 왼쪽을 본다. 오른쪽으로 갈 때만 뒤집는다.
  faceEl.style.setProperty('--face', String(direction > 0 ? -1 : 1));
}

function positionBubble() {
  const ratio = bandWidth() ? bx / bandWidth() : 0.5;
  if (ratio < 0.25) { bubbleEl.style.setProperty('--bub-shift', '-18px'); bubbleEl.style.setProperty('--bub-tail', '24px'); }
  else if (ratio > 0.75) { bubbleEl.style.setProperty('--bub-shift', 'calc(-100% + 18px)'); bubbleEl.style.setProperty('--bub-tail', 'calc(100% - 24px)'); }
  else { bubbleEl.style.setProperty('--bub-shift', '-50%'); bubbleEl.style.setProperty('--bub-tail', '50%'); }
}

function say(key, force = false) {
  const pool = pickPool(LINES, round, key, why);
  const line = key === 'fail' && why
    ? hintLine(pool, failStreak++)
    : pickLine(pool, { lastLine, lastSpokenAt }, Date.now(), key, Math.random, force);
  if (!line) return;
  lastLine = line;
  lastSpokenAt = Date.now();
  hintUntil = key === 'fail' && why ? lastSpokenAt + BUBBLE_MS + line.length * TYPE_MS : 0;
  clearTimeout(bubbleTimer);
  clearInterval(typeTimer);
  positionBubble();
  root.dataset.say = 'on';
  if (reduceMotion()) {
    shownText.textContent = line;
    restText.textContent = '';
  } else {
    // 안 보이는 쪽에 남은 글자를 깔아 둬야 타자 치는 동안 말풍선 폭이 안 흔들린다.
    let at = 0;
    shownText.textContent = '';
    restText.textContent = line;
    typeTimer = setInterval(() => {
      at += 1;
      shownText.textContent = line.slice(0, at);
      restText.textContent = line.slice(at);
      if (at >= line.length) clearInterval(typeTimer);
    }, TYPE_MS);
  }
  bubbleTimer = setTimeout(() => { root.dataset.say = 'off'; }, BUBBLE_MS + line.length * TYPE_MS);
}

function puff() {
  root.dataset.puff = 'off';
  void puffEl.offsetWidth;
  root.dataset.puff = 'on';
}

function hold(pose, ms) { override = { pose, until: performance.now() + ms }; }

function walkTo(fraction, speedMul = 1) {
  const width = bandWidth();
  // clamp 범위는 OFFSCREEN_X보다 넉넉해야 한다. 아니면 나가는 걸음이 중간에 잘린다.
  const target = clamp(fraction, -0.3, 1.3) * width;
  // 같은 자리로 다시 걷지 않는다. 걷는 중에 --walk-dur를 덮어쓰면 전환이 끊겨
  // 남은 거리를 한 프레임에 순간이동한다 (패트롤 wait 단계가 이걸 매번 했다).
  if (Math.abs(target - bx) < 1) return;
  // 거리에 맞춘 지속시간 = 일정한 걸음 속도. 상한은 WALK_MS라 패트롤 타이밍은 그대로다.
  // speedMul은 퇴장처럼 급할 때만 1보다 크다. 속도와 상한이 같이 나눠져 정확히 그 배수가 된다.
  const ms = Math.round(walkDuration(target - bx) / speedMul);
  walkUntil = performance.now() + ms;
  root.style.setProperty('--walk-dur', `${ms}ms`);
  catEl.style.setProperty('--step-dur', `${Math.max(300, Math.round(ms / 2.2))}ms`);
  setFace(target > bx ? 1 : -1);
  place(target, 0);
}

function ensureOnScreen() {
  const width = bandWidth();
  if (bx >= EDGE * width && bx <= (1 - EDGE) * width) return;
  patrol = { phase: 'roam', until: performance.now() + PATROL.roamMin, x: clamp(bx / width, EDGE, 1 - EDGE), side: patrol.side };
  walkTo(patrol.x);
}

// 한 문제를 오래 붙잡고 있으면 방해하지 않는다. 다음 문제가 데려온다.
function leave() {
  away = true;
  say('leave', true);   // 작별 인사가 쿨다운에 삼켜지면 그냥 사라진 것처럼 보인다
  // 타자가 끝나고 읽을 시간 BUBBLE_MS의 절반만 주고 바로 나간다.
  leaveWalkAt = performance.now() + lastLine.length * TYPE_MS + BUBBLE_MS / 2;
}

// 가장 가까운 벽으로, 보통 걸음의 LEAVE_SPEED_MUL배 속도로 나간다.
function walkOut() {
  root.dataset.say = 'off';   // 말풍선을 데리고 나가면 고양이 없는 말풍선이 화면 끝에 걸린다
  setPose('walk');
  walkTo(bx * 2 > bandWidth() ? 1 + OFFSCREEN_X : -OFFSCREEN_X, LEAVE_SPEED_MUL);
}

function logic() {
  if (!visible) return;
  const now = performance.now();
  if (drag || toss) return;
  if (override && now >= override.until) override = null;
  if (away) {
    // 집혀 있거나 날아가는 중이면 위에서 이미 return했다. 회복되면 이어서 나간다.
    if (!override && leaveWalkAt && now >= leaveWalkAt) { leaveWalkAt = 0; walkOut(); }
    return;
  }
  if (!override && shouldLeave(mood, now - idleSince)) { leave(); return; }
  if (!override) {
    if (mood === 'aim') {
      const before = patrol.phase;
      patrol = patrolStep(patrol, now, Math.random);
      if (patrol.phase !== before) {
        walkTo(patrol.x);
        // 힌트가 붙어 있으면 하품으로 새지 않는다. 그래야 공식이 계속 돌아온다.
        if (patrol.phase === 'roam') say(!why && now - idleSince >= IDLE_YAWN_MS ? 'yawn' : 'aim');
      }
    } else {
      ensureOnScreen();
    }
  }
  const pose = override ? override.pose : poseFor(mood, now - idleSince, patrol.phase, now < walkUntil);
  setPose(pose);
  // 조준이 길어지면 혼자 논다. 사건이 없을 때만이라 플레이를 방해하지 않는다.
  if (!override && !why && mood === 'aim' && now - idleSince >= IDLE_YAWN_MS && Date.now() - lastSpokenAt > IDLE_YAWN_MS) say('idle');
}

// 어떤 이유로든 — 버그든, 세게 던졌든, 스크롤이든 — 5초 넘게 안 보이면 강제로 데려온다.
// 스스로 나가 있는 away만 예외다. 그건 다음 문제가 데려온다.
function watchdog() {
  if (!visible || drag || away) return;
  const rect = catEl.getBoundingClientRect();
  const onScreen = rect.right > 8 && rect.left < window.innerWidth - 8
    && rect.bottom > 8 && rect.top < window.innerHeight - 8;
  if (onScreen && !patrolOffscreen(patrol.phase)) { offscreenSince = 0; return; }
  const now = performance.now();
  if (!offscreenSince) { offscreenSince = now; return; }
  if (now - offscreenSince < MAX_OFFSCREEN_MS) return;
  offscreenSince = 0;
  stopToss();
  override = null;
  patrol = { phase: 'enter', until: now + WALK_MS, x: 0.5, side: -1 };
  place(clamp(bx, -0.2 * bandWidth(), 1.2 * bandWidth()), 0);
  requestAnimationFrame(() => walkTo(0.5));
}

function grab(event) {
  if (!visible || !enabled) return;
  event.preventDefault();
  catEl.setPointerCapture(event.pointerId);
  stopToss();
  override = null;
  const rect = root.getBoundingClientRect();
  drag = {
    id: event.pointerId, moved: 0, samples: [], at: performance.now(),
    startX: event.clientX, startY: event.clientY,
    offsetX: event.clientX - rect.left - bx, offsetY: rect.bottom - event.clientY - by,
  };
  setPose('held');
  say('held');
  track('buddy_grab', { x: tenth(bx), y: tenth(by) }, round);
}

function move(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const rect = root.getBoundingClientRect();
  const edge = bounds();
  // 드래그 중에도 경계 안으로 묶는다. 안 묶으면 놓는 순간 startToss가 끌어당겨 튄다.
  const x = clamp(event.clientX - rect.left - drag.offsetX, edge.left, edge.right);
  const y = clamp(rect.bottom - event.clientY - drag.offsetY, 0, edge.top);
  drag.moved = Math.max(drag.moved, Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY));
  drag.samples.push({ t: performance.now(), x, y });
  if (drag.samples.length > 24) drag.samples.shift();
  setFace(x > bx ? 1 : -1);
  place(x, y);
}

function release(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { samples, moved } = drag;
  const heldMs = Math.round(performance.now() - drag.at);
  drag = null;
  if (moved < 6 || samples.length < 2) {
    track('buddy_pet', { held_ms: heldMs }, round);
    // 톡 건드린 건 던지기가 아니라 쓰다듬기다.
    hold('pet', PET_MS);
    setPose('pet');
    say('pet');
    return;
  }
  const last = samples[samples.length - 1];
  const reference = samples.find(sample => last.t - sample.t <= SAMPLE_MS) ?? samples[0];
  const seconds = Math.max(0.016, (last.t - reference.t) / 1000);
  startToss((last.x - reference.x) / seconds, (last.y - reference.y) / seconds, heldMs);
}

function startToss(vx, vy, heldMs) {
  const edge = bounds();
  const cap = MAX_TOSS_SPEED * edge.scale;
  toss = {
    x: clamp(bx, edge.left, edge.right), y: clamp(by, 0, edge.top),
    vx: clamp(vx, -cap, cap), vy: clamp(vy, -cap, cap),
    resting: false, hurry: false,
  };
  // 던진 벡터 기록. vx·vy는 속도 상한을 적용한 실제 값, raw는 손이 낸 값. 단위는 px/s, y는 위쪽이 +.
  track('buddy_toss', {
    vx: tenth(toss.vx), vy: tenth(toss.vy), raw_vx: tenth(vx), raw_vy: tenth(vy),
    x: tenth(toss.x), y: tenth(toss.y), w: tenth(edge.right + edge.left), h: tenth(edge.top),
    scale: tenth(edge.scale), held_ms: heldMs,
  }, round);
  buzzed = false;
  spinFrom(toss.vx, toss.vy);
  setPose('thrown');
  say('thrown');
  if (reduceMotion()) { toss = null; place(clamp(bx, edge.left, edge.right), 0); land(); return; }
  const launched = performance.now();
  let previous = launched;
  // 프레임마다 dt를 잘라 쓰면 프레임이 떨어질 때 물리가 통째로 슬로모션이 된다.
  // 실제로 흐른 시간을 모아 고정 간격으로 여러 번 적분해야 초당 진행이 일정하다.
  let carry = 0;
  const step = now => {
    if (!toss) return;
    // 너무 오래 떠 있으면 게임을 가린다. 좌표를 옮기면 끊겨 보이므로,
    // 대신 무겁고 안 튀게 만들어 스스로 빠르게 떨어지게 한다.
    if (!toss.hurry && now - launched > MAX_FLIGHT_MS) toss = { ...toss, hurry: true };
    // 탭이 돌아올 때 몇 초치를 한꺼번에 따라잡지 않도록 상한을 둔다.
    carry = Math.min(MAX_CATCH_UP, carry + (now - previous) / 1000);
    previous = now;
    const edge = bounds();
    let impact = null;
    while (carry >= PHYSICS_DT && !toss.resting) {
      toss = tossStep(toss, PHYSICS_DT, edge);
      impact = toss.impact ?? impact;
      carry -= PHYSICS_DT;
    }
    place(toss.x, toss.y);
    if (impact) bump(impact);
    if (toss.resting) { toss = null; land(); return; }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

// 회전은 던진 세기를 따라간다. 살살 던진 것과 세게 던진 것이 같은 속도로 돌면 가짜 같다.
function spinFrom(vx, vy) {
  const speed = Math.hypot(vx, vy);
  catEl.style.setProperty('--spin-dur', `${clamp(460 / Math.max(140, speed), 0.24, 1.1).toFixed(2)}s`);
  root.dataset.spin = vx < 0 ? 'ccw' : 'cw';
}

// 부딪힌 축에 맞는 스쿼시 + 먼지. 바닥 첫 충돌에만 짧게 진동(지원하는 기기에서).
function bump(kind) {
  puff();
  root.dataset.impact = kind;
  clearTimeout(bumpTimer);
  bumpTimer = setTimeout(() => { delete root.dataset.impact; }, 180);
  if (kind === 'floor' && !buzzed) {
    buzzed = true;
    try { navigator.vibrate?.(12); } catch { /* 지원 안 하는 브라우저는 그냥 넘어간다 */ }
  }
}

function land() {
  puff();
  // 나가려던 중이면 1/3만 쉬고 이어서 나간다. 집어서 붙잡아 둘 수는 없다.
  const stun = away ? DIZZY_MS / 3 : DIZZY_MS;
  hold('dizzy', stun);
  setPose('dizzy');
  say('dizzy');
  if (away) leaveWalkAt = performance.now() + stun;
  patrol = { phase: 'roam', until: performance.now() + 1500, x: clamp(bx / bandWidth(), EDGE, 1 - EDGE), side: patrol.side };
}

function stopToss() {
  cancelAnimationFrame(raf);
  raf = 0;
  toss = null;
  clearTimeout(bumpTimer);
  if (root) delete root.dataset.impact;
}

export function show(nextRound) {
  round = Number(nextRound) || 1;
  failStreak = 0;
  hintUntil = 0;
  if (!enabled) return;
  build();
  visible = true;
  root.hidden = false;
  mood = 'aim';
  why = null;
  override = null;
  currentSprite = '';
  currentPose = '';
  idleSince = performance.now();
  lastSpokenAt = -Infinity;
  away = false;
  leaveWalkAt = 0;
  walkUntil = 0;
  syncViewport();
  place(bandWidth() * 0.5, 0);
  patrol = { phase: 'roam', until: performance.now() + PATROL.roamMin, x: 0.5, side: -1 };
  setPose('stand');
  clearInterval(logicTimer);
  clearInterval(watchTimer);
  logicTimer = setInterval(logic, 120);
  watchTimer = setInterval(watchdog, 500);
}

export function hide() {
  visible = false;
  drag = null;
  stopToss();
  clearInterval(logicTimer);
  clearInterval(watchTimer);
  clearTimeout(lateTimer);
  clearTimeout(bubbleTimer);
  clearInterval(typeTimer);
  if (root) { root.hidden = true; root.dataset.say = 'off'; }
}

/** 게임이 보낸 기분. why는 실패 원인(gutter/through/short/defender…). */
export function signal(nextMood, nextWhy) {
  if (!visible || !enabled) return;
  const changed = nextMood !== mood || nextWhy !== why;
  mood = nextMood;
  why = nextWhy ?? null;
  if (changed) { idleSince = performance.now(); clearTimeout(lateTimer); }
  if (mood === 'cheer' || mood === 'perfect') failStreak = 0;
  if (drag || toss) return;   // 집혀 있거나 날아가는 중엔 포즈를 안 뺏는다
  // 기분이 바뀌는 순간이 곧 '다음 문제' 또는 '플레이어가 뭘 했다'다. 나가 있었으면 데려온다.
  if (changed && away) { away = false; leaveWalkAt = 0; }
  if (mood === 'aim') {
    if (changed) {
      ensureOnScreen();   // 밴드 밖이면 걸어 들어온다. 안에 있으면 아무 일도 안 한다
      patrol = { phase: 'roam', until: performance.now() + PATROL.roamMin, x: clamp(bx / bandWidth(), EDGE, 1 - EDGE), side: patrol.side };
      // 힌트가 붙은 조준은 패트롤 한 바퀴를 기다리지 않고 바로 말한다.
      if (why) say(mood, true);
    }
    return;
  }
  override = null;
  ensureOnScreen();
  setPose(poseFor(mood, 0, patrol.phase));
  if (!changed) return;
  // 힌트 말풍선이 떠 있으면 다 읽은 뒤에 '마지막 기회'를 말한다. 그 사이 기분이 바뀌면 취소된다.
  const wait = hintWait(mood, hintUntil, Date.now());
  if (wait) lateTimer = setTimeout(() => { if (visible && mood === 'last' && !drag && !toss) say('last'); }, wait);
  else say(mood);
}
