// 쉘의 행동 기록 큐(shared/track.js)로 보낸다. 채점과 무관하고, 쉘이 없으면 아무 일도 안 한다.
// shared에서 import하면 tsc -b가 깨져서 buddy 신호처럼 postMessage로 넘긴다.
export const track = (event: string, data?: Record<string, unknown>) => {
  if (window.parent !== window) window.parent.postMessage({ type: 'track', round: 1, event, data }, location.origin);
};
