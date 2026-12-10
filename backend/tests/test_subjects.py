API = "/api/v1"


def test_create_subject_validates_and_picks_unused_color(client, onboarded):
    created = client.post(f"{API}/subjects", json={"name": "Operating Systems", "code": "CS302"})
    assert created.status_code == 201
    assert created.json()["color"] == 3  # colours 1 and 2 are taken
    dup = client.post(f"{API}/subjects", json={"name": "operating systems"})
    assert dup.status_code == 409 and dup.json()["code"] == "duplicate_subject"
    assert client.post(f"{API}/subjects", json={"name": "X", "color": 9}).status_code == 422


def test_rename_and_delete_subject_unassigns_tasks(client, subjects, make_task):
    dbs = subjects["Database Systems"]
    task = make_task("Normalization", subject_id=dbs["id"])
    renamed = client.patch(f"{API}/subjects/{dbs['id']}", json={"name": "DBMS"})
    assert renamed.json()["name"] == "DBMS" and renamed.json()["task_count"] == 1
    assert client.patch(f"{API}/subjects/{dbs['id']}", json={"name": "Discrete Mathematics"}).status_code == 409
    assert client.delete(f"{API}/subjects/{dbs['id']}").status_code == 204
    assert client.get(f"{API}/tasks/{task['id']}").json()["subject"] is None


def test_topic_tree(client, subjects):
    sid = subjects["Discrete Mathematics"]["id"]
    roots = client.post(f"{API}/subjects/{sid}/topics", json={"name": "Graph theory"}).json()
    graph_id = roots[0]["id"]
    client.post(f"{API}/subjects/{sid}/topics", json={"name": "Trees", "parent_id": graph_id})
    tree = client.post(f"{API}/subjects/{sid}/topics", json={"name": "Euler paths", "parent_id": graph_id}).json()
    assert [c["name"] for c in tree[0]["children"]] == ["Trees", "Euler paths"]
    other = subjects["Database Systems"]["id"]
    assert client.post(f"{API}/subjects/{other}/topics", json={"name": "x", "parent_id": graph_id}).status_code == 422
    assert client.delete(f"{API}/topics/{graph_id}").status_code == 204
    assert client.get(f"{API}/subjects/{sid}/topics").json() == []
