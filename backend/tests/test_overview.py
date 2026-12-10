from tests.conftest import local_iso

API = "/api/v1"


def test_empty_overview(client, onboarded):
    data = client.get(f"{API}/analytics/overview").json()
    assert data["stats"] == {
        "total": 0, "completed": 0, "pending": 0, "overdue": 0, "completion_rate": 0.0,
        "studied_hours_week": 0.0, "planned_hours_week": 0.0,
    }
    assert data["focus"] == [] and data["upcoming"] == [] and data["alerts"] == []
    assert data["workload"]["level"] == "light"
    # Wed 9 14:00 → Wed 23 14:00: Wed–Fri (3) + Mon–Fri (5) + Mon–Tue (2) = 10 study days × 2.5 h
    # (Wed 23's 18:00 slots fall after the horizon)
    assert data["workload"]["available_hours"] == 25.0
    assert data["profile"]["name"] == "Priya Nair"


def test_overview_numbers_come_from_data(client, make_task):
    a = make_task("Overdue essay", deadline=local_iso(8, 17), estimated_hours=2)
    b = make_task("Lab record", deadline=local_iso(9, 21), estimated_hours=1.5, priority=4)
    c = make_task("Exam prep", category="exam", deadline=local_iso(14, 9), estimated_hours=4, prerequisite_ids=[b["id"]])
    d = make_task("Done thing", deadline=local_iso(10, 9), estimated_hours=1)
    client.post(f"{API}/tasks/{d['id']}/complete", json={"completed": True})
    client.post(f"{API}/tasks/{b['id']}/logs", json={"started_at": local_iso(8, 19), "minutes": 30})

    data = client.get(f"{API}/analytics/overview").json()
    stats = data["stats"]
    assert (stats["total"], stats["completed"], stats["pending"], stats["overdue"]) == (4, 1, 3, 1)
    assert stats["completion_rate"] == 0.25
    assert stats["studied_hours_week"] == 0.5  # Tue 8 Dec is in the Mon-start week

    focus_ids = [f["task"]["id"] for f in data["focus"]]
    assert c["id"] not in focus_ids  # blocked by B
    assert focus_ids[0] == a["id"]  # overdue first
    assert "Overdue" in data["focus"][0]["reasons"]
    assert [u["id"] for u in data["upcoming"]] == [b["id"], c["id"]]

    # required: A 2 h + B 1 h remaining + C 4 h = 7 h within 14 days
    assert data["workload"]["required_hours"] == 7.0
    levels = {a_["id"].split("-")[0] for a_ in data["alerts"]}
    assert {"overdue", "exam"} <= levels
    # B is due today at 21:00 but needs 1 h; today's remaining slots (18:00, 19:00, 20:00 → ends 20:50) give 2.5 h, so it fits
    assert not any(al["id"] == f"nofit-{b['id']}" for al in data["alerts"])


def test_overview_flags_tasks_that_cannot_fit(client, make_task):
    t = make_task("Huge project", deadline=local_iso(10, 23), estimated_hours=10)
    data = client.get(f"{API}/analytics/overview").json()
    alert = next(a for a in data["alerts"] if a["id"] == f"nofit-{t['id']}")
    assert alert["level"] == "critical" and "needs 10 h" in alert["detail"] and "allow 5 h" in alert["detail"]
    assert any(r.startswith("Won't fit") for r in data["focus"][0]["reasons"])
