from tests.conftest import local_iso

API = "/api/v1"


def _dt(text):
    from datetime import datetime

    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def _preview(client):
    r = client.post(f"{API}/schedule/preview")
    assert r.status_code == 200, r.text
    return r.json()


def test_preview_then_apply_creates_valid_sessions(client, make_task):
    a = make_task("Read chapter", deadline=local_iso(11, 23), estimated_hours=2)
    b = make_task("Write summary", deadline=local_iso(14, 23), estimated_hours=1, prerequisite_ids=[a["id"]])
    preview = _preview(client)
    assert preview["violations"] == []
    assert "heuristic" in preview["method"]
    assert {o["status"] for o in preview["outcomes"]} == {"scheduled"}
    assert all(s["explanation"] for s in preview["sessions"])
    # nothing is stored until applied
    assert client.get(f"{API}/sessions", params={"start": local_iso(9, 0), "end": local_iso(20, 0)}).json() == []

    applied = client.post(f"{API}/schedule/apply", json={"run_id": preview["run_id"]}).json()
    assert applied["created"] == len(preview["sessions"]) and applied["removed"] == 0
    sessions = client.get(f"{API}/sessions", params={"start": local_iso(9, 0), "end": local_iso(20, 0)}).json()
    last_a = max(s["ends_at"] for s in sessions if s["task_id"] == a["id"])
    first_b = min(s["starts_at"] for s in sessions if s["task_id"] == b["id"])
    assert first_b >= last_a


def test_regenerate_keeps_moved_sessions(client, make_task):
    make_task("Essay", deadline=local_iso(16, 23), estimated_hours=3)
    p = _preview(client)
    client.post(f"{API}/schedule/apply", json={"run_id": p["run_id"]})
    sessions = client.get(f"{API}/sessions", params={"start": local_iso(9, 0), "end": local_iso(20, 0)}).json()
    moved = sessions[0]
    r = client.patch(f"{API}/sessions/{moved['id']}", json={"starts_at": local_iso(12, 10), "ends_at": local_iso(12, 11)})
    assert r.status_code == 200 and r.json()["is_locked"] is True

    p2 = _preview(client)
    assert [k["id"] for k in p2["kept"]] == [moved["id"]]
    assert p2["replaced_count"] == len(sessions) - 1
    client.post(f"{API}/schedule/apply", json={"run_id": p2["run_id"]})
    after = client.get(f"{API}/sessions", params={"start": local_iso(9, 0), "end": local_iso(20, 0)}).json()
    assert moved["id"] in [s["id"] for s in after]
    total = sum((_dt(s["ends_at"]) - _dt(s["starts_at"])).total_seconds() for s in after) / 3600
    assert abs(total - 3) < 0.3  # the locked hour counts toward the task


def test_stale_preview_is_refused(client, make_task):
    make_task("Essay", deadline=local_iso(16, 23), estimated_hours=2)
    p = _preview(client)
    make_task("New thing", deadline=local_iso(15, 23), estimated_hours=1)
    r = client.post(f"{API}/schedule/apply", json={"run_id": p["run_id"]})
    assert r.status_code == 409 and r.json()["code"] == "stale_preview"


def test_unfittable_work_is_reported(client, make_task):
    make_task("Huge project", deadline=local_iso(10, 23), estimated_hours=30)
    p = _preview(client)
    outcome = p["outcomes"][0]
    assert outcome["status"] == "partial" and outcome["missing_hours"] > 20


def test_manual_session_overlap_and_completion(client, make_task):
    t = make_task("Lab", deadline=local_iso(16, 23), estimated_hours=2)
    r = client.post(f"{API}/sessions", json={"task_id": t["id"], "starts_at": local_iso(10, 18), "ends_at": local_iso(10, 19)})
    assert r.status_code == 201 and r.json()["source"] == "manual"
    clash = client.post(f"{API}/sessions", json={"task_id": t["id"], "starts_at": local_iso(10, 18, 30), "ends_at": local_iso(10, 19, 30)})
    assert clash.status_code == 409 and clash.json()["code"] == "session_overlap"
    bad = client.post(f"{API}/sessions", json={"task_id": t["id"], "starts_at": local_iso(10, 19), "ends_at": local_iso(10, 18)})
    assert bad.status_code == 422

    done = client.patch(f"{API}/sessions/{r.json()['id']}", json={"status": "completed"})
    assert done.json()["status"] == "completed"
    task = client.get(f"{API}/tasks/{t['id']}").json()
    assert task["actual_hours"] == 1 and task["status"] == "in_progress"
    client.patch(f"{API}/sessions/{r.json()['id']}", json={"status": "planned"})
    assert client.get(f"{API}/tasks/{t['id']}").json()["actual_hours"] == 0


def test_workload_analysis(client, make_task):
    make_task("Overdue", deadline=local_iso(8, 10), estimated_hours=2)
    make_task("Big exam", category="exam", deadline=local_iso(11, 9), estimated_hours=10)
    make_task("Small", deadline=local_iso(20, 9), estimated_hours=1)
    data = client.get(f"{API}/analytics/workload").json()
    t = data["totals"]
    assert t["overdue_count"] == 1 and t["overdue_hours"] == 2
    assert t["pending_hours"] == 13
    assert t["weekly_capacity_hours"] == 12.5  # 5 days × 2.5 h
    first = data["pressure_points"][0]
    # Wed 9 + Thu 10 evenings = 5 h before Fri 11 09:00
    assert first["required_hours"] == 10 and first["available_hours"] == 5 and first["shortfall_hours"] == 5
    assert data["warnings"][0]["level"] == "critical" and "pigeonhole" in data["warnings"][0]["detail"]
    assert data["suggestions"]
    assert len(data["weeks"]) == 6 and len(data["history"]) == 7
