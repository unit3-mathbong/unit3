import { fromVertex } from './vertex.js';

export function aimError(p, q) {
  if (String(p).trim() === '' || !Number.isFinite(+p) || +p < 1 || +p > 12)
    return '좌우 위치 p는 1~12 사이로 입력해 주세요.';
  if (String(q).trim() === '' || !Number.isFinite(+q) || +q < 2.5 || +q > 9)
    return '높이 q(y좌표)는 2.5~9 사이로 입력해 주세요. 10은 범위를 벗어나 궤적을 표시할 수 없어요.';
  const { a, b } = fromVertex(+p, +q);
  if (!Number.isFinite(a) || a < -2 || a > -.01 || b < .1 || b > 8)
    return '현재 p·q 조합은 궤적이 너무 가파르거나 평평해요. p 또는 q를 조절해 주세요.';
  return '';
}
