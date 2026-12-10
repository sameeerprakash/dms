"""DMS Lab helpers that build discrete-maths problems from the student's own data."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Dict, List, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.dms import assignment as hung
from app.engine.slots import CapacityIndex, generate_slots
from app.engine.urgency import TaskFacts, score
from app.models import Subject, User
from app.models.enums import TaskStatus
from app.services import academic
from app.services.profile import current_semester, load_availability, preferences
from app.services.tasks import load_index


def workspace(db: Session, user: User, now: datetime) -> Dict:
    """Compact snapshot of the student's tasks and subjects for 'use my data' buttons."""
    index = load_index(db, user)
    sem = current_semester(db, user)
    subjects = db.scalars(select(Subject).where(Subject.user_id == user.id, Subject.semester_id == (sem.id if sem else None)).order_by(Subject.name)).all() if sem else []
    return {
        "tasks": [
            {"id": t.id, "title": t.title, "deadline": t.deadline.isoformat(), "status": t.status,
             "completed": t.status == TaskStatus.completed.value, "priority": t.priority, "difficulty": t.difficulty,
             "remaining_hours": round(index.remaining_hours(t.id), 2), "estimated_hours": t.estimated_hours,
             "prerequisites": index.prereqs.get(t.id, []), "subject": t.subject.name if t.subject else None,
             "subject_id": t.subject_id, "category": t.category}
            for t in sorted(index.tasks.values(), key=lambda t: (t.deadline, t.id))
        ],
        "subjects": [
            {"id": s.id, "name": s.name, "topics": [n.model_dump() for n in academic.topic_tree(db, user, s.id)],
             "task_ids": [t.id for t in index.tasks.values() if t.subject_id == s.id]}
            for s in subjects
        ],
        "semester": sem.name if sem else None,
    }


def predicates(db: Session, user: User, now: datetime, within_days: int) -> Dict:
    """
    Predicates over the domain U = the student's open tasks:
      R(x): every prerequisite of x is completed (x is ready / eligible)
      D(x): x is due within N days
      H(x): x has high or critical priority
    plus quantified statements with witnesses.
    """
    index = load_index(db, user)
    horizon = now + timedelta(days=within_days)
    rows = []
    for t in sorted(index.tasks.values(), key=lambda t: (t.deadline, t.id)):
        if t.status == TaskStatus.completed.value:
            continue
        ready = not index.is_blocked(t.id)
        due = t.deadline <= horizon
        high = t.priority >= 3
        rows.append({"id": t.id, "title": t.title, "R": ready, "D": due, "H": high,
                     "D_and_not_R": due and not ready, "D_implies_R": (not due) or ready,
                     "schedule_now": ready and (due or high)})
    def witness(key: str, value: bool) -> Optional[str]:
        return next((r["title"] for r in rows if r[key] == value), None)
    statements = [
        {"text": "∃x D(x)", "reading": f"Some task is due within {within_days} days.", "value": any(r["D"] for r in rows), "witness": witness("D", True)},
        {"text": "∀x R(x)", "reading": "Every open task is ready to start.", "value": all(r["R"] for r in rows), "counterexample": witness("R", False)},
        {"text": "∀x (D(x) → R(x))", "reading": "Every task due soon can already be started.", "value": all(r["D_implies_R"] for r in rows), "counterexample": witness("D_implies_R", False)},
        {"text": "∃x (D(x) ∧ ¬R(x))", "reading": "Some task due soon is still blocked — the negation of the line above.", "value": any(r["D_and_not_R"] for r in rows), "witness": witness("D_and_not_R", True)},
        {"text": "∀x (H(x) → D(x))", "reading": "Every high-priority task is also due soon.", "value": all((not r["H"]) or r["D"] for r in rows), "counterexample": next((r["title"] for r in rows if r["H"] and not r["D"]), None)},
    ]
    return {"within_days": within_days, "domain_size": len(rows), "rows": rows, "statements": statements}


def assignment_problem(db: Session, user: User, now: datetime, max_tasks: int = 5, max_slots: int = 7) -> Dict:
    """
    Real assignment problem: the most urgent ready tasks × the next free study slots.
    cost(task, slot) = urgency × hours until the slot starts      (urgent work wants early slots)
                     + suitability: hard tasks in short slots cost extra
                     + FORBIDDEN if the slot ends after the task's deadline (capacity / feasibility)
    """
    index = load_index(db, user)
    prefs = preferences(db, user)
    tz = ZoneInfo(prefs.timezone)
    av = load_availability(db, user)
    ready = [t for t in index.tasks.values() if t.status != TaskStatus.completed.value and not index.is_blocked(t.id) and t.deadline > now]
    slots = generate_slots(av, now, now + timedelta(days=21))
    cap = CapacityIndex(slots)
    scored = []
    for t in ready:
        facts = TaskFacts(t.id, t.deadline, index.remaining_hours(t.id), t.priority, t.difficulty, t.category,
                          len(index.dependents.get(t.id, [])), cap.hours_before(t.deadline))
        scored.append((score(facts, now, tz), t))
    scored.sort(key=lambda p: (-p[0].score, p[1].deadline))
    chosen = scored[:max_tasks]
    slots = slots[: max(max_slots, len(chosen))]
    if not chosen or len(slots) < len(chosen):
        return {"tasks": [], "slots": [], "cost": [], "note": "Add a few open tasks and study availability to build this problem."}
    longest = max(s.hours for s in slots)
    cost: List[List[float]] = []
    for urgency, t in chosen:
        row = []
        weight = max(urgency.score, 1) / 10
        for s in slots:
            if s.end > t.deadline:
                row.append(hung.FORBIDDEN)
                continue
            wait = (s.start - now).total_seconds() / 3600
            suit = (t.difficulty - 3) * 4 * (1 - s.hours / longest) if t.difficulty > 3 else 0
            row.append(round(weight * wait / 24 * 10 + suit, 1))
        cost.append(row)
    def label(s):
        local = s.start.astimezone(tz)
        return f"{local.strftime('%a')} {local.strftime('%H:%M')}"
    return {
        "tasks": [{"id": t.id, "title": t.title, "urgency": round(u.score, 1), "difficulty": t.difficulty} for u, t in chosen],
        "slots": [{"label": label(s), "hours": round(s.hours, 2), "start": s.start.isoformat()} for s in slots],
        "cost": cost,
        "note": "Cost = urgency × waiting time, plus a penalty for hard tasks in short slots. ∞ = the slot ends after the deadline.",
    }
