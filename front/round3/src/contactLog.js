import { radius } from './physics.js';

export const milli = value => Math.round(value * 1000) / 1000;

// 접촉 순간 공 중심은 부딪힌 상자에서 정확히 반지름만큼 떨어져 있다.
const touching = (hit, box) => Math.hypot(
  hit.x - Math.max(box.x, Math.min(box.x + box.width, hit.x)),
  hit.y - Math.max(box.bottom, Math.min(box.top, hit.y)),
) <= radius + .01;

// 행동 기록용 충돌 목록. 솔버는 수비수와 고정 장애물을 둘 다 kind:'wall'로 남기는데
// physics.js는 서버와 공유하므로 건드리지 않고, 공이 고정 장애물에 닿아 있었는지로 가른다.
// 바닥에서 여러 번 튀는 뒤쪽 접촉은 16개에서 자른다 (이벤트 하나는 2KB까지다).
export const contactLog = (contacts, level) => contacts.slice(0, 16).map(hit => ({
  t: milli(hit.t), x: milli(hit.x), y: milli(hit.y), vx: milli(hit.vx), vy: milli(hit.vy),
  kind: hit.kind !== 'wall' ? hit.kind : level.obstacles.some(box => touching(hit, box)) ? 'obstacle' : 'defender',
}));
