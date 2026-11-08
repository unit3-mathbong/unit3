"""Straight throws with deterministic pin-to-pin collisions, in centimetres."""
import math
import random

PINS = tuple(
    {"id": row * (row + 1) // 2 + column + 1,
     "x": 53 + (column - row / 2) * 20, "y": 70 + row * 18}
    for row in range(4) for column in range(row + 1)
)


ALL_PINS = [pin['id'] for pin in PINS]
START_X = 53
ARROW_RATIO = 5
ARROW_Y = PINS[-1]['y'] / ARROW_RATIO

SPLIT_PRESETS = (
    (5, 7), (5, 10), (1, 7), (1, 10),
    (1, 2, 7), (1, 3, 10), (4, 5, 7), (5, 6, 10),
)
RACK_POOL = (tuple(ALL_PINS), *SPLIT_PRESETS)
RACK_POINTS = 10
PLAY_BALL_SCALE = .66
PLAY_BALL_VISUAL_SCALE = .9375
# The ball's contact disc is a touch smaller than the ball it draws, so a pin goes over when the
# sprites meet rather than just before. Display size is unchanged; the gutter line still uses the
# declared diameter, which is the rule the screen states.
BALL_COLLISION_SCALE = .97
PIT_Y = PINS[-1]['y']  # the lane ends at the back row; past it the ball drops into the pit
FLOOR_MARGIN = 20.  # cm past a lane edge: far enough for a gutter ball to leave the drawn floor
SETTLE = .6  # seconds a struck pin needs to finish tipping over
# Angular acceleration at full lean. A struck pin goes flat in .708s; 2 * 38 gave .775s, slow
# enough that pins floated down. This sets the fall rate only -- the 38 in the moment of inertia
# below is the pin's modelled length for how hard an impact spins it, a different quantity.
# Larger denominator = slower fall.
PIN_FALL_RATE = 3 * 981 / (2 * 32)
PIT_ROLL = .5  # seconds the ball keeps rolling past the pins before the replay cuts


def new_racks(rng: random.Random | None = None) -> list[list[int]]:
    rng = rng or random.Random()
    return [list(ALL_PINS), *[list(rack) for rack in rng.sample(SPLIT_PRESETS, 2)]]


def aim_direction(aim: int) -> tuple[float, float]:
    """Degrees from left through straight ahead to right, with exact axes."""
    if aim == 0:
        return -1., 0.
    if aim == 90:
        return 0., 1.
    if aim == 180:
        return 1., 0.
    radians = math.radians(aim)
    return -math.cos(radians), math.sin(radians)


def back_row_x(aim: int) -> float | None:
    dx, dy = aim_direction(aim)
    # Horizontal throws never reach the back row.
    return START_X + PINS[-1]['y'] * dx / dy if dy > 0 else None


def throw_points(rack: list[int], fallen: list[int]) -> int:
    return RACK_POINTS * len(fallen) // len(rack)


def simulate(aim: int, diameter: float, standing: list[int] | None = None) -> dict:
    """Fixed-step disc impulses on the floor; perspective is rendering only.

    Pins tip after an impact impulse, but remain collidable while sliding.
    This is a planar arcade model, not a full 3D rigid-body simulation.
    """
    dt = 1 / 120
    standing = ALL_PINS if standing is None else standing
    landing = float(aim)
    gutter = landing is None or landing - diameter / 2 < 0 or landing + diameter / 2 > 105
    # Equal drag on both velocity components preserves the aim slope until impact.
    bodies = [dict(id=0, x=float(aim), y=0., vx=0., vy=105., r=diameter * BALL_COLLISION_SCALE / 2,
                   mass=6., fallen=False, tilt=0., angle=0.)]
    bodies += [dict(**pin, vx=0., vy=0., r=6., mass=1.6, fallen=False, tilt=0., angle=0., omega=0.)
               for pin in PINS if pin['id'] in standing]
    frames = []
    contacts = []
    for step in range(481):
        if step % 4 == 0:
            frames.append({"t": round(step * dt, 4), "bodies": [
                {key: round(body[key], 4) for key in ('id', 'x', 'y', 'tilt', 'angle')}
                for body in bodies]})
        if step == 480:
            break
        for body in bodies:
            body['x'] += body['vx'] * dt
            body['y'] += body['vy'] * dt
            if body['id'] == 0:
                drag = math.exp(-.12 * dt)
            else:
                # Coulomb friction brings pins to rest instead of letting them drift forever.
                speed = math.hypot(body['vx'], body['vy'])
                friction = 65. if body['tilt'] >= .95 else 28.
                drag = max(0., 1 - friction * dt / speed) if speed else 0.
                if body['fallen'] and body['tilt'] < 1:
                    theta = body['tilt'] * math.pi / 2
                    # Gravity accelerates the fall about the base (length in cm).
                    body['omega'] += (PIN_FALL_RATE * math.sin(theta) - 1.4 * body['omega']) * dt
                    body['tilt'] = min(1., body['tilt'] + body['omega'] * dt / (math.pi / 2))
                    if body['tilt'] == 1:
                        body['omega'] = 0.
                        body['vx'] *= .65
                        body['vy'] *= .65
            body['vx'] *= drag
            body['vy'] *= drag
        # Solve simultaneous contacts from one velocity snapshot. Applying each
        # impulse immediately would favour one side of a symmetric pin rack.
        changes = [[0., 0., 0., 0.] for _ in bodies]
        impacts = []
        for i, a in enumerate(bodies):
            for j in range(i + 1, len(bodies)):
                b = bodies[j]
                if gutter and a['id'] == 0:
                    continue
                # A ball can roll over a fully flattened pin instead of bulldozing it.
                if a['id'] == 0 and b['tilt'] >= .95:
                    continue
                dx, dy = b['x'] - a['x'], b['y'] - a['y']
                distance = math.hypot(dx, dy)
                if distance >= a['r'] + b['r']:
                    continue
                nx, ny = (dx / distance, dy / distance) if distance > 1e-8 else (1., 0.)
                inverse = 1 / a['mass'] + 1 / b['mass']
                correction = max(0., a['r'] + b['r'] - distance - .001) / inverse
                changes[i][2] -= nx * correction / a['mass']
                changes[i][3] -= ny * correction / a['mass']
                changes[j][2] += nx * correction / b['mass']
                changes[j][3] += ny * correction / b['mass']
                speed = (b['vx'] - a['vx']) * nx + (b['vy'] - a['vy']) * ny
                if speed >= 0:
                    continue
                restitution = .38 if a['id'] == 0 else .3
                impulse = -(1 + restitution) * speed / inverse
                changes[i][0] -= impulse * nx / a['mass']
                changes[i][1] -= impulse * ny / a['mass']
                changes[j][0] += impulse * nx / b['mass']
                changes[j][1] += impulse * ny / b['mass']
                impacts.append((a, b, impulse, nx, ny))
        for body, (vx, vy, x, y) in zip(bodies, changes):
            body['vx'] += vx
            body['vy'] += vy
            body['x'] += x
            body['y'] += y
        for a, b, impulse, nx, ny in impacts:
            for body, sign in ((a, -1), (b, 1)):
                if body['id'] and not body['fallen'] and impulse / body['mass'] > 8:
                    body['fallen'] = True
                    body['omega'] = min(5., impulse * 18 / (body['mass'] * 38 ** 2 / 3))
                    body['tilt'] = .025
                    body['angle'] = math.atan2(sign * nx, sign * ny)
                    contacts.append({"pin": body['id'], "from": b['id'] if body is a else a['id'], "t": round((step + 1) * dt, 4)})
    # Replay only the part worth watching: the ball rolls on a little past the pins before
    # the cut, a gutter ball cuts as soon as it leaves the drawn floor, and either way the
    # last pin it touched gets time to finish falling.
    gone = next((frame['t'] + (PIT_ROLL if frame['bodies'][0]['y'] > PIT_Y else 0.)
                 for frame in frames
                 if frame['bodies'][0]['y'] > PIT_Y
                 or not -FLOOR_MARGIN <= frame['bodies'][0]['x'] <= 105 + FLOOR_MARGIN),
                frames[-1]['t'])
    end = max(gone, max((contact['t'] for contact in contacts), default=0.) + SETTLE)
    frames = [frame for frame in frames if frame['t'] <= end]
    return {"fallen": [b['id'] for b in bodies if b['id'] and b['fallen']],
            "frames": frames, "contacts": contacts, "duration": frames[-1]['t'], "gutter": gutter}


def throw(aim: int, diameter: float, standing: list[int] | None = None) -> list[int]:
    return simulate(aim, diameter, standing)['fallen']
