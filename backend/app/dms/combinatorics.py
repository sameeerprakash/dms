"""
Unit III — Counting.

Exact integer arithmetic throughout (Python ints never overflow). Enumeration helpers list
the actual arrangements when there are few enough to show.
"""
from __future__ import annotations

import itertools
from dataclasses import dataclass
from math import comb, factorial, perm
from typing import Dict, List, Sequence, Tuple

MAX_N = 60
MAX_LISTED = 120
MAX_DAG_VERTICES = 18


@dataclass
class Count:
    value: int
    formula: str
    substituted: str
    examples: List[List[str]]
    total_examples: int


def _check(n: int, r: int) -> None:
    if not (0 <= n <= MAX_N) or not (0 <= r <= MAX_N):
        raise ValueError(f"Use 0 ≤ n, r ≤ {MAX_N}.")


def permutations(items: Sequence[str], r: int) -> Count:
    n = len(items)
    _check(n, r)
    if r > n:
        raise ValueError("r can't be larger than n for arrangements without repetition.")
    value = perm(n, r)
    examples = [list(p) for p in itertools.islice(itertools.permutations(items, r), MAX_LISTED)]
    return Count(value, "P(n, r) = n! / (n − r)!", f"P({n}, {r}) = {n}! / {n - r}! = {value}", examples, value)


def combinations(items: Sequence[str], r: int) -> Count:
    n = len(items)
    _check(n, r)
    if r > n:
        raise ValueError("r can't be larger than n for selections without repetition.")
    value = comb(n, r)
    examples = [list(c) for c in itertools.islice(itertools.combinations(items, r), MAX_LISTED)]
    return Count(value, "C(n, r) = n! / (r! (n − r)!)", f"C({n}, {r}) = {n}! / ({r}! · {n - r}!) = {value}", examples, value)


def combinations_with_repetition(items: Sequence[str], r: int) -> Count:
    """Choosing r items from n kinds when kinds may repeat (stars and bars)."""
    n = len(items)
    _check(n, r)
    if n == 0 and r > 0:
        raise ValueError("Need at least one kind of item.")
    value = comb(n + r - 1, r) if n else 1
    examples = [list(c) for c in itertools.islice(itertools.combinations_with_replacement(items, r), MAX_LISTED)]
    return Count(
        value,
        "C(n + r − 1, r)  (stars and bars)",
        f"C({n} + {r} − 1, {r}) = C({n + r - 1}, {r}) = {value}",
        examples,
        value,
    )


@dataclass
class Binomial:
    n: int
    k: int
    value: int
    pascal_rows: List[List[int]]
    expansion: List[Dict]
    row_sum: int


def binomial(n: int, k: int) -> Binomial:
    if not (0 <= n <= 30) or not (0 <= k <= n):
        raise ValueError("Use 0 ≤ k ≤ n ≤ 30.")
    rows = [[comb(i, j) for j in range(i + 1)] for i in range(n + 1)]
    terms = [{"coefficient": comb(n, j), "x_power": n - j, "y_power": j} for j in range(n + 1)]
    return Binomial(n, k, comb(n, k), rows, terms, sum(rows[-1]))


@dataclass
class OrderingCount:
    vertices: int
    unrestricted: int  # n!
    valid: int  # linear extensions of the DAG
    examples: List[List[int]]
    fraction: float


def count_valid_orderings(vertices: Sequence[int], edges: Sequence[Tuple[int, int]]) -> OrderingCount:
    """
    Number of orders to do n tasks that respect every prerequisite = number of linear extensions
    of the partial order. Counting them is #P-complete in general, so we use exact dynamic
    programming over subsets: ways(S) = Σ ways(S \\ {v}) over v ∈ S with all prerequisites of v in
    S \\ {v}... computed forwards. O(2ⁿ · n) — fine for n ≤ 18.
    """
    vs = list(vertices)
    n = len(vs)
    if n > MAX_DAG_VERTICES:
        raise ValueError(f"Counting is exponential; use at most {MAX_DAG_VERTICES} tasks.")
    idx = {v: i for i, v in enumerate(vs)}
    need = [0] * n
    for u, v in edges:
        need[idx[v]] |= 1 << idx[u]
    ways = [0] * (1 << n)
    ways[0] = 1
    for mask in range(1 << n):
        if not ways[mask]:
            continue
        for i in range(n):
            if not mask & (1 << i) and (need[i] & mask) == need[i]:
                ways[mask | (1 << i)] += ways[mask]
    valid = ways[(1 << n) - 1]

    examples: List[List[int]] = []

    def backtrack(order: List[int], done: int) -> None:
        if len(examples) >= 12:
            return
        if len(order) == n:
            examples.append([vs[i] for i in order])
            return
        for i in range(n):
            if not done & (1 << i) and (need[i] & done) == need[i]:
                backtrack(order + [i], done | (1 << i))

    backtrack([], 0)
    total = factorial(n)
    return OrderingCount(n, total, valid, examples, valid / total if total else 1.0)


@dataclass
class Pigeonhole:
    items: int
    boxes: int
    guaranteed: int  # some box holds at least this many
    explanation: str


def pigeonhole(items: int, boxes: int) -> Pigeonhole:
    if items < 0 or boxes <= 0 or items > 10**9:
        raise ValueError("Use a non-negative number of items and at least one box.")
    k = -(-items // boxes)
    return Pigeonhole(
        items,
        boxes,
        k,
        f"Spreading {items} items over {boxes} boxes as evenly as possible still leaves one box with "
        f"⌈{items}/{boxes}⌉ = {k}. If every box held at most {k - 1}, there would be at most "
        f"{boxes} · {k - 1} = {boxes * (k - 1)} < {items} items — a contradiction.",
    )
