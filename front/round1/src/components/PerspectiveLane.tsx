import type { BowlResult, SplitProblem } from '../types';
import { cmToPct, laneWidthPct } from '../lane';
import aisle from '../../../shared/school-aisle.png';

// The floor projection shares the aisle's vanishing point with the original lane.
function projectLane(x: number, y: number) {
  // Horizontal width and floor depth must share one perspective denominator.
  // A shorter depth scale moves the rack farther away along the same floor.
  const top = 53 + 39 / (1 + Math.max(-10, y) / 70);
  return { x: cmToPct(x, top), y: top, scale: laneWidthPct(top) / 105 };
}

export function PerspectiveLane({ pins, diameter, aim, result, elapsed, view = 'perspective' }: {
  pins: NonNullable<SplitProblem['play_pins']>; diameter: number; startX: number; arrowY: number; aim: number;
  result: BowlResult | null; elapsed: number; view?: 'perspective' | 'top';
}) {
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
  if (view === 'top') return <svg className="top-lane" viewBox="-18 -20 145 190" role="img" aria-label="위에서 본 볼링 좌표평면, 10cm 격자">
    <rect x="0" y="0" width="105" height="140" fill="#fff3d5" />
    {Array.from({length:11},(_,i)=>i*10).map(x=><g key={`x${x}`}><path className="lane-grid-line" d={`M${x} 0V140`} /><text x={x} y="150" textAnchor="middle">{x}</text></g>)}
    {Array.from({length:15},(_,i)=>i*10).map(y=><g key={`y${y}`}><path className="lane-grid-line" d={`M0 ${140-y}H105`} /><text x="-3" y={142-y} textAnchor="end">{y}</text></g>)}
    <path className="lane-axis" d="M0 0V140H110" /><text x="110" y="151">X</text><text x="-4" y="-6">Y</text>
    {!result && <path className="lane-trajectory" d={`M${aim} 140V0`} />}
    {bodies.map(body=><g key={body.id} transform={`translate(${body.x} ${140-body.y})`}>
      <circle r={body.id===0?diameter/2:6} fill={body.id===0?'#245e89':body.tilt>0?'#e9b7a1':'#fff'} stroke="#193d57" strokeWidth=".8" />
      <text textAnchor="middle" y="1.5" fill={body.id===0?'white':'#193d57'}>{body.id===0?'공':body.id}</text>
    </g>)}
    {!result && pins.map(pin=><text key={pin.id} x={pin.x} y={140-pin.y-9} textAnchor="middle">({pin.x}, {pin.y})</text>)}
    <text x="52" y="163" textAnchor="middle">좌표 단위 cm · 공 출발 ({aim}, 0)</text>
  </svg>;
  const near = projectLane(aim, 0), far = projectLane(aim, 140);
  return <div className="perspective-lane" style={{ backgroundImage: `url(${aisle})` }} aria-label="학교 복도 볼링 좌표평면">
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
      return <div key={body.id} className={`perspective-body ${ball ? 'is-ball' : 'is-pin'}`} style={{ left: `${point.x}%`, top: `${point.y}%`, width: `${width}%`, zIndex: Math.round(1000 - body.y) }}>
        <img src={ball ? '/sprites/ball.png' : '/sprites/pin.png'} alt={ball ? '볼링공' : `${body.id}번 핀, 중심 (${original?.x}, ${original?.y})cm`} style={{ transformOrigin: ball ? undefined : '50% 100%', transform: ball ? `rotate(${body.y * 5}deg)` : `rotate(${body.tilt * (Math.sin(body.angle) < 0 ? -85 : 85)}deg) scaleY(${1 - body.tilt * .35})` }} />
      </div>;
    })}
    <div className="perspective-scale">{[0, 25, 50, 75, 105].map(x => <span key={x} style={{ left: `${projectLane(x, 0).x}%` }}>{x}</span>)}</div>
  </div>;
}
