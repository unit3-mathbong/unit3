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
            level = {"x": x, "y": y, "rim": [.62, .54, .46][index], "obstacles": obstacles}
            if evaluate(a, b, level)['success']:
                levels.append(level)
                break
    return levels

RADIUS = 0.19
ROUNDS = [
    {"x": 9, "y": 3.5, "rim": .62, "obstacles": [(4, .6, 0, 4.8)]},
    {"x": 11, "y": 4.5, "rim": .54, "obstacles": [(4, .6, 0, 5.2), (6, 2, 7.2, math.inf)]},
    {"x": 13, "y": 4, "rim": .46, "obstacles": [(5, .6, 0, 5.6), (7, 2, 7.3, math.inf), (10, .6, 0, 4.9)]},
]


def height(x, a, b):
    return a * x * x + b * x + 2


def collision(a, b, box, limit):
    x, width, bottom, top = box
    left, right = max(0, x - RADIUS), min(limit, x + width + RADIUS)
    if left > right:
        return math.inf
    low, high = bottom - RADIUS, top + RADIUS
    candidates = [left, right]
    for y in (low, high):
        d = b * b - 4 * a * (2 - y)
        if d >= 0:
            candidates.extend([(-b - math.sqrt(d)) / (2 * a), (-b + math.sqrt(d)) / (2 * a)])
    return min((x for x in candidates if left <= x <= right and low - 1e-8 <= height(x, a, b) <= high + 1e-8), default=math.inf)


def evaluate(a, b, level):
    d = b * b - 4 * a * (2 - level["y"])
    crossing = (-b - math.sqrt(d)) / (2 * a) if d >= 0 else math.inf
    ground = (-b - math.sqrt(b * b - 4 * a * 2)) / (2 * a)
    in_rim = crossing > 0 and abs(crossing - level["x"]) <= level["rim"] - RADIUS
    limit = min(ground, 15.5, crossing if in_rim else math.inf)
    backboard = (level["x"] + 32 / 49, 12 / 49, level["y"] - 11 / 49, level["y"] + 75 / 49)
    hits = [collision(a, b, box, limit) for box in [*level["obstacles"], backboard]]
    if any(math.isfinite(hit) for hit in hits):
        return {"success": False, "perfect": False, "end": min(hits)}
    return {"success": in_rim, "perfect": in_rim and abs(crossing - level["x"]) < .12, "end": crossing if in_rim else limit}


def score_game(rounds, levels=None):
    points, goals = 0, 0
    for shots, level in zip(rounds, levels if levels is not None else ROUNDS):
        won = False
        for attempt, shot in enumerate(shots, start=1):
            if won:
                raise ValueError("성공한 라운드에는 추가 슛을 제출할 수 없습니다.")
            outcome = evaluate(shot.a, shot.b, level)
            if outcome["success"]:
                won = True
                goals += 1
                points += (4 - attempt) * 100 + (50 if outcome["perfect"] else 0)
        if not won and len(shots) != 3:
            raise ValueError("모든 라운드를 끝낸 뒤 기록을 등록해 주세요.")
    grade = "RETRY" if goals < 3 else "S" if points >= 900 else "A" if points >= 600 else "B"
    return points, goals, grade
