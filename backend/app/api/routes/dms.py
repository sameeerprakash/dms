"""DMS Lab endpoints. Pure algorithms take explicit input; the /dms/my/* endpoints use the student's data."""
from __future__ import annotations

from dataclasses import asdict
from typing import Dict, List, Literal, Optional, Tuple

from fastapi import APIRouter, Depends, Query
from pydantic import Field
from sqlalchemy.orm import Session
from typing_extensions import Annotated

from datetime import datetime

from app.api.deps import get_current_user, get_now
from app.core.errors import InvalidInput
from app.db.session import get_db
from app.dms import assignment, combinatorics, graph_theory, logic, relations, trees
from app.models import User
from app.schemas.common import InputModel
from app.services import lab

router = APIRouter(prefix="/dms", tags=["dms-lab"])

Label = Annotated[str, Field(min_length=1, max_length=40)]


def _run(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except (ValueError, KeyError) as exc:
        message = exc.args[0] if exc.args else "Invalid input."
        raise InvalidInput(str(message), code="invalid_input") from None


# ---------- Unit I: logic ----------
class FormulaIn(InputModel):
    formula: Annotated[str, Field(min_length=1, max_length=200)]


class EquivalenceIn(InputModel):
    left: Annotated[str, Field(min_length=1, max_length=200)]
    right: Annotated[str, Field(min_length=1, max_length=200)]


@router.post("/logic/truth-table")
def truth_table(data: FormulaIn):
    table = _run(logic.truth_table, data.formula)
    out = asdict(table)
    out["rows"] = [{"values": v, "results": r} for v, r in table.rows]
    return out


@router.post("/logic/equivalence")
def equivalence(data: EquivalenceIn):
    return asdict(_run(logic.equivalent, data.left, data.right))


@router.get("/my/predicates")
def my_predicates(within_days: int = Query(7, ge=1, le=60), user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return lab.predicates(db, user, now, within_days)


# ---------- Unit II: relations ----------
class RelationIn(InputModel):
    elements: Annotated[List[Label], Field(min_length=1, max_length=12)]
    pairs: Annotated[List[Tuple[Label, Label]], Field(max_length=144)]


@router.post("/relations")
def relation(data: RelationIn):
    return asdict(_run(relations.analyse, data.elements, data.pairs))


# ---------- Unit III: counting ----------
class CountIn(InputModel):
    kind: Literal["permutations", "combinations", "repetition"]
    items: Annotated[List[Label], Field(min_length=0, max_length=60)]
    r: Annotated[int, Field(ge=0, le=60)]


class BinomialIn(InputModel):
    n: Annotated[int, Field(ge=0, le=30)]
    k: Annotated[int, Field(ge=0, le=30)]


class PigeonholeIn(InputModel):
    items: Annotated[int, Field(ge=0, le=10**9)]
    boxes: Annotated[int, Field(ge=1, le=10**6)]


class DagIn(InputModel):
    vertices: Annotated[List[int], Field(min_length=1, max_length=18)]
    edges: Annotated[List[Tuple[int, int]], Field(max_length=200)]


@router.post("/counting")
def counting(data: CountIn):
    fn = {"permutations": combinatorics.permutations, "combinations": combinatorics.combinations,
          "repetition": combinatorics.combinations_with_repetition}[data.kind]
    out = asdict(_run(fn, data.items, data.r))
    out["value"] = str(out["value"])  # may exceed JS safe integers
    out["total_examples"] = str(out["total_examples"])
    return out


@router.post("/binomial")
def binomial(data: BinomialIn):
    return asdict(_run(combinatorics.binomial, data.n, data.k))


@router.post("/pigeonhole")
def pigeonhole(data: PigeonholeIn):
    return asdict(_run(combinatorics.pigeonhole, data.items, data.boxes))


@router.post("/orderings")
def orderings(data: DagIn):
    from app.dms import graphs

    def check():
        adj = graphs.build_adjacency(data.vertices, data.edges)
        cycle = graphs.find_cycle(adj)
        if cycle:
            raise ValueError("Those prerequisites contain a cycle, so no valid order exists.")
        return combinatorics.count_valid_orderings(data.vertices, data.edges)

    out = asdict(_run(check))
    out["unrestricted"], out["valid"] = str(out["unrestricted"]), str(out["valid"])
    return out


# ---------- Unit IV: graphs ----------
class GraphIn(InputModel):
    vertices: Annotated[List[Label], Field(min_length=1, max_length=40)]
    edges: Annotated[List[Tuple[Label, Label, float]], Field(max_length=400)]
    directed: bool = False
    start: Optional[Label] = None
    target: Optional[Label] = None


@router.post("/graph")
def graph(data: GraphIn):
    g = _run(graph_theory.Graph, data.vertices, data.edges, data.directed)
    start = data.start if data.start in g.vertices else g.vertices[0]
    result = {
        "vertices": g.vertices,
        "directed": g.directed,
        "matrix": graph_theory.matrix(g),
        "adjacency_list": g.neighbours(),
        "degrees": graph_theory.degrees(g),
        "handshake": graph_theory.handshake(g),
        "bfs": graph_theory.bfs(g, start),
        "dfs": graph_theory.dfs(g, start),
        "components": graph_theory.components(g),
        "euler": graph_theory.euler(g),
        "colouring": graph_theory.colouring(g) if not g.directed else None,
        "dijkstra": graph_theory.dijkstra(g, start, data.target if data.target in g.vertices else None),
        "mst": graph_theory.kruskal(g) if not g.directed else None,
        "start": start,
    }
    try:
        result["hamiltonian"] = graph_theory.hamiltonian(g)
    except ValueError as exc:
        result["hamiltonian"] = {"error": str(exc)}
    return result


# ---------- Unit V: applications ----------
class ActivityIn(InputModel):
    name: Label
    duration: Annotated[float, Field(gt=0, le=1000)]
    prerequisites: Annotated[List[Label], Field(max_length=40)] = []


class CriticalPathIn(InputModel):
    activities: Annotated[List[ActivityIn], Field(min_length=1, max_length=40)]


class TreeIn(InputModel):
    parent: Annotated[Dict[Label, Optional[Label]], Field(min_length=1, max_length=80)]


class AssignmentIn(InputModel):
    cost: Annotated[List[Annotated[List[Annotated[float, Field(ge=0, le=10**6)]], Field(min_length=1, max_length=12)]], Field(min_length=1, max_length=10)]


class GroupsIn(InputModel):
    groups: Annotated[Dict[Label, Annotated[List[Label], Field(max_length=30)]], Field(min_length=1, max_length=12)]


@router.post("/critical-path")
def critical_path(data: CriticalPathIn):
    acts = [graph_theory.Activity(a.name, a.duration, a.prerequisites) for a in data.activities]
    return _run(graph_theory.critical_path, acts)


@router.post("/tree")
def tree(data: TreeIn):
    return _run(trees.analyse_tree, data.parent)


@router.post("/assignment")
def assign(data: AssignmentIn):
    optimal = _run(assignment.hungarian, data.cost)
    greedy = _run(assignment.greedy, data.cost)
    brute = assignment.brute_force(data.cost)
    infeasible = optimal["total"] >= assignment.FORBIDDEN
    return {"optimal": optimal, "greedy": greedy, "brute_force": brute, "infeasible": infeasible,
            "forbidden": assignment.FORBIDDEN}


@router.post("/study-groups")
def study_groups(data: GroupsIn):
    return _run(graph_theory.colour_groups, data.groups)


@router.get("/my/workspace")
def my_workspace(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return lab.workspace(db, user, now)


@router.get("/my/assignment")
def my_assignment(user: User = Depends(get_current_user), db: Session = Depends(get_db), now: datetime = Depends(get_now)):
    return lab.assignment_problem(db, user, now)
