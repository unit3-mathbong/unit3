// 행동 기록 큐. 셸 한 곳에 모아 /api/events 로 묶어 보낸다.
// 기록은 분석용이다. 전송 실패는 버리고, 어떤 경우에도 게임 진행을 막지 않는다.
const TYPE = /^[a-z0-9_]{1,32}$/;
const BATCH = 20;          // 서버는 한 번에 50개까지 받는다
const DATA_BYTES = 2000;   // 서버 한도 2048바이트보다 조금 작게
const encoder = new TextEncoder();
const queue = [];
let queuedSession = null;

const read = (store, key) => { try { return store.getItem(key); } catch { return null; } };

export function track(type, data, round = 0) {
  try {
    if (typeof type !== 'string' || !TYPE.test(type)) return;
    const session = read(sessionStorage, 'math-session');
    // 한 묶음은 세션 하나에 속한다. 세션이 바뀌면 이전 묶음을 먼저 내보낸다.
    if (queue.length && session !== queuedSession) flush();
    queuedSession = session;
    const event = { round: [1, 2, 3].includes(round) ? round : 0, type, t: Math.round(performance.now()) };
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      // 한도를 넘는 이벤트 하나 때문에 묶음 전체가 422로 버려지지 않게 미리 걸러 낸다.
      event.data = encoder.encode(JSON.stringify(data)).length <= DATA_BYTES ? data : { truncated: true };
    }
    queue.push(event);
    if (queue.length >= BATCH) flush();
  } catch { /* 기록 실패는 무시한다 */ }
}

function flush(leaving = false) {
  while (queue.length) {
    const body = JSON.stringify({
      session_id: queuedSession, visitor_id: read(localStorage, 'sm-visitor'), events: queue.splice(0, BATCH),
    });
    try {
      if (leaving && navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) continue;
      fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    } catch { /* 기록 실패는 무시한다 */ }
  }
}

setInterval(flush, 2000);
addEventListener('pagehide', () => flush(true));
document.addEventListener('visibilitychange', () => {
  track('visibility', { hidden: document.hidden });
  if (document.hidden) flush(true);
});
track('viewport', {
  w: innerWidth, h: innerHeight, dpr: devicePixelRatio,
  touch: navigator.maxTouchPoints > 0, agent: navigator.userAgent.slice(0, 200),
});
