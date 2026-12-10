from tests.conftest import availability_payload, onboarding_payload

API = "/api/v1"


def test_me_requires_onboarding(client):
    response = client.get(f"{API}/me")
    assert response.status_code == 404
    assert response.json()["code"] == "onboarding_required"


def test_onboarding_creates_profile_semester_subjects_and_availability(client, onboarded):
    assert onboarded["name"] == "Priya Nair"
    assert onboarded["semester"]["name"] == "Semester 4"
    assert onboarded["timezone"] == "Asia/Kolkata"
    subjects = client.get(f"{API}/subjects").json()
    assert [s["name"] for s in subjects] == ["Database Systems", "Discrete Mathematics"]
    assert len({s["color"] for s in subjects}) == 2
    availability = client.get(f"{API}/availability").json()
    # 5 weekdays × three 50-minute sessions (18:00, 19:00, 20:00)
    assert availability["weekly_capacity_hours"] == 12.5


def test_onboarding_twice_conflicts(client, onboarded):
    response = client.post(f"{API}/onboarding", json=onboarding_payload())
    assert response.status_code == 409
    assert response.json()["code"] == "already_onboarded"


def test_onboarding_validation(client):
    bad_dates = onboarding_payload(semester={"name": "S", "start_date": "2026-12-20", "end_date": "2026-08-01"})
    assert client.post(f"{API}/onboarding", json=bad_dates).status_code == 422
    assert client.post(f"{API}/onboarding", json=onboarding_payload(timezone="Mars/Olympus")).status_code == 422
    assert client.post(f"{API}/onboarding", json=onboarding_payload(name="   ")).status_code == 422
    dupes = onboarding_payload(subjects=[{"name": "OS"}, {"name": "os"}])
    assert client.post(f"{API}/onboarding", json=dupes).status_code == 422
    assert client.post(f"{API}/onboarding", json=onboarding_payload(availability=availability_payload(days=()))).status_code == 422
    short = availability_payload(start="18:00", end="18:30", session=50)
    assert client.post(f"{API}/onboarding", json=onboarding_payload(availability=short)).status_code == 422
    assert client.post(f"{API}/onboarding", json=onboarding_payload(extra_field=1)).status_code == 422
    # nothing was half-created
    assert client.get(f"{API}/me").status_code == 404


def test_update_profile_and_semester(client, onboarded):
    response = client.patch(f"{API}/me", json={"name": "Priya N.", "college": ""})
    assert response.json()["name"] == "Priya N." and response.json()["college"] is None
    assert client.patch(f"{API}/me", json={"name": None}).status_code == 422
    semester_id = onboarded["semester"]["id"]
    assert client.patch(f"{API}/semesters/{semester_id}", json={"end_date": "2026-07-01"}).status_code == 422
    ok = client.patch(f"{API}/semesters/{semester_id}", json={"name": "Sem IV"})
    assert ok.json()["name"] == "Sem IV"


def test_availability_update(client, onboarded):
    payload = availability_payload(days=(5, 6), start="09:00", end="13:00", session=60, pause=0, cap=3)
    response = client.put(f"{API}/availability", json=payload)
    assert response.status_code == 200
    assert response.json()["weekly_capacity_hours"] == 6


def test_demo_seed_and_reset(client):
    response = client.post(f"{API}/demo/seed", json={"timezone": "Asia/Kolkata"})
    assert response.status_code == 201
    tasks = client.get(f"{API}/tasks").json()
    assert len(tasks) >= 10
    graph = client.get(f"{API}/graph").json()
    assert graph["cycle"] is None and len(graph["edges"]) >= 5
    # seeding again into a non-empty workspace is refused
    assert client.post(f"{API}/demo/seed", json={}).json()["code"] == "workspace_not_empty"
    assert client.post(f"{API}/demo/reset", json={"confirm": "yes"}).status_code == 422
    assert client.post(f"{API}/demo/reset", json={"confirm": "DELETE EVERYTHING"}).status_code == 200
    assert client.get(f"{API}/me").status_code == 404


def test_demo_seed_into_empty_onboarded_workspace(client, onboarded):
    assert client.post(f"{API}/demo/seed", json={}).status_code == 201
    names = [s["name"] for s in client.get(f"{API}/subjects").json()]
    assert "Database Systems" in names and "Database Management Systems" in names
