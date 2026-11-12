import type { PointerEvent } from 'react';
import type { BowlResult, SplitProblem } from '../types';
import { cmToPct, firstHit, laneWidthPct, pctToCm } from '../lane';
import aisle from '../../../shared/school-aisle.webp';

const HINT_CM = 25; // 튕김 방향 선 길이

// The floor projection shares the aisle's vanishing point with the original lane.
function projectLane(x: number, y: number) {
  // Horizontal width and floor depth must share one perspective denominator.
  // A shorter depth scale moves the rack farther away along the same floor.
  const top = 53 + 39 / (1 + Math.max(-10, y) / 70);
  return { x: cmToPct(x, top), y: top, scale: laneWidthPct(top) / 105 };
}

export function PerspectiveLane({ pins, diameter, aim, result, elapsed, view = 'perspective', onAim }: {
  pins: NonNullable<SplitProblem['play_pins']>; diameter: number; startX: number; arrowY: number; aim: number;
  result: BowlResult | null; elapsed: number; view?: 'perspective' | 'top'; onAim?: (x: number) => void;
}) {
  // Horizontal drag on the lane sets the ball's start X; vertical swipes still scroll the page.
  const drag = (toCm: (event: PointerEvent<Element>) => number) => {
    if (!onAim) return {};
    const aimAt = (event: PointerEvent<Element>) => onAim(Math.min(105, Math.max(0, Math.round(toCm(event)))));
    return {
      className: 'is-draggable',
      onPointerDown: (event: PointerEvent<Element>) => { event.currentTarget.setPointerCapture(event.pointerId); aimAt(event); },
      onPointerMove: (event: PointerEvent<Element>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) aimAt(event); },
    };
  };
  const topDrag = drag(event => {
    const matrix = (event.currentTarget as SVGSVGElement).getScreenCTM();
    return matrix ? (event.clientX - matrix.e) / matrix.a : aim;
  });
  const laneDrag = drag(event => {
    const box = event.currentTarget.getBoundingClientRect();
    return pctToCm((event.clientX - box.left) / box.width * 100);
  });
  const frames = result?.frames;
  const index = frames ? Math.max(0, frames.findIndex(frame => frame.t >= elapsed)) : 0;
  const end = frames?.[elapsed >= (frames.at(-1)?.t ?? 0) ? frames.length - 1 : index];
  const start = frames?.[Math.max(0, index - 1)];
  const mix = start && end && end.t > start.t ? Math.min(1, Math.max(0, (elapsed - start.t) / (end.t - start.t))) : 1;
  const bodies = end ? end.bodies.map((body, i) => {
    const previous = start?.bodies[i] ?? body;
    return { ...body, x: previous.x + (body.x - previous.x) * mix, y: previous.y + (body.y - previous.y) * mix,
      tilt: previous.tilt + (body.tilt - previous.tilt) * mix };
  }) : [{ id: 0, x: aim, y: 0, tilt: 0, angle: 0 }, ...pins.map(pin => ({ ...pin, tilt: 0, angle: 0 }))];
  const hint = result ? null : firstHit(pins, aim, diameter);
  if (view === 'top') return <svg {...topDrag} className={`top-lane ${topDrag.className ?? ''}`} viewBox="-18 -20 145 190" role="img" aria-label="위에서 본 볼링 좌표평면, 10cm 격자">
    <rect x="0" y="0" width="105" height="140" fill="#fff3d5" />
    {Array.from({length:11},(_,i)=>i*10).map(x=><g key={`x${x}`}><path className="lane-grid-line" d={`M${x} 0V140`} /><text x={x} y="150" textAnchor="middle">{x}</text></g>)}
    {Array.from({length:15},(_,i)=>i*10).map(y=><g key={`y${y}`}><path className="lane-grid-line" d={`M0 ${140-y}H105`} /><text x="-3" y={142-y} textAnchor="end">{y}</text></g>)}
    <path className="lane-axis" d="M0 0V140H110" /><text x="110" y="151">X</text><text x="-4" y="-6">Y</text>
    {!result && <path className="lane-trajectory" d={`M${aim} 140V0`} />}
    {/* 처음 맞는 핀 하나가 튕기는 방향. 핀보다 먼저 그려 핀 그림 뒤에 깔린다. */}
    {hint && <line className="pin-hint" x1={hint.x} y1={140 - hint.y} x2={hint.x + hint.dx * HINT_CM} y2={140 - hint.y - hint.dy * HINT_CM} />}
    {bodies.map(body=><g key={body.id} transform={`translate(${body.x} ${140-body.y})`}>
      {body.id===0 ? <circle r={diameter/2} fill="#245e89" stroke="#193d57" strokeWidth=".8" /> : <g transform={`rotate(${body.tilt * 85})`}><rect x="-5" y="-6" width="10" height="12" fill="#fffdf4" stroke="#193d57" strokeWidth=".8" /><path d="M-5 -3H5M0 -6V6" stroke="#39965b" strokeWidth="2" /></g>}
      <text textAnchor="middle" y="1.5" fill={body.id===0?'white':'#193d57'}>{body.id===0?'공':body.id}</text>
    </g>)}
    {!result && pins.map(pin=><text key={pin.id} x={pin.x} y={140-pin.y-9} textAnchor="middle">({pin.x}, {pin.y})</text>)}
    <text x="52" y="163" textAnchor="middle">좌표 단위 cm · 공 출발 ({aim}, 0)</text>
  </svg>;
  const [from, to] = [start?.bodies[0], end?.bodies[0]];
  const drift = from && to && (to.x !== from.x || to.y !== from.y) ? [to.x-from.x,to.y-from.y] : [0,1];
  const near = projectLane(aim, 0), far = projectLane(aim, 140);
  return <div {...laneDrag} className={`perspective-lane ${laneDrag.className ?? ''}`} style={{ backgroundImage: `url(${aisle})` }} aria-label="학교 복도 볼링 좌표평면">
    <svg className="floor-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="바닥 X Y 좌표축과 10cm 격자">
      {Array.from({length:11},(_,i)=>i*10).map(x=>{const a=projectLane(x,0),b=projectLane(x,140);return <g key={`x${x}`}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} /><text x={a.x} y={a.y+3}>{x}</text></g>;})}
      {Array.from({length:15},(_,i)=>i*10).map(y=>{const a=projectLane(0,y),b=projectLane(105,y);return <g key={`y${y}`}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />{y%20===0&&<text x={a.x-2} y={a.y}>{y}</text>}</g>;})}
      <path className="lane-axis" d={`M${projectLane(0,140).x} ${projectLane(0,140).y}L${projectLane(0,0).x} 92L${projectLane(105,0).x} 92`} />
      <text x="90" y="96">X</text><text x="32" y="64">Y</text>
    </svg>
    {!result && <svg className="aim-projection" style={{zIndex:1}} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M${near.x} ${near.y}L${far.x} ${far.y}`} /></svg>}
    {bodies.sort((a, b) => b.y - a.y).map(body => {
      const point = projectLane(body.x, body.y);
      const ball = body.id === 0;
      // Pin artwork is 10% smaller; ball diameter is already the final visual size.
      const width = (ball ? diameter : 12) * point.scale;
      const original = pins.find(pin => pin.id === body.id);
      // Rolling away from the camera: the surface travels over the leading edge, one turn
      // per circumference, along the heading on screen rather than spinning in place.
      // Integrate the travelled path, including deflection, rather than displacement.
      let travelled = 0;
      let previous = frames?.[0]?.bodies.find(item => item.id === 0);
      for (const frame of frames ?? []) {
        if (frame.t > elapsed) break;
        const current = frame.bodies.find(item => item.id === 0);
        if (previous && current) travelled += Math.hypot(current.x - previous.x, current.y - previous.y);
        previous = current;
      }
      if (ball && previous) travelled += Math.hypot(body.x - previous.x, body.y - previous.y);
      const roll = 100 * travelled / (Math.PI * diameter) % 100;
      const ahead = projectLane(body.x + drift[0], body.y + drift[1]);
      const heading = Math.atan2((ahead.x - point.x) * (1200 / 896), point.y - ahead.y) * 180 / Math.PI;
      return <div key={body.id} className={`perspective-body ${ball ? 'is-ball' : 'is-pin'}`} style={{ left: `${point.x}%`, top: `${point.y}%`, width: `${width}%`, zIndex: Math.round(1000 - body.y) }}>
        <img src={ball ? '/sprites/ball.png' : '/sprites/milk-carton.svg'} alt={ball ? '볼링공' : `${body.id}번 우유곽 핀, 중심 (${original?.x}, ${original?.y})cm`} style={{ transformOrigin: ball ? undefined : '50% 100%', transform: ball ? undefined : `rotate(${body.tilt * (Math.sin(body.angle) < 0 ? -85 : 85)}deg) scaleY(${1 - body.tilt * .35})` }} />
        {ball && <span className="ball-skin" aria-hidden="true" style={{ transform: `rotate(${heading}deg)` }}>
          <img src="/sprites/ball.png" alt="" style={{ transform: `translateY(${-roll}%)` }} />
          <img src="/sprites/ball.png" alt="" style={{ transform: `translateY(${100 - roll}%)` }} />
        </span>}
      </div>;
    })}
    <div className="perspective-scale">{[0, 25, 50, 75, 105].map(x => <span key={x} style={{ left: `${projectLane(x, 0).x}%` }}>{x}</span>)}</div>
  </div>;
}
