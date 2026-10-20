import type { BowlResult, SplitProblem } from '../types';
import { cmToPct, laneWidthPct } from '../lane';
import aisle from '../../../shared/school-aisle.png';

// The floor projection shares the aisle's vanishing point with the original lane.
function project(x: number, y: number) {
  const top = 53 + 39 / (1 + Math.max(-10, y) / 70);
  return { x: cmToPct(x, top), y: top, scale: laneWidthPct(top) / 105 };
}

export function PerspectiveLane({ pins, diameter, position, result, elapsed }: {
  pins: NonNullable<SplitProblem['play_pins']>; diameter: number; position: number;
  result: BowlResult | null; elapsed: number;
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
  }) : [{ id: 0, x: position, y: 0, tilt: 0, angle: 0 }, ...pins.map(pin => ({ ...pin, tilt: 0, angle: 0 }))];
  const near = project(position, 0), far = project(position, 160);
  return <div className="perspective-lane" style={{ backgroundImage: `url(${aisle})` }} aria-label="학교 복도 볼링 레인, 가로 좌표 0부터 105cm">
    {!result && <svg className="aim-projection" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M${near.x} ${near.y} L${far.x} ${far.y}`} /></svg>}
    {bodies.sort((a, b) => b.y - a.y).map(body => {
      const point = project(body.x, body.y);
      const ball = body.id === 0;
      const width = (ball ? diameter : 12) * point.scale;
      const original = pins.find(pin => pin.id === body.id);
      return <div key={body.id} className={`perspective-body ${ball ? 'is-ball' : 'is-pin'}`} style={{ left: `${point.x}%`, top: `${point.y}%`, width: `${width}%`, zIndex: Math.round(1000 - body.y) }}>
        <img src={ball ? '/sprites/ball.png' : '/sprites/pin.png'} alt={ball ? '볼링공' : `${body.id}번 핀, 중심 (${original?.x}, ${original?.y})cm`} style={{ transform: ball ? `rotate(${body.y * 5}deg)` : `rotate(${body.tilt * (Math.sin(body.angle) < 0 ? -85 : 85)}deg) scaleY(${1 - body.tilt * .35})` }} />
        {!ball && body.tilt < .2 && <span>{body.id}</span>}
      </div>;
    })}
    <div className="perspective-scale">{[0, 25, 50, 75, 105].map(x => <span key={x} style={{ left: `${project(x, 0).x}%` }}>{x}</span>)}</div>
  </div>;
}
