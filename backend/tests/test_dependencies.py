API = "/api/v1"


def test_prerequisites_block_until_completed(client, make_task):
    a = make_task("Read chapter")
    b = make_task("Solve exercises", prerequisite_ids=[a["id"]])
    assert b["prerequisite_ids"] == [a["id"]] and b["is_blocked"] is True
    assert client.get(f"{API}/tasks/{a['id']}").json()["dependent_ids"] == [b["id"]]
    client.post(f"{API}/tasks/{a['id']}/complete", json={"completed": True})
    assert client.get(f"{API}/tasks/{b['id']}").json()["is_blocked"] is False


def test_cycles_are_rejected_with_the_loop(client, make_task):
    a = make_task("A")
    b = make_task("B", prerequisite_ids=[a["id"]])
    c = make_task("C", prerequisite_ids=[b["id"]])
    response = client.post(f"{API}/tasks/{a['id']}/dependencies", json={"depends_on_id": c["id"]})
    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "dependency_cycle"
    assert body["cycle"] == [c["id"], a["id"], b["id"], c["id"]]
    assert "“C” → “A” → “B” → “C”" in body["detail"]
    # nothing was saved
    assert client.get(f"{API}/tasks/{a['id']}").json()["prerequisite_ids"] == []
    # the same check guards PATCH and self-dependencies
    assert client.patch(f"{API}/tasks/{a['id']}", json={"prerequisite_ids": [c["id"]]}).status_code == 409
    assert client.patch(f"{API}/tasks/{a['id']}", json={"prerequisite_ids": [a["id"]]}).status_code == 422


def test_replacing_prerequisites_is_judged_on_the_result(client, make_task):
    a = make_task("A")
    b = make_task("B", prerequisite_ids=[a["id"]])
    # Swap: A now needs B, and B no longer needs A — legal because the final graph is acyclic.
    client.patch(f"{API}/tasks/{b['id']}", json={"prerequisite_ids": []})
    swapped = client.patch(f"{API}/tasks/{a['id']}", json={"prerequisite_ids": [b["id"]]})
    assert swapped.status_code == 200


def test_add_remove_and_duplicate(client, make_task):
    a, b = make_task("A"), make_task("B")
    assert client.post(f"{API}/tasks/{b['id']}/dependencies", json={"depends_on_id": a["id"]}).status_code == 201
    assert client.post(f"{API}/tasks/{b['id']}/dependencies", json={"depends_on_id": a["id"]}).json()["code"] == "duplicate_dependency"
    assert client.delete(f"{API}/tasks/{b['id']}/dependencies/{a['id']}").status_code == 200
    assert client.delete(f"{API}/tasks/{b['id']}/dependencies/{a['id']}").status_code == 404


def test_deleting_a_task_removes_its_edges(client, make_task):
    a = make_task("A")
    b = make_task("B", prerequisite_ids=[a["id"]])
    client.delete(f"{API}/tasks/{a['id']}")
    assert client.get(f"{API}/tasks/{b['id']}").json()["prerequisite_ids"] == []


def test_graph_levels_order_conflicts_and_redundancy(client, make_task):
    from tests.conftest import local_iso

    a = make_task("A", deadline=local_iso(20, 9))  # due AFTER its dependent → conflict
    b = make_task("B", prerequisite_ids=[a["id"]], deadline=local_iso(15, 9))
    c = make_task("C", prerequisite_ids=[a["id"], b["id"]], deadline=local_iso(25, 9))  # A→C is implied by A→B→C
    graph = client.get(f"{API}/graph").json()
    levels = {n["task"]["id"]: n["level"] for n in graph["nodes"]}
    assert levels == {a["id"]: 0, b["id"]: 1, c["id"]: 2}
    assert graph["topological_order"] == [a["id"], b["id"], c["id"]]
    assert graph["cycle"] is None
    assert graph["redundant_edges"] == [{"source": a["id"], "target": c["id"]}]
    assert [(x["prerequisite_id"], x["dependent_id"]) for x in graph["deadline_conflicts"]] == [(a["id"], b["id"])]
