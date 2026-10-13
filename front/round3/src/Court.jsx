import { useEffect, useRef } from 'react';
import { height, radius } from './physics';

const scale = 49, ox = 150, oy = 433;
const X = x => ox + x * scale;
// Leave headroom for randomized ceilings (up to 8.4) and a vertex at y=9.
const verticalScale = 40;
const Y = y => oy - y * verticalScale;

function draw(ctx, { level, a, b, valid, ball, history, success, grid }) {
  const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (x, y, xx, yy, color, width = 1) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(xx, yy); ctx.stroke();
  };
  const text = (value, x, y, color = '#34596b', size = 12) => {
    ctx.fillStyle = color; ctx.font = `600 ${size}px monospace`; ctx.fillText(value, x, y);
  };
  ctx.clearRect(0, 0, 960, 500);
  rect(0, 0, 960, 440, '#e5f5ff');
  for (let y = 15; y < 350; y += 32) {
    line(0, y, 960, y, '#769b9520');
    for (let x = (y % 2) * 40; x < 960; x += 80) line(x, y, x, y + 32, '#769b951a');
  }
  // Clerestory windows and structural columns establish the indoor gym.
  for (let i = 0; i < 5; i++) {
    const x = 45 + i * 194;
    rect(x, 34, 144, 85, '#193d57'); rect(x + 5, 39, 134, 75, '#29b0ff');
    rect(x + 18, 49, 32, 12, '#fffbea'); rect(x + 26, 43, 16, 6, '#fffbea');
    rect(x + 5, 98, 134, 16, '#54cc52');
    line(x + 72, 39, x + 72, 114, '#769896', 4); line(x + 5, 76, x + 139, 76, '#769896', 3);
    ctx.fillStyle = '#fffde520'; ctx.beginPath(); ctx.moveTo(x + 5, 119); ctx.lineTo(x + 139, 119); ctx.lineTo(x + 225, 433); ctx.lineTo(x - 65, 433); ctx.fill();
  }
  rect(0, 0, 960, 12, '#245678');
  for (const x of [17, 317, 617, 917]) { rect(x, 0, 9, 365, '#6e9395'); line(x, 12, x + 95, 0, '#285477', 5); }
  rect(0, 298, 960, 9, '#29b0ff'); rect(0, 307, 960, 6, '#fffbea'); rect(0, 313, 960, 119, '#247a38');
  for (let x = 0; x < 960; x += 64) { rect(x + 3, 324, 58, 103, '#54cc52'); line(x + 5, 326, x + 59, 326, '#c7ffb5', 2); }
  rect(360, 155, 192, 84, '#15588b'); rect(368, 163, 176, 68, '#17664f');
  text('MATH ATHLETICS', 382, 187, '#f0f4d8', 17); text('HOME OF THE', 408, 207, '#b1d9c0', 10); text('PARABOLAS', 400, 224, '#f0f4d8', 16);
  for (const x of [230, 665]) {
    ctx.fillStyle = '#155b93'; ctx.beginPath(); ctx.moveTo(x, 144); ctx.lineTo(x + 42, 144); ctx.lineTo(x + 42, 217); ctx.lineTo(x + 21, 232); ctx.lineTo(x, 217); ctx.fill();
    text('MC', x + 9, 173, '#e2f2da', 16); text('26', x + 12, 201, '#8ed0ac', 14);
  }
  rect(0, 432, 960, 68, '#d7b67e');
  for (let y = 439; y < 500; y += 12) { line(0, y, 960, y, '#97734345'); for (let x = (y % 3) * 70; x < 960; x += 160) line(x, y, x, y + 12, '#97734335'); }
  line(0, 434, 960, 434, '#f4f1d5', 4); line(0, 487, 960, 487, '#f7f3d9', 3);
  ctx.strokeStyle = '#f7f3d9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(700, 461, 90, 24, 0, 0, Math.PI * 2); ctx.stroke();
  if (grid) {
    for (let x = 0; x <= 15; x++) { line(X(x), 63, X(x), oy, '#ffffff35'); if (x % 2 === 0) text(String(x), X(x) - 4, oy + 20); }
    for (let y = 0; y <= 9; y++) { line(ox, Y(y), 918, Y(y), '#ffffff35'); text(String(y), ox - 23, Y(y) + 4); }
    text('y', ox - 23, 60); text('x', 927, oy + 4);
  }
  for (const box of level.obstacles) {
    const top = Math.max(17, Y(box.top)), bottom = Y(box.bottom);
    const left = X(box.x), width = box.width * scale;
    // A light halo separates obstacles from the gym's dark structural columns.
    rect(left - 4, top - 4, width + 8, bottom - top + 8, '#fffbea');
    rect(left, top, width, bottom - top, '#193d57');
    rect(left + 3, top + 3, width - 6, bottom - top - 6, '#f5b731');
    ctx.save();
    ctx.beginPath(); ctx.rect(left + 3, top + 3, width - 6, bottom - top - 6); ctx.clip();
    for (let y = top - width; y < bottom + width; y += 28) {
      line(left, y, left + width, y + width, '#493b25', 9);
    }
    ctx.restore();
    if (box.bottom > 0) {
      rect(X(box.x), bottom - 8, box.width * scale, 8, '#ffd15c');
      for (let x = X(box.x) + 4; x < X(box.x + box.width) - 5; x += 14) line(x, bottom - 7, x + 5, bottom - 1, '#193d57', 3);
      rect(X(box.x) - 4, bottom + 4, 124, 23, '#193d57');
      text(`CEILING y=${box.bottom}`, X(box.x) + 2, bottom + 20, '#fffbea', 12);
    } else {
      rect(left, top, width, 6, '#ffed91');
      const label = `WALL y=${box.top}`;
      const labelWidth = 142, labelX = left + width / 2 - labelWidth / 2;
      rect(labelX - 2, top - 37, labelWidth + 4, 30, '#fffbea');
      rect(labelX, top - 35, labelWidth, 26, '#193d57');
      text(label, labelX + 8, top - 16, '#fffbea', 16);
      line(left + width / 2, top - 9, left + width / 2, top, '#193d57', 3);
    }
  }
  const trajectory = (shot, color, dashed = false) => {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 12, 960, 421); ctx.clip();
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = dashed ? 3 : 2; ctx.setLineDash(dashed ? [5, 7] : []);
    for (let x = 0; x <= shot.end; x += .025) { const y = height(x, shot.a, shot.b); if (!x) ctx.moveTo(X(x), Y(y)); else ctx.lineTo(X(x), Y(y)); }
    ctx.stroke(); ctx.restore();
  };
  for (const shot of history) { trajectory(shot, '#ba615f99'); text('×', X(shot.end) - 5, Y(height(shot.end, shot.a, shot.b)) + 5, '#ad4945', 20); }
  if (valid) {
    trajectory({ a, b, end: level.preview }, '#f8ffe6', true);
    const p = -b / (2 * a), q = height(p, a, b);
    if (Y(q) > 18) {
      line(X(p) - 12, Y(q), X(p) + 12, Y(q), '#193d57', 8);
      line(X(p), Y(q) - 12, X(p), Y(q) + 12, '#193d57', 8);
      line(X(p) - 12, Y(q), X(p) + 12, Y(q), '#ffeb3b', 4);
      line(X(p), Y(q) - 12, X(p), Y(q) + 12, '#ffeb3b', 4);
      const labelX = Math.min(X(p) + 18, 812), labelY = Math.max(Y(q) - 32, 18);
      rect(labelX - 4, labelY - 2, 134, 26, '#193d57');
      text(`(${p.toFixed(1)}, ${q.toFixed(1)})`, labelX + 2, labelY + 17, '#fffbea', 16);
    }
  }
  const hx = X(level.x), hy = Y(level.y);
  rect(hx + 45, hy - 66, 8, 433 - hy + 66, '#215876'); rect(hx + 32, Y(level.y + 75 / scale), 12, 86 * verticalScale / scale, '#f5f7e9'); rect(hx + 35, hy - 36, 5, 30, '#256da4');
  for (let i = 0; i < 5; i++) line(hx + level.rim * scale * (-1 + i / 2), hy, hx - 17 + i * 8.5, hy + 35, '#f8fff2', 2);
  line(hx - 22, hy + 17, hx + 22, hy + 17, '#f8fff2', 2); text(`TARGET (${level.x}, ${level.y})`, hx - 86, hy - 91, '#164d6b', 12);
  rect(89, 363, 15, 56, '#173b5f'); rect(112, 363, 15, 56, '#173b5f'); rect(81, 417, 25, 14, '#f2f3df'); rect(112, 417, 28, 14, '#f2f3df');
  rect(84, 310, 45, 57, '#125c96'); rect(84, 350, 45, 9, '#5ecca0'); rect(89, 278, 30, 33, '#dba67c'); rect(86, 275, 35, 12, '#233e44');
  rect(123, Y(2) - 12, 21, 12, '#dba67c'); rect(136, Y(2) - 18, 12, 18, '#dba67c'); text('07', 94, 342, '#edf8de', 19); text('(0, 2)', 56, 261, '#28526a', 12);
  const pos = ball || { x: 0, y: 2 };
  ctx.save(); ctx.translate(X(pos.x), Y(pos.y)); ctx.rotate(pos.x * 2); ctx.fillStyle = '#e99c43'; ctx.strokeStyle = '#754c28'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(0, 0, radius * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  line(-9, 0, 9, 0, '#754c28', 1.5); line(0, -9, 0, 9, '#754c28', 1.5); ctx.restore();
  rect(hx - level.rim * scale, hy - 3, level.rim * 2 * scale, 5, '#df8140');
  if (success) { rect(342, 84, 257, 56, '#126249'); text('SWISH! NICE SHOT.', 360, 120, '#e8ffc8', 22); }
}

export default function Court(props) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    // Render sharply at device resolution without changing physics coordinates.
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    ref.current.width = 960 * ratio;
    ref.current.height = 500 * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw(ctx, props);
  }, [props]);
  return <canvas ref={ref} width="480" height="250" aria-label={`학교 체육관 옆면. 골대 (${props.level.x}, ${props.level.y}), 출발점 (0, 2). 점선은 예상 궤적입니다.`} />;
}
