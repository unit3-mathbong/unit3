import { PIN_POSITIONS, PIN_ROW_PCT, cmToPct } from "../lane";

interface LaneViewProps {
  pinShift?: number;
  pins: number[];
  target: number;
  direction: "left" | "right";
  ballDiameter: number;
  ballX: number | null;
  fallen: number[];
  onBallArrived: () => void;
}

const BALL_START_PCT = 50;
const BALL_START_TOP_PCT = 78;
const BALL_END_TOP_PCT = 22;
export const ROLL_MS = 1500;

export function LaneView({
  pinShift = 0,
  pins,
  target,
  direction,
  ballX,
  fallen,
  onBallArrived,
}: LaneViewProps) {
  const thrown = ballX !== null;
  return (
    <div
      className="relative mx-auto aspect-[4/3] w-full max-w-2xl overflow-hidden bg-cover"
      style={{ backgroundImage: "url('/hallway.svg')", imageRendering: "pixelated" }}
      data-testid="lane"
    >
      <div className="pin-deck" aria-hidden="true" />
      {pins.map((pin) => (
        <img
          key={pin}
          data-testid={`pin-${pin}`}
          src={fallen.includes(pin) ? "/sprites/pin-down.png" : "/sprites/pin.png"}
          alt={`${pin}번 핀`}
          className={`pixel absolute h-10 w-auto -translate-x-1/2 ${fallen.includes(pin) ? `pin-flying-${direction}` : ""}`}
          style={{ left: `${cmToPct(PIN_POSITIONS[pin] + pinShift)}%`, top: `${PIN_ROW_PCT[pin]}%`, animationDelay: `${pin === target ? 0 : 130 + pins.indexOf(pin) * 100}ms` }}
        />
      ))}
      {fallen.length > 0 && <span className="pin-impact" role="status">{fallen.length === pins.length ? "SPARE!" : "HIT!"}</span>}

      <span
        data-testid="direction-arrow"
        className="absolute -translate-x-1/2 text-2xl text-orange-600"
        style={{
          left: `${cmToPct(PIN_POSITIONS[target] + pinShift) + (direction === "left" ? -6 : 6)}%`,
          top: `${PIN_ROW_PCT[target] + 8}%`,
        }}
      >
        {direction === "left" ? "←" : "→"}
      </span>

      <img
        src="/sprites/ball.png"
        alt="볼링공"
        className="pixel absolute h-12 w-12 -translate-x-1/2"
        style={{
          left: `${thrown ? cmToPct(ballX) : BALL_START_PCT}%`,
          top: `${thrown ? BALL_END_TOP_PCT : BALL_START_TOP_PCT}%`,
          transition: `left ${ROLL_MS}ms linear, top ${ROLL_MS}ms linear`,
        }}
        onTransitionEnd={onBallArrived}
      />

      <div className="absolute inset-x-0 bottom-0 h-6 bg-neutral-900/90">
        {[0, 25, 50, 75, 105].map((cm) => (
          <span
            key={cm}
            className="absolute -translate-x-1/2 text-xs text-amber-300"
            style={{ left: `${cmToPct(cm)}%` }}
          >
            {cm}
          </span>
        ))}
      </div>
    </div>
  );
}
