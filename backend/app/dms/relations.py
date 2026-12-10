"""
Unit II — Relations on a finite set A, represented as a set of ordered pairs R ⊆ A × A.

Property checks return a witness (the pair that breaks the property) so the explanation can
say *why*. Closures are computed exactly; the transitive closure uses Warshall's algorithm and
records the matrix after each pivot so the student can follow it step by step.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Set, Tuple

Pair = Tuple[str, str]


@dataclass
class PropertyResult:
    holds: bool
    explanation: str
    witness: Optional[List[str]] = None


@dataclass
class RelationAnalysis:
    elements: List[str]
    pairs: List[Pair]
    matrix: List[List[int]]
    properties: Dict[str, PropertyResult]
    kind: List[str]
    reflexive_closure: List[Pair]
    symmetric_closure: List[Pair]
    transitive_closure: List[Pair]
    warshall_steps: List[Dict]
    equivalence_classes: Optional[List[List[str]]] = None
    hasse_edges: Optional[List[Pair]] = None
    minimal: Optional[List[str]] = None
    maximal: Optional[List[str]] = None
    added_by_transitivity: List[Pair] = field(default_factory=list)


def validate(elements: Sequence[str], pairs: Sequence[Pair]) -> Tuple[List[str], List[Pair]]:
    elems = list(dict.fromkeys(e.strip() for e in elements if e.strip()))
    if not elems:
        raise ValueError("The set A needs at least one element.")
    known = set(elems)
    clean = []
    for a, b in pairs:
        if a not in known or b not in known:
            raise ValueError(f"({a}, {b}) uses an element that isn't in A.")
        if (a, b) not in clean:
            clean.append((a, b))
    return elems, clean


def to_matrix(elements: List[str], pairs: Sequence[Pair]) -> List[List[int]]:
    idx = {e: i for i, e in enumerate(elements)}
    m = [[0] * len(elements) for _ in elements]
    for a, b in pairs:
        m[idx[a]][idx[b]] = 1
    return m


def from_matrix(elements: List[str], m: List[List[int]]) -> List[Pair]:
    return [(elements[i], elements[j]) for i in range(len(elements)) for j in range(len(elements)) if m[i][j]]


def warshall(elements: List[str], pairs: Sequence[Pair]) -> Tuple[List[List[int]], List[Dict]]:
    """W_k[i][j] = W_{k-1}[i][j] OR (W_{k-1}[i][k] AND W_{k-1}[k][j]). O(n³)."""
    m = to_matrix(elements, pairs)
    steps = []
    n = len(elements)
    for k in range(n):
        added = []
        for i in range(n):
            if not m[i][k]:
                continue
            for j in range(n):
                if m[k][j] and not m[i][j]:
                    m[i][j] = 1
                    added.append((elements[i], elements[j]))
        steps.append({"pivot": elements[k], "added": added, "matrix": [row[:] for row in m]})
    return m, steps


def analyse(elements: Sequence[str], pairs: Sequence[Pair]) -> RelationAnalysis:
    elems, rel = validate(elements, pairs)
    R: Set[Pair] = set(rel)
    props: Dict[str, PropertyResult] = {}

    missing_loop = next((a for a in elems if (a, a) not in R), None)
    props["reflexive"] = PropertyResult(
        missing_loop is None,
        "Every element is related to itself." if missing_loop is None else f"({missing_loop}, {missing_loop}) ∉ R.",
        None if missing_loop is None else [missing_loop, missing_loop],
    )
    loop = next((a for a in elems if (a, a) in R), None)
    props["irreflexive"] = PropertyResult(
        loop is None,
        "No element is related to itself." if loop is None else f"({loop}, {loop}) ∈ R.",
        None if loop is None else [loop, loop],
    )
    asym = next(((a, b) for a, b in rel if (b, a) not in R), None)
    props["symmetric"] = PropertyResult(
        asym is None,
        "Whenever (a, b) ∈ R, (b, a) ∈ R too." if asym is None else f"({asym[0]}, {asym[1]}) ∈ R but ({asym[1]}, {asym[0]}) ∉ R.",
        None if asym is None else list(asym),
    )
    both = next(((a, b) for a, b in rel if a != b and (b, a) in R), None)
    props["antisymmetric"] = PropertyResult(
        both is None,
        "No two distinct elements are related both ways." if both is None else f"Both ({both[0]}, {both[1]}) and ({both[1]}, {both[0]}) are in R.",
        None if both is None else list(both),
    )
    props["asymmetric"] = PropertyResult(
        props["irreflexive"].holds and props["antisymmetric"].holds,
        "Never related both ways, not even to itself (irreflexive + antisymmetric).",
    )
    trans = next(((a, b, c) for a, b in rel for b2, c in rel if b == b2 and (a, c) not in R), None)
    props["transitive"] = PropertyResult(
        trans is None,
        "Whenever (a, b) and (b, c) are in R, so is (a, c)." if trans is None
        else f"({trans[0]}, {trans[1]}) and ({trans[1]}, {trans[2]}) ∈ R but ({trans[0]}, {trans[2]}) ∉ R.",
        None if trans is None else list(trans),
    )

    kind = []
    if props["reflexive"].holds and props["symmetric"].holds and props["transitive"].holds:
        kind.append("equivalence relation")
    if props["reflexive"].holds and props["antisymmetric"].holds and props["transitive"].holds:
        kind.append("partial order")
    if props["irreflexive"].holds and props["transitive"].holds:
        kind.append("strict partial order")

    closure_m, steps = warshall(elems, rel)
    transitive = from_matrix(elems, closure_m)
    analysis = RelationAnalysis(
        elements=elems,
        pairs=rel,
        matrix=to_matrix(elems, rel),
        properties=props,
        kind=kind,
        reflexive_closure=rel + [(a, a) for a in elems if (a, a) not in R],
        symmetric_closure=rel + [(b, a) for a, b in rel if (b, a) not in R and a != b],
        transitive_closure=transitive,
        warshall_steps=steps,
        added_by_transitivity=[p for p in transitive if p not in R],
    )

    if "equivalence relation" in kind:
        classes: List[List[str]] = []
        for a in elems:
            if not any(a in c for c in classes):
                classes.append([b for b in elems if (a, b) in R])
        analysis.equivalence_classes = classes
    if "partial order" in kind or "strict partial order" in kind:
        strict = {(a, b) for a, b in rel if a != b}
        analysis.hasse_edges = sorted(
            (a, b) for a, b in strict if not any((a, c) in strict and (c, b) in strict for c in elems if c not in (a, b))
        )
        analysis.minimal = [b for b in elems if not any((a, b) in strict for a in elems)]
        analysis.maximal = [a for a in elems if not any((a, b) in strict for b in elems)]
    return analysis
