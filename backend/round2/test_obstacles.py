from obstacles import collision, students_at


def test_rounds_add_students_inside_field():
    for stage in range(3):
        for time in (0, 1, 5, 20):
            students = students_at(123, stage, time)
            assert len(students) == stage + 1
            assert all(0 < s['x'] < 1 and 0 < s['y'] < 1 for s in students)


def test_waiting_changes_collision_and_all_rounds_have_safe_windows():
    for stage in range(3):
        hits = [collision(123, stage, ms, 5, 5) for ms in range(0, 15000, 100)]
        assert any(hits)
        assert any(hit is None for hit in hits)
        assert all(0 <= hit['student'] <= stage and 0 <= hit['progress'] <= 1 for hit in hits if hit)
