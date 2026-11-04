// 경기 중 화면 아래를 돌아다니는 단풍이. 쉘(shell.js)이 띄우고, 게임 3개가 postMessage로 기분을 보낸다.
// 로직은 buddy-brain.js, 대사는 buddy-lines.js. 여기는 DOM과 입력만 맡는다.
import { LINES } from './buddy-lines.js?v=danpoong-2';
import {
  BUBBLE_MS, IDLE_YAWN_MS, MAX_FLIGHT_MS, MAX_OFFSCREEN_MS, WALK_MS,
  nextTarget, patrolOffscreen, patrolStep, pickLine, pickPool, poseFor, tossStep,
} from './buddy-brain.js?v=danpoong-2';

// 그림이 늘어나면 이 표와 아래 POSE_SPRITE만 고치면 된다. box는 PNG에서 투명 여백을 뺀
// 실제 고양이 영역이다. 이 영역만큼만 잘라 써야 클릭 판정이 조준 버튼을 훔치지 않는다.
const SPRITES = {
  side:   { src: '/danpung-side.png',  size: [846, 577],   box: [85, 43, 675, 523] },
  front:  { src: '/danpung-front.png', size: [846, 577],   box: [292, 43, 262, 523] },
  sport1: { src: '/단풍이 볼링.png',   size: [1243, 848],  box: [397, 44, 466, 789] },
  sport2: { src: '/단풍이 야구.png',   size: [1024, 1024], box: [277, 102, 611, 902] },
  sport3: { src: '/단풍이 농구.png',   size: [1024, 1024], box: [307, 117, 558, 885] },
};
// 'sport'는 라운드 복장(볼링·야구·농구)으로 풀린다. 걷기 포즈는 옆모습뿐이라 side를 쓴다.
const POSE_SPRITE = {
  walk: 'side', watch: 'side', held: 'side', thrown: 'side', dizzy: 'side', fail: 'side', yawn: 'side',
  stand: 'sport', cheer: 'sport', spin: 'sport', last: 'sport', pet: 'sport',
};
const EDGE = 0.08;        // 화면 안에서 양끝을 비워 두는 비율
const MAX_TOSS_SPEED = 2800;
const CEILING = 240;      // 던져도 이 높이 이상은 안 올라간다 — 시야 규칙
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

let root, stage, faceEl, catEl, imgEl, bubbleEl, shownText, restText, puffEl;
let enabled = true;
let visible = false;
let round = 1, mood = 'aim', why = null;
let bx = 0, by = 0, face = 1;
let patrol = { phase: 'roam', until: 0, x: 0.5, side: -1 };
let currentPose = '', currentSprite = '';
let lastLine = '', lastSpokenAt = -Infinity, idleSince = 0;
let override = null, drag = null, toss = null;
let offscreenSince = 0;
let logicTimer = 0, watchTimer = 0, raf = 0, bubbleTimer = 0, typeTimer = 0;

try { enabled = localStorage.getItem('sm-buddy') !== 'off'; } catch { /* 저장소가 막혀도 버디는 켠다 */ }

const bandWidth = () => root?.clientWidth || window.innerWidth;
const catHeight = () => parseFloat(getComputedStyle(root).getPropertyValue('--cat-h')) || 72;
const bounds = () => {
  const half = catEl.offsetWidth / 2 || 20;
  return { left: half, right: Math.max(half, bandWidth() - half), top: CEILING };
};

function build() {
  if (root) return;
  root = document.createElement('div');
  root.id = 'danpung-buddy';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
  root.dataset.pose = 'stand';
  root.innerHTML = '<div class="buddy-stage"><div class="buddy-face"><div class="buddy-cat"><img alt=""><i class="buddy-puff"></i></div></div>'
    + '<p class="buddy-bubble"><span class="buddy-said"></span><span class="buddy-rest"></span></p></div>'
    + '<button class="buddy-off" type="button" title="단풍이 숨기기">✕</button>';
  stage = root.querySelector('.buddy-stage');
  faceEl = root.querySelector('.buddy-face');
  catEl = root.querySelector('.buddy-cat');
  imgEl = root.querySelector('.buddy-cat img');
  puffEl = root.querySelector('.buddy-puff');
  bubbleEl = root.querySelector('.buddy-bubble');
  shownText = root.querySelector('.buddy-said');
  restText = root.querySelector('.buddy-rest');
  restText.style.visibility = 'hidden';
  root.querySelector('.buddy-off').onclick = () => {
    enabled = false;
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
  stage.style.setProperty('--bx', String(Math.round(x)));
  stage.style.setProperty('--by', String(Math.round(y)));
}

function applySprite(pose) {
  const key = POSE_SPRITE[pose] === 'sport' ? (SPRITES[`sport${round}`] ? `sport${round}` : 'front') : POSE_SPRITE[pose] || 'front';
  if (key === currentSprite) return;
  currentSprite = key;
  const sprite = SPRITES[key];
  const [sourceWidth] = sprite.size;
  const [boxX, boxY, boxW, boxH] = sprite.box;
  const scale = catHeight() / boxH;
  catEl.style.setProperty('--cat-w', `${Math.round(boxW * scale)}px`);
  imgEl.style.setProperty('--img-w', `${Math.round(sourceWidth * scale)}px`);
  imgEl.style.setProperty('--img-x', `${-Math.round(boxX * scale)}px`);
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

function say(key) {
  const line = pickLine(pickPool(LINES, round, key, why), { lastLine, lastSpokenAt }, Date.now(), key);
  if (!line) return;
  lastLine = line;
  lastSpokenAt = Date.now();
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
    }, 24);
  }
  bubbleTimer = setTimeout(() => { root.dataset.say = 'off'; }, BUBBLE_MS + line.length * 24);
}

function puff() {
  root.dataset.puff = 'off';
  void puffEl.offsetWidth;
  root.dataset.puff = 'on';
}

function hold(pose, ms) { override = { pose, until: performance.now() + ms }; }

function walkTo(fraction) {
  const width = bandWidth();
  const target = clamp(fraction, -0.3, 1.3) * width;
  setFace(target > bx ? 1 : -1);
  place(target, 0);
}

function ensureOnScreen() {
  const width = bandWidth();
  if (bx >= EDGE * width && bx <= (1 - EDGE) * width) return;
  patrol = { phase: 'roam', until: performance.now() + 900, x: clamp(bx / width, EDGE, 1 - EDGE), side: patrol.side };
  walkTo(patrol.x);
}

function logic() {
  if (!visible) return;
  const now = performance.now();
  if (drag || toss) return;
  if (override && now >= override.until) override = null;
  if (!override) {
    if (mood === 'aim') {
      const before = patrol.phase;
      patrol = patrolStep(patrol, now, Math.random);
      if (patrol.phase !== before) {
        walkTo(patrol.x);
        if (patrol.phase === 'roam') say(now - idleSince >= IDLE_YAWN_MS ? 'yawn' : 'aim');
      }
    } else {
      ensureOnScreen();
    }
  }
  const pose = override ? override.pose : poseFor(mood, now - idleSince, patrol.phase);
  setPose(pose);
  // 조준이 길어지면 혼자 논다. 사건이 없을 때만이라 플레이를 방해하지 않는다.
  if (!override && mood === 'aim' && now - idleSince >= IDLE_YAWN_MS && Date.now() - lastSpokenAt > IDLE_YAWN_MS) say('idle');
}

// 어떤 이유로든 — 버그든, 세게 던졌든, 스크롤이든 — 5초 넘게 안 보이면 강제로 데려온다.
function watchdog() {
  if (!visible || drag) return;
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
    id: event.pointerId, moved: 0, samples: [],
    startX: event.clientX, startY: event.clientY,
    offsetX: event.clientX - rect.left - bx, offsetY: rect.bottom - event.clientY - by,
  };
  setPose('held');
  say('held');
}

function move(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const rect = root.getBoundingClientRect();
  const x = event.clientX - rect.left - drag.offsetX;
  const y = Math.max(0, rect.bottom - event.clientY - drag.offsetY);
  drag.moved = Math.max(drag.moved, Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY));
  drag.samples.push({ t: performance.now(), x, y });
  if (drag.samples.length > 8) drag.samples.shift();
  setFace(x > bx ? 1 : -1);
  place(x, y);
}

function release(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { samples, moved } = drag;
  drag = null;
  if (moved < 6 || samples.length < 2) {
    // 톡 건드린 건 던지기가 아니라 쓰다듬기다.
    hold('pet', 900);
    setPose('pet');
    say('pet');
    return;
  }
  const last = samples[samples.length - 1];
  const reference = samples.find(sample => last.t - sample.t <= 140) ?? samples[0];
  const seconds = Math.max(0.016, (last.t - reference.t) / 1000);
  startToss((last.x - reference.x) / seconds, (last.y - reference.y) / seconds);
}

function startToss(vx, vy) {
  const edge = bounds();
  toss = {
    x: clamp(bx, edge.left, edge.right), y: clamp(by, 0, edge.top),
    vx: clamp(vx, -MAX_TOSS_SPEED, MAX_TOSS_SPEED),
    vy: clamp(vy, -MAX_TOSS_SPEED, MAX_TOSS_SPEED),
    resting: false,
  };
  setPose('thrown');
  say('thrown');
  if (reduceMotion()) { toss = null; place(clamp(bx, edge.left, edge.right), 0); land(); return; }
  const launched = performance.now();
  let previous = launched;
  const step = now => {
    if (!toss) return;
    // 공중에 오래 떠 있으면 게임을 가린다. 상한을 넘기면 그 자리에서 내려놓는다.
    if (now - launched > MAX_FLIGHT_MS) { toss = null; place(bx, 0); land(); return; }
    const seconds = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    const before = toss.bounced;
    toss = tossStep(toss, seconds, bounds());
    place(toss.x, toss.y);
    if (toss.bounced && !before) puff();
    if (toss.resting) { toss = null; land(); return; }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

function land() {
  puff();
  hold('dizzy', 1300);
  setPose('dizzy');
  say('dizzy');
  patrol = { phase: 'roam', until: performance.now() + 1500, x: clamp(bx / bandWidth(), EDGE, 1 - EDGE), side: patrol.side };
}

function stopToss() {
  cancelAnimationFrame(raf);
  raf = 0;
  toss = null;
}

export function show(nextRound) {
  round = Number(nextRound) || 1;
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
  syncViewport();
  place(bandWidth() * 0.5, 0);
  patrol = { phase: 'roam', until: performance.now() + 900, x: 0.5, side: -1 };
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
  if (changed) idleSince = performance.now();
  if (drag || toss) return;   // 집혀 있거나 날아가는 중엔 포즈를 안 뺏는다
  if (mood === 'aim') {
    if (changed) patrol = { phase: 'roam', until: performance.now() + 700, x: clamp(bx / bandWidth(), EDGE, 1 - EDGE), side: patrol.side };
    return;
  }
  override = null;
  ensureOnScreen();
  setPose(poseFor(mood, 0, patrol.phase));
  if (changed) say(mood);
}
