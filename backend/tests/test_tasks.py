from tests.conftest import local_iso

API = "/api/v1"


def test_create_and_read_task(client, subjects, make_task):
    task = make_task(
        "Normalization worksheet",
        description="1NF to BCNF",
        subject_id=subjects["Database Systems"]["id"],
        category="assignment",
        estimated_hours=2.555,
        difficulty=4,
        priority=3,
    )
    assert task["estimated_hours"] == 2.56
    assert task["status"] == "pending" and task["actual_hours"] == 0
    assert task["subject"]["name"] == "Database Systems"
    assert task["is_overdue"] is False and task["is_blocked"] is False
    assert task["deadline"].startswith("2026-12-12T18:29")  # stored and returned in UTC


def test_task_validation(client, onboarded, make_task):
    base = {"title": "x", "category": "quiz", "deadline": local_iso(12, 10), "estimated_hours": 1}
    for bad in (
        {**base, "title": "  "},
        {**base, "estimated_hours": 0},
        {**base, "estimated_hours": 500},
        {**base, "difficulty": 6},
        {**base, "priority": 0},
        {**base, "category": "party"},
        {**base, "deadline": "2026-12-12T10:00:00"},  # no timezone
        {**base, "deadline": local_iso(1, 9, year=2031)},  # > 3 years away
        {**base, "subject_id": 999},
        {**base, "prerequisite_ids": [999]},
    ):
        assert client.post(f"{API}/tasks", json=bad).status_code == 422, bad


def test_update_complete_and_delete(client, make_task):
    task = make_task("Quiz prep")
    patched = client.patch(f"{API}/tasks/{task['id']}", json={"priority": 4, "title": "Quiz prep v2"}).json()
    assert patched["priority"] == 4 and patched["title"] == "Quiz prep v2"
    assert client.patch(f"{API}/tasks/{task['id']}", json={"title": None}).status_code == 422
    done = client.post(f"{API}/tasks/{task['id']}/complete", json={"completed": True}).json()
    assert done["status"] == "completed" and done["completed_at"] is not None
    undone = client.post(f"{API}/tasks/{task['id']}/complete", json={"completed": False}).json()
    assert undone["status"] == "pending" and undone["completed_at"] is None
    assert client.delete(f"{API}/tasks/{task['id']}").status_code == 204
    assert client.get(f"{API}/tasks/{task['id']}").status_code == 404


def test_filters_search_and_sort(client, subjects, make_task, clock):
    dbs = subjects["Database Systems"]["id"]
    a = make_task("Alpha SQL lab", deadline=local_iso(10, 9), priority=1, subject_id=dbs, category="lab_record")
    b = make_task("Beta quiz", deadline=local_iso(11, 9), priority=4, category="quiz")
    c = make_task("Gamma essay", deadline=local_iso(8, 9), priority=2, description="about SQL")
    client.post(f"{API}/tasks/{b['id']}/complete", json={"completed": True})

    ids = lambda r: [t["id"] for t in r.json()]  # noqa: E731
    assert ids(client.get(f"{API}/tasks")) == [c["id"], a["id"], b["id"]]
    assert ids(client.get(f"{API}/tasks?sort=priority")) == [b["id"], c["id"], a["id"]]
    assert ids(client.get(f"{API}/tasks?sort=title")) == [a["id"], b["id"], c["id"]]
    assert ids(client.get(f"{API}/tasks?status=active")) == [c["id"], a["id"]]
    assert ids(client.get(f"{API}/tasks?status=completed")) == [b["id"]]
    assert ids(client.get(f"{API}/tasks?overdue=true")) == [c["id"]]
    assert ids(client.get(f"{API}/tasks?q=sql")) == [c["id"], a["id"]]
    assert ids(client.get(f"{API}/tasks?category=lab_record")) == [a["id"]]
    assert ids(client.get(f"{API}/tasks?subject_id={dbs}")) == [a["id"]]
    assert client.get(f"{API}/tasks?sort=random").status_code == 422


def test_time_logs_track_actual_hours(client, make_task):
    task = make_task("Lab record", estimated_hours=2)
    log = client.post(f"{API}/tasks/{task['id']}/logs", json={"started_at": local_iso(9, 10), "minutes": 45, "note": "intro"})
    assert log.status_code == 201
    client.post(f"{API}/tasks/{task['id']}/logs", json={"started_at": local_iso(9, 12), "minutes": 30})
    fetched = client.get(f"{API}/tasks/{task['id']}").json()
    assert fetched["actual_hours"] == 1.25
    assert fetched["status"] == "in_progress"
    assert len(client.get(f"{API}/tasks/{task['id']}/logs").json()) == 2
    future = client.post(f"{API}/tasks/{task['id']}/logs", json={"started_at": local_iso(10, 10), "minutes": 30})
    assert future.status_code == 422
    assert client.post(f"{API}/tasks/{task['id']}/logs", json={"started_at": local_iso(9, 10), "minutes": 0}).status_code == 422
    assert client.delete(f"{API}/tasks/{task['id']}/logs/{log.json()['id']}").status_code == 204
    assert client.get(f"{API}/tasks/{task['id']}").json()["actual_hours"] == 0.5


def test_tasks_persist_across_app_instances(tmp_path, clock):
    """Data written through one app/engine is read back by a fresh one (simulates a restart)."""
    from fastapi.testclient import TestClient

    from app.api.deps import get_now
    from app.db.migrate import upgrade_to_head
    from app.db.session import build_engine, get_db
    from app.main import create_app
    from sqlalchemy.orm import sessionmaker
    from tests.conftest import onboarding_payload

    url = f"sqlite:///{tmp_path / 'persist.db'}"
    upgrade_to_head(url)

    def run(fn):
        engine = build_engine(url)
        Session = sessionmaker(bind=engine, expire_on_commit=False)
        app = create_app(run_migrations=False)

        def db():
            s = Session()
            try:
                yield s
            finally:
                s.close()

        app.dependency_overrides[get_db] = db
        app.dependency_overrides[get_now] = lambda: clock["now"]
        with TestClient(app) as c:
            result = fn(c)
        engine.dispose()
        return result

    def write(c):
        c.post("/api/v1/onboarding", json=onboarding_payload())
        c.post("/api/v1/tasks", json={"title": "Survives restart", "category": "quiz", "deadline": local_iso(12, 9), "estimated_hours": 1})

    run(write)
    titles = run(lambda c: [t["title"] for t in c.get("/api/v1/tasks").json()])
    assert titles == ["Survives restart"]
