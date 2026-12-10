from tests.conftest import local_iso

API = "/api/v1/dms"


def test_logic_endpoints(client):
    r = client.post(f"{API}/logic/truth-table", json={"formula": "p -> q"}).json()
    assert r["classification"] == "contingency" and len(r["rows"]) == 4
    bad = client.post(f"{API}/logic/truth-table", json={"formula": "p &&& "})
    assert bad.status_code == 422 and bad.json()["code"] == "invalid_input"
    assert client.post(f"{API}/logic/equivalence", json={"left": "p->q", "right": "!p|q"}).json()["equivalent"]


def test_predicates_use_real_tasks(client, make_task):
    a = make_task("Read", deadline=local_iso(11, 9), estimated_hours=1)
    make_task("Quiz", deadline=local_iso(12, 9), estimated_hours=1, prerequisite_ids=[a["id"]])
    data = client.get(f"{API}/my/predicates", params={"within_days": 7}).json()
    stmt = {s["text"]: s for s in data["statements"]}
    assert stmt["∀x (D(x) → R(x))"]["value"] is False and stmt["∀x (D(x) → R(x))"]["counterexample"] == "Quiz"
    assert stmt["∃x (D(x) ∧ ¬R(x))"]["value"] is True


def test_misc_endpoints(client):
    assert client.post(f"{API}/relations", json={"elements": ["a", "b"], "pairs": [["a", "b"]]}).json()["properties"]["antisymmetric"]["holds"]
    bad = client.post(f"{API}/relations", json={"elements": ["a"], "pairs": [["a", "z"]]})
    assert bad.status_code == 422
    assert client.post(f"{API}/counting", json={"kind": "permutations", "items": list("abc"), "r": 3}).json()["value"] == "6"
    assert client.post(f"{API}/orderings", json={"vertices": [1, 2], "edges": [[1, 2], [2, 1]]}).status_code == 422
    g = client.post(f"{API}/graph", json={"vertices": ["A", "B", "C"], "edges": [["A", "B", 1], ["B", "C", 2]], "start": "A", "target": "C"}).json()
    assert g["dijkstra"]["distances"]["C"] == 3 and g["euler"]["has_path"]
    a = client.post(f"{API}/assignment", json={"cost": [[1, 2], [1, 100]]}).json()
    assert a["optimal"]["total"] == 3 and a["greedy"]["total"] == 101
    assert client.post(f"{API}/tree", json={"parent": {"r": None, "x": "r"}}).json()["height"] == 1


def test_my_assignment_problem(client, make_task):
    make_task("A", deadline=local_iso(12, 23), estimated_hours=1, priority=4)
    make_task("B", deadline=local_iso(18, 23), estimated_hours=1)
    data = client.get(f"{API}/my/assignment").json()
    assert len(data["tasks"]) == 2 and len(data["cost"]) == 2 and len(data["cost"][0]) == len(data["slots"])
    ws = client.get(f"{API}/my/workspace").json()
    assert len(ws["tasks"]) == 2 and ws["subjects"]
