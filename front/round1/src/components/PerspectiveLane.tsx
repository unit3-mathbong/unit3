import type { BowlResult, SplitProblem } from '../types';
import { cmToPct, laneWidthPct } from '../lane';
import { aimAtRow, aimDirection } from '../aim';
import aisle from '../../../shared/school-aisle.png';

// Screen pixels per percentage point, from .perspective-lane's aspect-ratio in index.css.
const LANE_ASPECT = 1200 / 896;

// The floor projection shares the aisle's vanishing point with the original lane.
function projectLane(x: number, y: number) {
  // Horizontal width and floor depth must share one perspective denominator.
  // A shorter depth scale moves the rack farther away along the same floor.
  const top = 53 + 39 / (1 + Math.max(-10, y) / 70);
  return { x: cmToPct(x, top), y: top, scale: laneWidthPct(top) / 105 };
}

export function PerspectiveLane({ pins, diameter, startX, arrowY, aim, result, elapsed }: {
  pins: NonNullable<SplitProblem['play_pins']>; diameter: number; startX: number; arrowY: number; aim: number;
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
  }) : [{ id: 0, x: startX, y: 0, tilt: 0, angle: 0 }, ...pins.map(pin => ({ ...pin, tilt: 0, angle: 0 }))];
  // Clip the ray at the lane edge before projecting, including horizontal throws.
  const { dx, dy } = aimDirection(aim);
  const edgeDistance = dx < 0 ? -startX / dx : dx > 0 ? (105 - startX) / dx : Infinity;
  const distance = Math.min(edgeDistance, dy > 0 ? 2 * arrowY / dy : Infinity);
  const near = projectLane(startX, 0);
  const markerX = aimAtRow(startX, aim, arrowY);
  const mark = projectLane(markerX ?? startX, arrowY);
  const guideEnd = projectLane(startX + distance * dx, distance * dy);
  // Where the ball is heading on the floor: its own drift once it is rolling, the aim before that.
  const [from, to] = [start?.bodies[0], end?.bodies[0]];
  const drift = from && to && (to.x !== from.x || to.y !== from.y) ? [to.x - from.x, to.y - from.y] : [dx, dy];
  return <div className="perspective-lane" style={{ backgroundImage: `url(${aisle})` }} aria-label="학교 복도 볼링 레인, 가로 좌표 0부터 105cm">
    <span className="arrow-row-label" style={{ top: `${mark.y}%` }}>화살표 줄</span>
    {!result && <svg className="aim-projection" style={{ zIndex: 1 }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M${near.x} ${near.y} L${guideEnd.x} ${guideEnd.y}`} />
      {markerX !== null && <circle cx={mark.x} cy={mark.y} r="1.3" />}
    </svg>}
    {bodies.sort((a, b) => b.y - a.y).map(body => {
      const point = projectLane(body.x, body.y);
      const ball = body.id === 0;
      // Pin artwork is 10% smaller; ball diameter is already the final visual size.
      const width = (ball ? diameter : 12 * .6823548) * point.scale;
      const original = pins.find(pin => pin.id === body.id);
      // Rolling away from the camera: the surface travels over the leading edge, one turn
      // per circumference, along the heading on screen rather than spinning in place.
      const roll = 100 * Math.hypot(body.x - startX, body.y) / (Math.PI * diameter) % 100;
      const ahead = projectLane(body.x + drift[0], body.y + drift[1]);
      const heading = Math.atan2((ahead.x - point.x) * LANE_ASPECT, point.y - ahead.y) * 180 / Math.PI;
      return <div key={body.id} className={`perspective-body ${ball ? 'is-ball' : 'is-pin'}`} style={{ left: `${point.x}%`, top: `${point.y}%`, width: `${width}%`, zIndex: Math.round(1000 - body.y) }}>
        <img src={ball ? '/sprites/ball.png' : '/sprites/pin.png'} alt={ball ? '볼링공' : `${body.id}번 핀, 중심 (${original?.x}, ${original?.y})cm`} style={{ transformOrigin: ball ? undefined : '50% 100%', transform: ball ? undefined : `rotate(${body.tilt * (Math.sin(body.angle) < 0 ? -85 : 85)}deg) scaleY(${1 - body.tilt * .35})` }} />
        {ball && <span className="ball-skin" aria-hidden="true" style={{ transform: `rotate(${heading}deg)` }}>
          <img src="/sprites/ball.png" alt="" style={{ transform: `translateY(${-roll}%)` }} />
          <img src="/sprites/ball.png" alt="" style={{ transform: `translateY(${100 - roll}%)` }} />
        </span>}
      </div>;
    })}
    <div className="perspective-scale">{[0, 25, 50, 75, 105].map(x => <span key={x} style={{ left: `${projectLane(x, 0).x}%` }}>{x}</span>)}</div>
  </div>;
}
