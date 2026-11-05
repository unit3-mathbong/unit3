import math
import random


def generate_rounds(seed):
    rng = random.Random(str(seed))
    levels = []
    for index in range(3):
        while True:
            p, q = rng.randint(45, 65) / 10, rng.randint(58, 78) / 10
            a, b = (2 - q) / p ** 2, -2 * (2 - q) / p
            x = round(rng.uniform(p + 2.5, min(13, p * 1.8)), 1)
            y = round(height(x, a, b), 1)
            if not 2.8 <= y <= 5:
                continue
            wall_x = round(rng.uniform(2.5, p - 1), 1)
            wall_top = round(min(height(wall_x - .2, a, b), height(wall_x + .8, a, b)) - rng.uniform(.5, 1.1), 1)
            obstacles = [(wall_x, .6, 0, wall_top)]
            if index > 0:
                obstacles.append((round(p - .5, 1), 1.5, round(q + .6, 1), math.inf))
            if index > 1:
                wx = round(x - 1.5, 1)
                obstacles.append((wx, .5, 0, round(height(wx + .7, a, b) - .7, 1)))
            defenders = [{"x": wx, "width": .7, "height": round(rng.uniform(2.7, 3.4), 2),
                          "travel": round(rng.uniform(1.8, 2.8), 2), "motionSeed": rng.randrange(1, 2**32),
                          "minX": 1.2, "maxX": x - 1,
                          "jumpHeight": round(rng.uniform(2.5, 3.3), 2)}
                         for wx, _, bottom, _ in obstacles if bottom == 0]
            level = {"x": x, "y": y, "rim": [.62, .54, .48][index],
                     "obstacles": [box for box in obstacles if box[2] > 0], "defenders": defenders}
            if evaluate(a, b, level)['success']:
                levels.append(level)
                break
    return levels

RADIUS = 0.24
ROUNDS = [
    {"x": 9, "y": 3.5, "rim": .62, "obstacles": [(4, .6, 0, 4.8)]},
    {"x": 11, "y": 4.5, "rim": .54, "obstacles": [(4, .6, 0, 5.2), (6, 2, 7.2, math.inf)]},
    {"x": 13, "y": 4, "rim": .48, "obstacles": [(5, .6, 0, 5.6), (7, 2, 7.3, math.inf), (10, .6, 0, 4.9)]},
]


def height(x, a, b, c=2):
    return a * x * x + b * x + c


def motion_random(seed, index):
    value = (seed ^ ((index + 1) * 0x9E3779B9)) & 0xFFFFFFFF
    value = ((value ^ (value >> 16)) * 0x7FEB352D) & 0xFFFFFFFF
    value = ((value ^ (value >> 15)) * 0x846CA68B) & 0xFFFFFFFF
    return (value ^ (value >> 16)) / 4294967296


def defender_box(defender, t):
    # Indexed randomness permits exact replay at any time without a growing log.
    seed = defender["motionSeed"]
    segment = int(max(0, t) / .85)
    u = max(0, t) / .85 - segment
    low = max(defender["minX"], defender["x"] - defender["travel"])
    high = min(defender["maxX"], defender["x"] + defender["travel"])
    start, end = motion_random(seed, segment), motion_random(seed, segment + 1)
    x = low + (high - low) * (start + (end - start) * u * u * (3 - 2 * u))
    window = int(max(0, t) / 2.4)
    age = t - window * 2.4 - (.1 + motion_random(seed, window * 3 + 1000000) * 1.1)
    duration = .85 + motion_random(seed, window * 3 + 1000001) * .3
    peak = defender["jumpHeight"] * (.85 + .3 * motion_random(seed, window * 3 + 1000002))
    lift = peak * math.sin(math.pi * age / duration) if 0 <= age < duration else 0
    return (x, defender["width"], lift, lift + defender["height"], "wall", .55)


def evaluate(a, b, level, start_time=0):
    dt, rim_radius = 1 / 480, .055
    gravity = -2 * a * 6.25 ** 2
    boxes = [(x, width, bottom, top, "wall", .55) for x, width, bottom, top in level["obstacles"]]
    boxes.append((level["x"] + 32/49, 12/49, level["y"] - 11/49, level["y"] + 75/49, "board", .72))
    x, y, vx, vy = 0., 2., 6.25, b * 6.25
    success = perfect = bank = rim_hit = deflected = dead = False
    end = 15.5

    def contact(nx, ny, depth, bounce, kind):
        nonlocal x, y, vx, vy, bank, rim_hit, deflected, dead
        x += nx * (depth + 1e-8)
        y += ny * (depth + 1e-8)
        velocity = vx * nx + vy * ny
        if velocity >= 0:
            return
        vx -= (1 + bounce) * velocity * nx
        vy -= (1 + bounce) * velocity * ny
        if kind == "board":
            bank = True
        if kind == "rim":
            rim_hit = True
        # Defenders and obstacles deflect the ball instead of ending the shot: a
        # deflected ball that still drops through the hoop scores, for less. The
        # floor and the side walls end it where it lands, as before.
        if kind == "wall":
            deflected = True
        if kind in ("floor", "boundary"):
            dead = True

    for step in range(9601):
        moving_boxes = [defender_box(defender, step * dt + start_time) for defender in level.get("defenders", [])]
        old_x, old_y = x, y
        x += vx * dt
        y += vy * dt - gravity * dt * dt / 2
        vy -= gravity * dt
        for _ in range(3):
            for left, width, bottom, top, kind, bounce in [*boxes, *moving_boxes]:
                cx, cy = max(left, min(left + width, x)), max(bottom, min(top, y))
                dx, dy = x - cx, y - cy
                distance = math.hypot(dx, dy)
                if distance >= RADIUS:
                    continue
                if distance > 1e-10:
                    contact(dx / distance, dy / distance, RADIUS - distance, bounce, kind)
                else:
                    sides = sorted([(x-left, -1, 0), (left+width-x, 1, 0), (y-bottom, 0, -1), (top-y, 0, 1)], key=lambda side: side[0])
                    depth, nx, ny = sides[0]
                    contact(nx, ny, RADIUS + depth, bounce, kind)
            for rim_x in (level["x"]-level["rim"], level["x"]+level["rim"]):
                dx, dy = x-rim_x, y-level["y"]
                distance = math.hypot(dx, dy)
                if distance < RADIUS + rim_radius:
                    contact(dx/distance if distance > 1e-10 else 0, dy/distance if distance > 1e-10 else 1, RADIUS+rim_radius-distance, .68, "rim")
        if y < RADIUS:
            contact(0, 1, RADIUS-y, .48, "floor")
            y = RADIUS
            vx *= .995
            if abs(vy) < .25:
                vy = 0
        if x < -.5:
            contact(1, 0, -.5-x, .5, "boundary")
        if x > 15.8:
            contact(-1, 0, x-15.8, .5, "boundary")
        if not dead and old_y > level["y"] and y <= level["y"] and vy < 0:
            cross_x = old_x + (x-old_x)*(old_y-level["y"])/(old_y-y)
            if abs(cross_x-level["x"]) <= level["rim"]-RADIUS-rim_radius:
                success = True
                end = cross_x
                perfect = not bank and not rim_hit and not deflected and abs(cross_x-level["x"]) < .12
        if dead and not success:
            end = min(end, max(.001, x))
        if success or dead:
            break
    return {"success": success, "perfect": perfect, "deflected": deflected, "end": end, "bank": bank, "rimHit": rim_hit}


def score_game(rounds, levels=None):
    points, goals = 0, 0
    for shots, level in zip(rounds, levels if levels is not None else ROUNDS):
        won = False
        for attempt, shot in enumerate(shots, start=1):
            if won:
                raise ValueError("성공한 라운드에는 추가 슛을 제출할 수 없습니다.")
            outcome = evaluate(shot.a, shot.b, level, getattr(shot, "start_time", 0))
            if outcome["success"]:
                won = True
                goals += 1
                base = (4 - attempt) * 100
                # A deflected goal counts, but for half: it was not the shot that was aimed.
                points += base // 2 if outcome["deflected"] else base + (50 if outcome["perfect"] else 0)
        if not won and len(shots) != 3:
            raise ValueError("모든 라운드를 끝낸 뒤 기록을 등록해 주세요.")
    grade = "RETRY" if goals < 3 else "S" if points >= 900 else "A" if points >= 600 else "B"
    return points, goals, grade
