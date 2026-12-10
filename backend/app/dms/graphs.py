"""
Directed-graph algorithms used by the Dependency Map, the planner and the DMS Lab.

A dependency graph G = (V, E) has one vertex per task and a directed edge (u, v) when task v
requires task u first. Every function here is pure: vertices are any sortable hashable values
(task ids in the app), results are deterministic (ties broken by vertex order), and nothing
touches the database.

Complexities use n = |V| and m = |E|.
"""
from __future__ import annotations

from collections import deque
from typing import Dict, Hashable, Iterable, List, Optional, Sequence, Set, Tuple, TypeVar

V = TypeVar("V", bound=Hashable)
Adjacency = Dict[V, List[V]]


class CycleError(ValueError):
    """Raised when an operation needs a DAG but the graph has a directed cycle."""

    def __init__(self, cycle: List):
        super().__init__(f"graph contains a cycle: {' -> '.join(map(str, cycle))}")
        self.cycle = cycle


def build_adjacency(vertices: Iterable[V], edges: Iterable[Tuple[V, V]]) -> Adjacency:
    """Adjacency list with sorted, de-duplicated neighbour lists. O(n + m log m)."""
    adj: Dict[V, Set[V]] = {v: set() for v in vertices}
    for u, v in edges:
        if u not in adj or v not in adj:
            raise KeyError(f"edge ({u}, {v}) uses an unknown vertex")
        adj[u].add(v)
    return {v: sorted(neighbours) for v, neighbours in sorted(adj.items())}


def reverse(adj: Adjacency) -> Adjacency:
    rev: Dict[V, List[V]] = {v: [] for v in adj}
    for u, neighbours in adj.items():
        for v in neighbours:
            rev[v].append(u)
    return {v: sorted(ns) for v, ns in rev.items()}


def find_path(adj: Adjacency, source: V, target: V) -> Optional[List[V]]:
    """A shortest directed path source → … → target by BFS, or None. O(n + m)."""
    if source == target:
        return [source]
    parent: Dict[V, V] = {}
    seen = {source}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v in adj.get(u, []):
            if v in seen:
                continue
            parent[v] = u
            if v == target:
                path = [v]
                while path[-1] != source:
                    path.append(parent[path[-1]])
                return path[::-1]
            seen.add(v)
            queue.append(v)
    return None


def would_create_cycle(adj: Adjacency, u: V, v: V) -> Optional[List[V]]:
    """
    Adding edge (u, v) to a DAG creates a cycle iff v already reaches u.
    Returns the cycle u → v → … → u that the edge would close, or None. O(n + m).
    """
    if u == v:
        return [u, u]
    path = find_path(adj, v, u)
    return [u] + path if path else None


def find_cycle(adj: Adjacency) -> Optional[List[V]]:
    """
    Any directed cycle as [a, b, …, a], or None if the graph is acyclic.
    Iterative three-colour DFS: reaching a GREY (on-stack) vertex means a back edge. O(n + m).
    """
    WHITE, GREY, BLACK = 0, 1, 2
    colour = {v: WHITE for v in adj}
    parent: Dict[V, Optional[V]] = {}
    for root in adj:
        if colour[root] != WHITE:
            continue
        parent[root] = None
        stack: List[Tuple[V, int]] = [(root, 0)]
        colour[root] = GREY
        while stack:
            u, i = stack[-1]
            neighbours = adj[u]
            if i < len(neighbours):
                stack[-1] = (u, i + 1)
                w = neighbours[i]
                if colour[w] == GREY:  # back edge u → w closes a cycle
                    cycle = [w]
                    node: Optional[V] = u
                    while node is not None and node != w:
                        cycle.append(node)
                        node = parent[node]
                    cycle.append(w)
                    return cycle[::-1]
                if colour[w] == WHITE:
                    colour[w] = GREY
                    parent[w] = u
                    stack.append((w, 0))
            else:
                colour[u] = BLACK
                stack.pop()
    return None


def topological_sort(adj: Adjacency) -> List[V]:
    """
    Kahn's algorithm: repeatedly output a vertex with in-degree 0. Among ready vertices the
    smallest comes first, so the order is reproducible. Raises CycleError on a cycle. O(n log n + m).
    """
    import heapq

    indegree = {v: 0 for v in adj}
    for neighbours in adj.values():
        for v in neighbours:
            indegree[v] += 1
    ready = [v for v, d in indegree.items() if d == 0]
    heapq.heapify(ready)
    order: List[V] = []
    while ready:
        u = heapq.heappop(ready)
        order.append(u)
        for v in adj[u]:
            indegree[v] -= 1
            if indegree[v] == 0:
                heapq.heappush(ready, v)
    if len(order) != len(adj):
        raise CycleError(find_cycle(adj) or [])
    return order


def longest_path_levels(adj: Adjacency) -> Dict[V, int]:
    """
    Layer of each vertex = length of the longest path reaching it (sources are layer 0).
    Every edge goes from a lower layer to a strictly higher one, which gives a clean
    left-to-right drawing and tells how many "rounds" of work must happen first. O(n + m).
    """
    level = {v: 0 for v in adj}
    for u in topological_sort(adj):
        for v in adj[u]:
            level[v] = max(level[v], level[u] + 1)
    return level


def descendants(adj: Adjacency, start: V) -> Set[V]:
    """Every vertex reachable from `start` (excluding it). O(n + m)."""
    seen: Set[V] = set()
    stack = list(adj.get(start, []))
    while stack:
        v = stack.pop()
        if v not in seen:
            seen.add(v)
            stack.extend(adj.get(v, []))
    return seen


def ancestors(adj: Adjacency, start: V) -> Set[V]:
    return descendants(reverse(adj), start)


def transitive_reduction_edges(adj: Adjacency) -> List[Tuple[V, V]]:
    """
    Edges (u, v) of a DAG that are *redundant*: v is still reachable from u without them.
    Useful to point out prerequisites that are already implied. O(m · (n + m)).
    """
    redundant = []
    for u, neighbours in adj.items():
        for v in neighbours:
            others = {u2: [w for w in ns if not (u2 == u and w == v)] for u2, ns in adj.items()}
            if find_path(others, u, v):
                redundant.append((u, v))
    return redundant


def edges_of(adj: Adjacency) -> List[Tuple[V, V]]:
    return [(u, v) for u, ns in adj.items() for v in ns]


def count_vertices_edges(adj: Adjacency) -> Tuple[int, int]:
    return len(adj), sum(len(ns) for ns in adj.values())


__all__: Sequence[str] = [
    "CycleError",
    "ancestors",
    "build_adjacency",
    "count_vertices_edges",
    "descendants",
    "edges_of",
    "find_cycle",
    "find_path",
    "longest_path_levels",
    "reverse",
    "topological_sort",
    "transitive_reduction_edges",
    "would_create_cycle",
]
