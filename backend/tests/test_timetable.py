from datetime import date, time
from zoneinfo import ZoneInfo

from app.engine.slots import Availability, day_slots

API = "/api/v1"


def _class(weekday=0, start="19:00", end="19:30", title="DS", **extra):
    return {"weekday": weekday, "start_time": start, "end_time": end, "title": title, **extra}


def test_timetable_round_trip_and_validation(client, subjects):
    sid = subjects["Discrete Mathematics"]["id"]
    saved = client.put(f"{API}/classes", json={"classes": [_class(subject_id=sid, room="LHC 304", kind="lecture"), _class(weekday=2, title="Lab", kind="lab")]})
    assert saved.status_code == 200, saved.text
    first = saved.json()[0]
    assert first["subject"]["id"] == sid and first["room"] == "LHC 304"
    assert len(client.get(f"{API}/classes").json()) == 2

    overlap = client.put(f"{API}/classes", json={"classes": [_class(), _class(start="19:15", end="20:00", title="OOP")]})
    assert overlap.status_code == 422 and overlap.json()["code"] == "classes_overlap"
    assert client.put(f"{API}/classes", json={"classes": [_class(subject_id=999)]}).json()["code"] == "unknown_subject"
    assert client.put(f"{API}/classes", json={"classes": [_class(start="10:00", end="09:00")]}).status_code == 422
    # a rejected save leaves the timetable as it was
    assert len(client.get(f"{API}/classes").json()) == 2


def test_classes_take_study_time_out_of_the_week(client, onboarded):
    assert client.get(f"{API}/availability").json()["weekly_capacity_hours"] == 12.5
    client.put(f"{API}/classes", json={"classes": [_class()]})  # Monday 19:00–19:30 inside an 18–21 window
    assert client.get(f"{API}/availability").json()["weekly_capacity_hours"] == 12.17


def test_slots_never_overlap_a_class():
    tz = ZoneInfo("Asia/Kolkata")
    av = Availability({0: (time(17, 0), time(21, 0))}, 50, 10, 4, tz, busy={0: [(time(18, 0), time(19, 0))]})
    slots = [(s.start.astimezone(tz).time(), s.end.astimezone(tz).time()) for s in day_slots(av, date(2026, 12, 7))]
    assert slots == [(time(17, 0), time(17, 50)), (time(19, 0), time(19, 50)), (time(20, 0), time(20, 50))]
