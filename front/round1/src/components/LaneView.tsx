import { BALL_START_TOP_PCT, LANE_WIDTH_CM, PIN_POSITIONS, PIN_RADIUS_CM, cmToPct, laneWidthPct } from "../lane";
import schoolAisle from "../../../shared/school-aisle.webp";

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

export const ROLL_MS = 1500;

export function LaneView({
  pinShift = 0,
  pins,
  target,
  direction,
  ballDiameter,
  ballX,
  fallen,
  onBallArrived,
}: LaneViewProps) {
  const thrown = ballX !== null;
  const pinRow = (pin: number) => pin === target ? 72 : 67;
  const ballTop = thrown ? pinRow(target) : BALL_START_TOP_PCT;
  return (
    <div
      className="bowling-lane relative mx-auto w-full max-w-2xl overflow-hidden bg-cover"
      style={{ backgroundImage: `url(${schoolAisle})`, aspectRatio: "1200 / 896" }}
      data-testid="lane"
    >
      {pins.map((pin) => (
        <img
          key={pin}
          data-testid={`pin-${pin}`}
          src={fallen.includes(pin) ? "/sprites/pin-down.png" : "/sprites/pin.png"}
          alt={`${pin}번 핀`}
          className={`pixel absolute -translate-x-1/2 -translate-y-full ${fallen.includes(pin) ? `pin-flying-${direction}` : ""}`}
          style={{ left: `${cmToPct(PIN_POSITIONS[pin] + pinShift, pinRow(pin))}%`, top: `${pinRow(pin)}%`, width: `${2 * PIN_RADIUS_CM / LANE_WIDTH_CM * laneWidthPct(pinRow(pin))}%`, zIndex: pinRow(pin), animationDelay: `${pin === target ? 0 : 130 + pins.indexOf(pin) * 100}ms` }}
        />
      ))}
      {fallen.length > 0 && <span className="pin-impact" role="status">{fallen.length === pins.length ? "SPARE!" : "HIT!"}</span>}

      <span
        data-testid="direction-arrow"
        className="absolute -translate-x-1/2 -translate-y-full whitespace-nowrap text-sm text-orange-600"
        aria-label={`핀을 ${direction === "left" ? "왼쪽" : "오른쪽"}으로 보내세요`}
        style={{
          left: `${cmToPct(PIN_POSITIONS[target] + pinShift, pinRow(target))}%`,
          top: `${pinRow(target) - 18}%`,
          zIndex: 100,
        }}
      >
        {direction === "left" ? "← 왼쪽" : "오른쪽 →"}
      </span>

      <img
        src="/sprites/ball.png"
        alt="볼링공"
        className="pixel absolute -translate-x-1/2 -translate-y-full"
        style={{
          left: `${cmToPct(thrown ? ballX : LANE_WIDTH_CM / 2, ballTop)}%`,
          top: `${ballTop}%`,
          width: `${ballDiameter / LANE_WIDTH_CM * laneWidthPct(ballTop)}%`,
          zIndex: ballTop,
          transition: `left ${ROLL_MS}ms linear, top ${ROLL_MS}ms linear, width ${ROLL_MS}ms linear`,
        }}
        onTransitionEnd={(event) => {
          if (thrown && event.propertyName === "top") onBallArrived();
        }}
      />

      <div className="absolute inset-x-0 bottom-0 h-6 bg-neutral-900/90">
        {[0, 25, 50, 75, 105].map((cm) => (
          <span
            key={cm}
            className="absolute -translate-x-1/2 text-xs text-amber-300"
            style={{ left: `${cmToPct(cm, BALL_START_TOP_PCT)}%` }}
          >
            {cm}
          </span>
        ))}
      </div>
    </div>
  );
}
