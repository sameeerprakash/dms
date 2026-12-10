"""
Unit IV / V — General graph algorithms for the DMS Lab (directed or undirected, optionally weighted).

Vertices are strings; edges are (u, v, weight). Everything returns step logs so the UI can show
how the algorithm progressed, not just the answer.
"""
from __future__ import annotations

import heapq
from collections import deque
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Set, Tuple

Edge = Tuple[str, str, float]
MAX_VERTICES = 40
MAX_EXACT = 12  # exponential searches (Hamiltonian, chromatic number)


@dataclass
class Graph:
    vertices: List[str]
    edges: List[Edge]
    directed: bool

    def __post_init__(self) -> None:
        names = list(dict.fromkeys(v.strip() for v in self.vertices if v.strip()))
        if not names:
            raise ValueError("Add at least one vertex.")
        if len(names) > MAX_VERTICES:
            raise ValueError(f"Use at most {MAX_VERTICES} vertices.")
        known = set(names)
        for u, v, w in self.edges:
            if u not in known or v not in known:
                raise ValueError(f"Edge {u}–{v} uses an unknown vertex.")
            if w < 0:
                raise ValueError("Weights must be non-negative.")
        self.vertices = names

    def neighbours(self) -> Dict[str, List[str]]:
        adj: Dict[str, List[str]] = {v: [] for v in self.vertices}
        for u, v, _ in self.edges:
            adj[u].append(v)
            if not self.directed and u != v:
                adj[v].append(u)
        return {v: sorted(set(ns), key=self.vertices.index) for v, ns in adj.items()}

    def weighted(self) -> Dict[str, List[Tuple[str, float]]]:
        adj: Dict[str, List[Tuple[str, float]]] = {v: [] for v in self.vertices}
        for u, v, w in self.edges:
            adj[u].append((v, w))
            if not self.directed:
                adj[v].append((u, w))
        return adj


def matrix(g: Graph) -> List[List[int]]:
    """Adjacency matrix; entries count parallel edges, loops count 1 (2 in degree terms)."""
    idx = {v: i for i, v in enumerate(g.vertices)}
    m = [[0] * len(g.vertices) for _ in g.vertices]
    for u, v, _ in g.edges:
        m[idx[u]][idx[v]] += 1
        if not g.directed and u != v:
            m[idx[v]][idx[u]] += 1
    return m


def degrees(g: Graph) -> Dict[str, Dict[str, int]]:
    out: Dict[str, Dict[str, int]] = {v: {"in": 0, "out": 0, "degree": 0} for v in g.vertices}
    for u, v, _ in g.edges:
        if g.directed:
            out[u]["out"] += 1
            out[v]["in"] += 1
            out[u]["degree"] += 1
            out[v]["degree"] += 1
        else:
            out[u]["degree"] += 1
            out[v]["degree"] += 1  # a loop adds 2
    return out


def handshake(g: Graph) -> str:
    total = sum(d["degree"] for d in degrees(g).values())
    return f"Sum of degrees = {total} = 2 × {len(g.edges)} edges (handshake lemma)."


def bfs(g: Graph, start: str) -> Dict:
    adj = g.neighbours()
    seen, order, steps = {start}, [], []
    queue = deque([start])
    tree = []
    while queue:
        u = queue.popleft()
        order.append(u)
        added = []
        for v in adj[u]:
            if v not in seen:
                seen.add(v)
                queue.append(v)
                tree.append((u, v))
                added.append(v)
        steps.append({"visit": u, "discovered": added, "frontier": list(queue)})
    return {"order": order, "steps": steps, "tree_edges": tree}


def dfs(g: Graph, start: str) -> Dict:
    adj = g.neighbours()
    seen, order, steps, tree = set(), [], [], []
    stack: List[Tuple[str, Optional[str]]] = [(start, None)]
    while stack:
        u, parent = stack.pop()
        if u in seen:
            continue
        seen.add(u)
        order.append(u)
        if parent is not None:
            tree.append((parent, u))
        for v in reversed(adj[u]):
            if v not in seen:
                stack.append((v, u))
        steps.append({"visit": u, "frontier": [v for v, _ in reversed(stack) if v not in seen]})
    return {"order": order, "steps": steps, "tree_edges": tree}


def components(g: Graph) -> List[List[str]]:
    """Connected components (weakly connected for directed graphs)."""
    und = Graph(g.vertices, g.edges, directed=False).neighbours()
    seen: Set[str] = set()
    comps = []
    for v in g.vertices:
        if v in seen:
            continue
        comp, queue = [], deque([v])
        seen.add(v)
        while queue:
            u = queue.popleft()
            comp.append(u)
            for w in und[u]:
                if w not in seen:
                    seen.add(w)
                    queue.append(w)
        comps.append(comp)
    return comps


def euler(g: Graph) -> Dict:
    """Existence by the degree conditions, construction by Hierholzer's algorithm."""
    deg = degrees(g)
    with_edges = {u for u, _, _ in g.edges} | {v for _, v, _ in g.edges}
    connected = not with_edges or any(with_edges <= set(c) for c in components(g))
    if g.directed:
        plus = [v for v in g.vertices if deg[v]["out"] - deg[v]["in"] == 1]
        minus = [v for v in g.vertices if deg[v]["in"] - deg[v]["out"] == 1]
        balanced = all(deg[v]["in"] == deg[v]["out"] for v in g.vertices if v not in plus + minus)
        circuit = connected and balanced and not plus and not minus
        path = connected and balanced and len(plus) == 1 and len(minus) == 1
        start = plus[0] if path and not circuit else next(iter(sorted(with_edges, key=g.vertices.index)), None)
        reason = ("every vertex has in-degree = out-degree" if circuit
                  else f"one vertex ({plus[0]}) has one extra out-edge and one ({minus[0]}) one extra in-edge" if path
                  else "the in/out-degree conditions fail" if connected else "the edges are not all connected")
    else:
        odd = [v for v in g.vertices if deg[v]["degree"] % 2]
        circuit = connected and not odd
        path = connected and len(odd) == 2
        start = odd[0] if path else next(iter(sorted(with_edges, key=g.vertices.index)), None)
        reason = ("every vertex has even degree" if circuit
                  else f"exactly two vertices have odd degree ({', '.join(odd)})" if path
                  else f"{len(odd)} vertices have odd degree ({', '.join(odd)})" if connected else "the edges are not all connected")

    trail: List[str] = []
    if (circuit or path) and start is not None and g.edges:
        remaining: Dict[str, List[Tuple[str, int]]] = {v: [] for v in g.vertices}
        for i, (u, v, _) in enumerate(g.edges):
            remaining[u].append((v, i))
            if not g.directed:
                remaining[v].append((u, i))
        used = [False] * len(g.edges)
        stack, out = [start], []
        while stack:
            u = stack[-1]
            while remaining[u] and used[remaining[u][-1][1]]:
                remaining[u].pop()
            if remaining[u]:
                v, i = remaining[u].pop()
                used[i] = True
                stack.append(v)
            else:
                out.append(stack.pop())
        trail = out[::-1]
    return {"has_circuit": circuit, "has_path": path or circuit, "reason": reason, "trail": trail}


def hamiltonian(g: Graph) -> Dict:
    """Backtracking search (exponential — there is no known efficient test)."""
    n = len(g.vertices)
    if n > MAX_EXACT:
        raise ValueError(f"Hamiltonian search is exponential; use at most {MAX_EXACT} vertices.")
    adj = {v: set(ns) for v, ns in g.neighbours().items()}
    explored = 0
    best_path: Optional[List[str]] = None
    best_cycle: Optional[List[str]] = None

    def extend(path: List[str], seen: Set[str]) -> None:
        nonlocal explored, best_path, best_cycle
        explored += 1
        if best_cycle or explored > 200_000:
            return
        if len(path) == n:
            if best_path is None:
                best_path = path[:]
            if path[0] in adj[path[-1]] and (n > 2 or g.directed):
                best_cycle = path + [path[0]]
            return
        for v in g.vertices:
            if v in adj[path[-1]] and v not in seen:
                seen.add(v)
                path.append(v)
                extend(path, seen)
                path.pop()
                seen.remove(v)

    for s in g.vertices:
        extend([s], {s})
        if best_cycle:
            break
    return {"path": best_path, "cycle": best_cycle, "explored": explored}


def colouring(g: Graph) -> Dict:
    """Welsh–Powell greedy colouring, plus the exact chromatic number for small graphs."""
    adj = {v: set(ns) - {v} for v, ns in Graph(g.vertices, g.edges, directed=False).neighbours().items()}
    order = sorted(g.vertices, key=lambda v: (-len(adj[v]), g.vertices.index(v)))
    greedy: Dict[str, int] = {}
    for v in order:
        used = {greedy[u] for u in adj[v] if u in greedy}
        greedy[v] = next(c for c in range(len(g.vertices) + 1) if c not in used)
    greedy_count = len(set(greedy.values())) if greedy else 0

    exact: Optional[Dict[str, int]] = None
    chromatic: Optional[int] = None
    if len(g.vertices) <= MAX_EXACT:
        for k in range(1, greedy_count + 1):
            assignment: Dict[str, int] = {}

            def solve(i: int) -> bool:
                if i == len(order):
                    return True
                v = order[i]
                for c in range(k):
                    if all(assignment.get(u) != c for u in adj[v]):
                        assignment[v] = c
                        if solve(i + 1):
                            return True
                        del assignment[v]
                return False

            if solve(0):
                exact, chromatic = dict(assignment), k
                break
    return {"greedy": greedy, "greedy_colours": greedy_count, "order": order, "exact": exact, "chromatic_number": chromatic}


def dijkstra(g: Graph, source: str, target: Optional[str] = None) -> Dict:
    adj = g.weighted()
    dist = {v: float("inf") for v in g.vertices}
    prev: Dict[str, Optional[str]] = {v: None for v in g.vertices}
    dist[source] = 0
    heap = [(0.0, source)]
    done: Set[str] = set()
    steps = []
    while heap:
        d, u = heapq.heappop(heap)
        if u in done:
            continue
        done.add(u)
        relaxed = []
        for v, w in adj[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                prev[v] = u
                heapq.heappush(heap, (dist[v], v))
                relaxed.append(v)
        steps.append({"settle": u, "distance": d, "relaxed": relaxed})
    path: List[str] = []
    if target and dist.get(target, float("inf")) < float("inf"):
        node: Optional[str] = target
        while node is not None:
            path.append(node)
            node = prev[node]
        path.reverse()
    return {"distances": {v: (None if d == float("inf") else d) for v, d in dist.items()}, "path": path, "steps": steps}


def kruskal(g: Graph) -> Dict:
    parent = {v: v for v in g.vertices}

    def find(v: str) -> str:
        while parent[v] != v:
            parent[v] = parent[parent[v]]
            v = parent[v]
        return v

    tree, steps, total = [], [], 0.0
    for u, v, w in sorted(g.edges, key=lambda e: (e[2], g.vertices.index(e[0]), g.vertices.index(e[1]))):
        ru, rv = find(u), find(v)
        if ru == rv:
            steps.append({"edge": [u, v, w], "taken": False, "why": "would form a cycle"})
            continue
        parent[ru] = rv
        tree.append((u, v, w))
        total += w
        steps.append({"edge": [u, v, w], "taken": True, "why": "lightest edge joining two components"})
    spanning = len(tree) == len(g.vertices) - 1
    return {"edges": tree, "total": total, "spanning": spanning, "steps": steps}


@dataclass
class Activity:
    name: str
    duration: float
    prerequisites: List[str] = field(default_factory=list)


def critical_path(activities: Sequence[Activity]) -> Dict:
    """Critical Path Method on a DAG: earliest/latest start, slack, and the critical chain."""
    names = [a.name for a in activities]
    by = {a.name: a for a in activities}
    for a in activities:
        for p in a.prerequisites:
            if p not in by:
                raise ValueError(f"Unknown prerequisite '{p}' for '{a.name}'.")
    from app.dms.graphs import CycleError, build_adjacency, topological_sort

    adj = build_adjacency(names, [(p, a.name) for a in activities for p in a.prerequisites])
    try:
        order = topological_sort(adj)
    except CycleError as exc:
        raise ValueError("The activities contain a cycle: " + " → ".join(exc.cycle)) from None
    es: Dict[str, float] = {}
    for v in order:
        es[v] = max((es[p] + by[p].duration for p in by[v].prerequisites), default=0.0)
    finish = max((es[v] + by[v].duration for v in names), default=0.0)
    ls: Dict[str, float] = {}
    for v in reversed(order):
        succ = adj[v]
        ls[v] = min((ls[s] for s in succ), default=finish) - by[v].duration
    rows = [
        {"name": v, "duration": by[v].duration, "earliest_start": es[v], "earliest_finish": es[v] + by[v].duration,
         "latest_start": ls[v], "latest_finish": ls[v] + by[v].duration, "slack": round(ls[v] - es[v], 6)}
        for v in order
    ]
    critical = [r["name"] for r in rows if abs(r["slack"]) < 1e-9]
    chain: List[str] = []
    current = next((v for v in order if abs(ls[v] - es[v]) < 1e-9 and es[v] == 0), None)
    while current is not None:
        chain.append(current)
        current = next((s for s in adj[current] if abs(ls[s] - es[s]) < 1e-9 and abs(es[s] - (es[current] + by[current].duration)) < 1e-9), None)
    return {"order": order, "rows": rows, "project_length": finish, "critical": critical, "critical_path": chain}


def colour_groups(groups: Dict[str, Sequence[str]]) -> Dict:
    """
    Study-group / shared-resource scheduling: two activities conflict if they share a member (or a
    resource), so they can't run in the same time slot. Colour the conflict graph: each colour is a
    time slot, and the chromatic number is the fewest slots that avoid every clash.
    """
    names = list(groups)
    edges = []
    shared: Dict[str, List[str]] = {}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            common = sorted(set(groups[a]) & set(groups[b]))
            if common:
                edges.append((a, b, 1.0))
                shared[f"{a}|{b}"] = common
    g = Graph(names, edges, directed=False)
    result = colouring(g)
    best = result["exact"] or result["greedy"]
    slots: Dict[int, List[str]] = {}
    for name, colour in best.items():
        slots.setdefault(colour, []).append(name)
    return {"conflicts": [[a, b, shared[f"{a}|{b}"]] for a, b, _ in edges], "colouring": result,
            "slots": [sorted(v, key=names.index) for _, v in sorted(slots.items())]}
