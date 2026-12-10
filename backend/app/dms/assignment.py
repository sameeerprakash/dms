"""
Unit V — Assignment optimisation.

Given an n × m cost matrix (rows = tasks, columns = study slots), find the one-to-one assignment
with minimum total cost. The Hungarian algorithm (Kuhn–Munkres, potentials version) solves this
*exactly* in O(n² m). For small cases we also brute-force all assignments to show the answer is
optimal, and compare with a naive greedy choice that can be worse.
"""
from __future__ import annotations

import itertools
from typing import Dict, List, Optional, Sequence

INF = float("inf")
FORBIDDEN = 10**6  # cost used for infeasible pairs (e.g. a slot after the task's deadline)


def hungarian(cost: Sequence[Sequence[float]]) -> Dict:
    n = len(cost)
    if n == 0:
        return {"assignment": [], "total": 0.0}
    m = len(cost[0])
    if any(len(row) != m for row in cost):
        raise ValueError("Every row needs the same number of columns.")
    if n > m:
        raise ValueError("Need at least as many slots (columns) as tasks (rows).")
    # 1-indexed potentials implementation (e-maxx).
    u = [0.0] * (n + 1)
    v = [0.0] * (m + 1)
    p = [0] * (m + 1)
    way = [0] * (m + 1)
    for i in range(1, n + 1):
        p[0] = i
        j0 = 0
        minv = [INF] * (m + 1)
        used = [False] * (m + 1)
        while True:
            used[j0] = True
            i0, delta, j1 = p[j0], INF, 0
            for j in range(1, m + 1):
                if not used[j]:
                    cur = cost[i0 - 1][j - 1] - u[i0] - v[j]
                    if cur < minv[j]:
                        minv[j], way[j] = cur, j0
                    if minv[j] < delta:
                        delta, j1 = minv[j], j
            for j in range(m + 1):
                if used[j]:
                    u[p[j]] += delta
                    v[j] -= delta
                else:
                    minv[j] -= delta
            j0 = j1
            if p[j0] == 0:
                break
        while True:
            j1 = way[j0]
            p[j0] = p[j1]
            j0 = j1
            if j0 == 0:
                break
    assignment = [-1] * n
    for j in range(1, m + 1):
        if p[j]:
            assignment[p[j] - 1] = j - 1
    total = sum(cost[i][assignment[i]] for i in range(n))
    return {"assignment": assignment, "total": total}


def greedy(cost: Sequence[Sequence[float]]) -> Dict:
    """Row by row, take the cheapest free column. Fast and intuitive — but not always optimal."""
    taken: set = set()
    assignment: List[int] = []
    for row in cost:
        j = min((j for j in range(len(row)) if j not in taken), key=lambda j: row[j])
        taken.add(j)
        assignment.append(j)
    return {"assignment": assignment, "total": sum(cost[i][j] for i, j in enumerate(assignment))}


def brute_force(cost: Sequence[Sequence[float]]) -> Optional[Dict]:
    n, m = len(cost), len(cost[0]) if cost else 0
    if n > 7 or m > 8:
        return None
    best: Optional[Dict] = None
    count = 0
    for cols in itertools.permutations(range(m), n):
        count += 1
        total = sum(cost[i][c] for i, c in enumerate(cols))
        if best is None or total < best["total"]:
            best = {"assignment": list(cols), "total": total}
    if best is not None:
        best["checked"] = count
    return best
