"""Normalized ground coordinates shared with the baseball client."""
import math


def random_value(seed, student, segment, channel):
    value = (seed + student * 1009 + segment * 9176 + channel * 7919) & 0xffffffff
    value = (value * 1664525 + 1013904223) & 0xffffffff
    value = ((value ^ (value >> 16)) * 2246822507) & 0xffffffff
    value = (value ^ (value >> 13)) & 0xffffffff
    value = (value * 1664525 + 1013904223) & 0xffffffff
    return value / 4294967296


def waypoint(seed, student, segment):
    return dict(x=.12 + .76 * random_value(seed, student, segment, 1),
                y=.12 + .76 * random_value(seed, student, segment, 2))


def students_at(seed, round_index, seconds):
    students = []
    for i in range(round_index + 1):
        remaining, segment = max(0, seconds), 0
        start = waypoint(seed, i, 0)
        while True:
            end = waypoint(seed, i, segment + 1)
            speed = .12 + .30 * random_value(seed, i, segment, 3)
            duration = max(.6, math.hypot(end['x'] - start['x'], end['y'] - start['y']) / speed)
            if remaining <= duration:
                t = remaining / duration
                students.append({axis: start[axis] + (end[axis] - start[axis]) * t for axis in ('x', 'y')})
                break
            remaining -= duration
            start = end
            segment += 1
    return students


def collision(seed, round_index, launched_ms, distance, answer):
    ratio = min(1.35, distance / answer)
    for step in range(113):
        t = step / 100
        p = t / 1.12
        x, y = ratio * p, ratio * p
        for index, student in enumerate(students_at(seed, round_index, launched_ms / 1000 + .288 + t)):
            if math.hypot(x - student['x'], y - student['y']) <= .065:
                return dict(student=index, progress=(.288 + t) / 1.6)
    return None
