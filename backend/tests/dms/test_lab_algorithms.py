import pytest

from app.dms import assignment, combinatorics, graph_theory as gt, logic, relations, trees


def test_truth_table_and_classification():
    t = logic.truth_table("(p -> q) & p -> q")
    assert t.classification == "tautology" and len(t.rows) == 4
    assert logic.truth_table("p & !p").classification == "contradiction"
    c = logic.truth_table("p | q")
    assert c.classification == "contingency" and c.satisfying_rows == 3
    assert c.dnf.count("∨") == 2 and c.cnf == "(p ∨ q)"


def test_parser_precedence_and_errors():
    assert logic.to_text(logic.parse("p -> q -> r")) == "p → q → r"
    assert logic.evaluate(logic.parse("p -> q -> r"), {"p": True, "q": False, "r": False}) is True  # right-assoc
    assert logic.evaluate(logic.parse("!p & q"), {"p": False, "q": True}) is True
    with pytest.raises(logic.FormulaError):
        logic.parse("p & (q")
    with pytest.raises(logic.FormulaError):
        logic.truth_table("a&b&c&d&e&f&g")


def test_equivalence_with_counterexample():
    assert logic.equivalent("p -> q", "!q -> !p").equivalent  # contrapositive
    converse = logic.equivalent("p -> q", "q -> p")
    assert not converse.equivalent and converse.counterexample == {"p": True, "q": False}
    assert logic.equivalent("!(p & q)", "!p | !q").equivalent  # De Morgan


def test_relation_properties_and_warshall():
    r = relations.analyse(["a", "b", "c"], [("a", "b"), ("b", "c")])
    assert not r.properties["transitive"].holds and r.properties["transitive"].witness == ["a", "b", "c"]
    assert ("a", "c") in r.transitive_closure and r.added_by_transitivity == [("a", "c")]
    eq = relations.analyse(["1", "2", "3"], [(x, x) for x in "123"] + [("1", "2"), ("2", "1")])
    assert "equivalence relation" in eq.kind and eq.equivalence_classes == [["1", "2"], ["3"]]
    div = [(a, b) for a in "1236" for b in "1236" if int(b) % int(a) == 0]
    po = relations.analyse(list("1236"), div)
    assert "partial order" in po.kind
    assert po.hasse_edges == [("1", "2"), ("1", "3"), ("2", "6"), ("3", "6")]
    assert po.minimal == ["1"] and po.maximal == ["6"]


def test_counting():
    assert combinatorics.permutations(list("abcd"), 2).value == 12
    assert combinatorics.combinations(list("abcd"), 2).value == 6
    assert combinatorics.combinations_with_repetition(list("abc"), 2).value == 6
    b = combinatorics.binomial(5, 2)
    assert b.value == 10 and b.row_sum == 32 and b.pascal_rows[4] == [1, 4, 6, 4, 1]
    assert combinatorics.pigeonhole(13, 6).guaranteed == 3
    # a → c, b → c over 3 tasks: valid orders abc, bac
    o = combinatorics.count_valid_orderings([1, 2, 3], [(1, 3), (2, 3)])
    assert (o.unrestricted, o.valid) == (6, 2)
    assert combinatorics.count_valid_orderings([1, 2, 3, 4], []).valid == 24


def test_graph_basics_and_traversals():
    g = gt.Graph(list("ABCD"), [("A", "B", 1), ("A", "C", 4), ("B", "C", 1), ("C", "D", 1)], directed=False)
    assert gt.matrix(g)[0] == [0, 1, 1, 0]
    assert "8 = 2 × 4" in gt.handshake(g)
    assert gt.bfs(g, "A")["order"] == ["A", "B", "C", "D"]
    assert gt.dfs(g, "A")["order"] == ["A", "B", "C", "D"]
    d = gt.dijkstra(g, "A", "D")
    assert d["distances"]["D"] == 3 and d["path"] == ["A", "B", "C", "D"]
    mst = gt.kruskal(g)
    assert mst["total"] == 3 and mst["spanning"]


def test_euler_and_hamilton():
    square = gt.Graph(list("ABCD"), [("A", "B", 1), ("B", "C", 1), ("C", "D", 1), ("D", "A", 1)], False)
    e = gt.euler(square)
    assert e["has_circuit"] and len(e["trail"]) == 5 and e["trail"][0] == e["trail"][-1]
    path = gt.Graph(list("ABC"), [("A", "B", 1), ("B", "C", 1)], False)
    assert gt.euler(path)["has_path"] and not gt.euler(path)["has_circuit"]
    assert gt.hamiltonian(square)["cycle"] is not None
    star = gt.Graph(list("ABCD"), [("A", "B", 1), ("A", "C", 1), ("A", "D", 1)], False)
    h = gt.hamiltonian(star)
    assert h["cycle"] is None and h["path"] is None
    k4 = gt.Graph(list("ABCD"), [(a, b, 1) for i, a in enumerate("ABCD") for b in "ABCD"[i + 1:]], False)
    assert not gt.euler(k4)["has_path"]


def test_colouring_is_proper_and_exact():
    odd_cycle = gt.Graph(list("ABCDE"), [("A", "B", 1), ("B", "C", 1), ("C", "D", 1), ("D", "E", 1), ("E", "A", 1)], False)
    c = gt.colouring(odd_cycle)
    assert c["chromatic_number"] == 3
    for u, v, _ in odd_cycle.edges:
        assert c["greedy"][u] != c["greedy"][v] and c["exact"][u] != c["exact"][v]
    independent = gt.Graph(list("ABC"), [], False)
    assert gt.colouring(independent)["chromatic_number"] == 1  # no conflicts → one slot


def test_study_groups_only_separate_real_conflicts():
    out = gt.colour_groups({"DMS": ["ana", "ben"], "OS": ["ben", "cy"], "DBMS": ["dev"], "CN": ["ana"]})
    assert len(out["slots"]) == 2
    slot_of = {g: i for i, s in enumerate(out["slots"]) for g in s}
    assert slot_of["DMS"] != slot_of["OS"] and slot_of["DMS"] != slot_of["CN"]
    assert ["DMS", "OS", ["ben"]] in out["conflicts"]


def test_critical_path():
    acts = [gt.Activity("A", 3), gt.Activity("B", 2, ["A"]), gt.Activity("C", 4, ["A"]), gt.Activity("D", 1, ["B", "C"])]
    out = gt.critical_path(acts)
    assert out["project_length"] == 8 and out["critical_path"] == ["A", "C", "D"]
    assert next(r for r in out["rows"] if r["name"] == "B")["slack"] == 2


def test_rooted_tree():
    t = trees.analyse_tree({"DMS": None, "Logic": "DMS", "Graphs": "DMS", "Trees": "Graphs", "Euler": "Graphs"})
    assert t["height"] == 2 and t["edges"] == 4 and sorted(t["leaves"]) == ["Euler", "Logic", "Trees"]
    assert t["preorder"] == ["DMS", "Logic", "Graphs", "Trees", "Euler"]
    with pytest.raises(ValueError):
        trees.analyse_tree({"a": "b", "b": "a"})


def test_hungarian_matches_brute_force_and_beats_greedy():
    cost = [[4, 1, 3], [2, 0, 5], [3, 2, 2]]
    best = assignment.hungarian(cost)
    assert best["total"] == assignment.brute_force(cost)["total"] == 5
    trap = [[1, 2], [1, 100]]
    assert assignment.greedy(trap)["total"] == 101 and assignment.hungarian(trap)["total"] == 3
    import random
    rng = random.Random(3)
    for _ in range(30):
        n = rng.randint(1, 5)
        m = rng.randint(n, 6)
        c = [[rng.randint(0, 20) for _ in range(m)] for _ in range(n)]
        assert assignment.hungarian(c)["total"] == assignment.brute_force(c)["total"]
