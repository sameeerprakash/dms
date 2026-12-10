import pytest

from app.dms.graphs import (
    CycleError,
    ancestors,
    build_adjacency,
    descendants,
    find_cycle,
    find_path,
    longest_path_levels,
    topological_sort,
    transitive_reduction_edges,
    would_create_cycle,
)

# 1 → 2 → 4, 1 → 3 → 4, 4 → 5   (a diamond plus a tail)
DIAMOND = build_adjacency([1, 2, 3, 4, 5], [(1, 2), (1, 3), (2, 4), (3, 4), (4, 5)])


def test_build_adjacency_sorts_and_dedupes():
    adj = build_adjacency([3, 1, 2], [(1, 3), (1, 2), (1, 3)])
    assert adj == {1: [2, 3], 2: [], 3: []}


def test_build_adjacency_rejects_unknown_vertex():
    with pytest.raises(KeyError):
        build_adjacency([1], [(1, 2)])


def test_topological_sort_respects_every_edge():
    order = topological_sort(DIAMOND)
    assert order == [1, 2, 3, 4, 5]
    position = {v: i for i, v in enumerate(order)}
    for u, ns in DIAMOND.items():
        for v in ns:
            assert position[u] < position[v]


def test_topological_sort_raises_with_cycle():
    adj = build_adjacency([1, 2, 3], [(1, 2), (2, 3), (3, 1)])
    with pytest.raises(CycleError) as info:
        topological_sort(adj)
    cycle = info.value.cycle
    assert cycle[0] == cycle[-1] and set(cycle) == {1, 2, 3}


def test_find_cycle_none_for_dag_and_finds_self_contained_cycle():
    assert find_cycle(DIAMOND) is None
    adj = build_adjacency([1, 2, 3, 4], [(1, 2), (2, 3), (3, 2), (3, 4)])
    cycle = find_cycle(adj)
    assert cycle is not None and cycle[0] == cycle[-1]
    assert set(cycle) == {2, 3}
    for a, b in zip(cycle, cycle[1:]):
        assert b in adj[a]


def test_would_create_cycle_reports_the_loop():
    # adding 5 → 1 closes 1 → 2 → 4 → 5 → 1
    cycle = would_create_cycle(DIAMOND, 5, 1)
    assert cycle == [5, 1, 2, 4, 5]
    assert would_create_cycle(DIAMOND, 2, 3) is None
    assert would_create_cycle(DIAMOND, 3, 3) == [3, 3]


def test_find_path_is_shortest():
    assert find_path(DIAMOND, 1, 5) in ([1, 2, 4, 5], [1, 3, 4, 5])
    assert find_path(DIAMOND, 5, 1) is None
    assert find_path(DIAMOND, 2, 2) == [2]


def test_levels_are_longest_path_lengths():
    assert longest_path_levels(DIAMOND) == {1: 0, 2: 1, 3: 1, 4: 2, 5: 3}


def test_descendants_and_ancestors():
    assert descendants(DIAMOND, 2) == {4, 5}
    assert ancestors(DIAMOND, 4) == {1, 2, 3}
    assert descendants(DIAMOND, 5) == set()


def test_transitive_reduction_finds_implied_edges():
    adj = build_adjacency([1, 2, 3], [(1, 2), (2, 3), (1, 3)])
    assert transitive_reduction_edges(adj) == [(1, 3)]
    assert transitive_reduction_edges(DIAMOND) == []
