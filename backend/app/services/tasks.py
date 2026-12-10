"""Tasks, prerequisites, time logs and the dependency graph."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Dict, Iterable, List, Optional, Set

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, InvalidInput, NotFound
from app.dms import graphs
from app.models import StudyLog, Subject, Task, TaskDependency, Topic, User
from app.models.enums import TaskStatus
from app.schemas.academic import SubjectRef
from app.schemas.insights import DeadlineConflict, GraphEdge, GraphNode, GraphOut
from app.schemas.task import StatusFilter, StudyLogIn, TaskIn, TaskOut, TaskPatch, TaskSort

MAX_FUTURE = timedelta(days=3 * 365)
MAX_PAST = timedelta(days=365)


@dataclass
class TaskIndex:
    """Everything needed to describe a user's tasks, loaded in three queries."""

    tasks: Dict[int, Task]
    prereqs: Dict[int, List[int]] = field(default_factory=dict)  # task → tasks it needs
    dependents: Dict[int, List[int]] = field(default_factory=dict)  # task → tasks that need it
    actual_hours: Dict[int, float] = field(default_factory=dict)

    def is_completed(self, task_id: int) -> bool:
        return self.tasks[task_id].status == TaskStatus.completed.value

    def is_blocked(self, task_id: int) -> bool:
        return any(not self.is_completed(p) for p in self.prereqs.get(task_id, []))

    def remaining_hours(self, task_id: int) -> float:
        task = self.tasks[task_id]
        if task.status == TaskStatus.completed.value:
            return 0.0
        return max(task.estimated_hours - self.actual_hours.get(task_id, 0.0), 0.0)

    def adjacency(self) -> graphs.Adjacency:
        """Edges point prerequisite → dependent."""
        return graphs.build_adjacency(self.tasks, [(p, t) for t, ps in self.prereqs.items() for p in ps])


def load_index(db: Session, user: User) -> TaskIndex:
    tasks = {t.id: t for t in db.scalars(select(Task).where(Task.user_id == user.id))}
    index = TaskIndex(tasks)
    edges = db.execute(
        select(TaskDependency.depends_on_id, TaskDependency.task_id)
        .join(Task, Task.id == TaskDependency.task_id)
        .where(Task.user_id == user.id)
    ).all()
    for prereq, task in edges:
        index.prereqs.setdefault(task, []).append(prereq)
        index.dependents.setdefault(prereq, []).append(task)
    for ids in (*index.prereqs.values(), *index.dependents.values()):
        ids.sort()
    logged = db.execute(
        select(StudyLog.task_id, func.sum(StudyLog.minutes))
        .join(Task, Task.id == StudyLog.task_id)
        .where(Task.user_id == user.id)
        .group_by(StudyLog.task_id)
    ).all()
    index.actual_hours = {task_id: round(minutes / 60, 2) for task_id, minutes in logged}
    return index


def to_out(task: Task, index: TaskIndex, now: datetime) -> TaskOut:
    completed = task.status == TaskStatus.completed.value
    return TaskOut(
        id=task.id,
        title=task.title,
        description=task.description,
        category=task.category,
        deadline=task.deadline,
        estimated_hours=task.estimated_hours,
        actual_hours=index.actual_hours.get(task.id, 0.0),
        difficulty=task.difficulty,
        priority=task.priority,
        status=task.status,
        completed_at=task.completed_at,
        created_at=task.created_at,
        updated_at=task.updated_at,
        subject=SubjectRef.model_validate(task.subject) if task.subject else None,
        topic_id=task.topic_id,
        prerequisite_ids=index.prereqs.get(task.id, []),
        dependent_ids=index.dependents.get(task.id, []),
        is_overdue=not completed and task.deadline < now,
        is_blocked=index.is_blocked(task.id),
    )


# ---------- queries ----------

def list_tasks(
    db: Session,
    user: User,
    now: datetime,
    *,
    status: StatusFilter = StatusFilter.all,
    overdue: bool = False,
    category: Optional[str] = None,
    subject_id: Optional[int] = None,
    q: Optional[str] = None,
    sort: TaskSort = TaskSort.deadline,
) -> List[TaskOut]:
    """Filtering happens in Python on the user's tasks: a semester holds at most a few hundred,
    and it keeps derived fields (overdue, blocked, actual hours) on a single code path."""
    index = load_index(db, user)
    items = [to_out(t, index, now) for t in index.tasks.values()]
    if status == StatusFilter.active:
        items = [t for t in items if t.status != TaskStatus.completed]
    elif status == StatusFilter.completed:
        items = [t for t in items if t.status == TaskStatus.completed]
    if overdue:
        items = [t for t in items if t.is_overdue]
    if category:
        items = [t for t in items if t.category.value == category]
    if subject_id is not None:
        items = [t for t in items if t.subject and t.subject.id == subject_id]
    if q and q.strip():
        needle = q.strip().casefold()
        items = [t for t in items if needle in t.title.casefold() or needle in t.description.casefold()]
    keys = {
        TaskSort.deadline: lambda t: (t.deadline, t.id),
        TaskSort.priority: lambda t: (-t.priority, t.deadline, t.id),
        TaskSort.created: lambda t: (-t.created_at.timestamp(), -t.id),
        TaskSort.title: lambda t: (t.title.casefold(), t.id),
    }
    return sorted(items, key=keys[sort])


def get_task(db: Session, user: User, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None or task.user_id != user.id:
        raise NotFound("Task not found.")
    return task


def task_out(db: Session, user: User, task_id: int, now: datetime) -> TaskOut:
    index = load_index(db, user)
    if task_id not in index.tasks:
        raise NotFound("Task not found.")
    return to_out(index.tasks[task_id], index, now)


# ---------- validation helpers ----------

def _check_deadline(deadline: datetime, now: datetime) -> None:
    if deadline > now + MAX_FUTURE:
        raise InvalidInput("That deadline is more than three years away.", code="deadline_out_of_range")
    if deadline < now - MAX_PAST:
        raise InvalidInput("That deadline is more than a year in the past.", code="deadline_out_of_range")


def _check_subject_topic(db: Session, user: User, subject_id: Optional[int], topic_id: Optional[int]) -> None:
    if subject_id is not None:
        subject = db.get(Subject, subject_id)
        if subject is None or subject.user_id != user.id:
            raise InvalidInput("Pick a subject from your list.", code="invalid_subject")
    if topic_id is not None:
        topic = db.get(Topic, topic_id)
        if topic is None or subject_id is None or topic.subject_id != subject_id:
            raise InvalidInput("The topic must belong to the task's subject.", code="invalid_topic")


def _set_prerequisites(db: Session, index: TaskIndex, task_id: int, prerequisite_ids: Iterable[int]) -> None:
    """
    Replace a task's prerequisites, refusing any set that would make the graph cyclic.
    The check runs on the graph *without* the task's current incoming edges plus the new ones,
    so swapping prerequisites is judged on the result, not on the intermediate state.
    """
    wanted: Set[int] = set(prerequisite_ids)
    if task_id in wanted:
        raise InvalidInput("A task can't be its own prerequisite.", code="self_dependency")
    unknown = wanted - set(index.tasks)
    if unknown:
        raise InvalidInput("Some prerequisites don't exist.", code="unknown_prerequisite", extra={"ids": sorted(unknown)})

    edges = [(p, t) for t, ps in index.prereqs.items() if t != task_id for p in ps]
    adj = graphs.build_adjacency(index.tasks, edges)
    for prereq in sorted(wanted):
        cycle = graphs.would_create_cycle(adj, prereq, task_id)
        if cycle:
            titles = [index.tasks[v].title for v in cycle]
            raise Conflict(
                "That would create a circular dependency: " + " → ".join(f"“{t}”" for t in titles) + ".",
                code="dependency_cycle",
                extra={"cycle": cycle},
            )
        adj[prereq] = sorted({*adj[prereq], task_id})

    db.execute(delete(TaskDependency).where(TaskDependency.task_id == task_id))
    for prereq in sorted(wanted):
        db.add(TaskDependency(task_id=task_id, depends_on_id=prereq))
    index.prereqs[task_id] = sorted(wanted)


# ---------- commands ----------

def create_task(db: Session, user: User, data: TaskIn, now: datetime) -> Task:
    _check_deadline(data.deadline, now)
    _check_subject_topic(db, user, data.subject_id, data.topic_id)
    task = Task(
        user_id=user.id,
        **data.model_dump(exclude={"prerequisite_ids"}),
        status=TaskStatus.pending.value,
        created_at=now,
        updated_at=now,
    )
    task.category = data.category.value
    db.add(task)
    db.flush()
    index = load_index(db, user)
    _set_prerequisites(db, index, task.id, data.prerequisite_ids)
    db.commit()
    return task


def update_task(db: Session, user: User, task_id: int, patch: TaskPatch, now: datetime) -> Task:
    task = get_task(db, user, task_id)
    changes = patch.changes()
    if "deadline" in changes:
        _check_deadline(changes["deadline"], now)
    subject_id = changes.get("subject_id", task.subject_id)
    topic_id = changes.get("topic_id", task.topic_id if "subject_id" not in changes else None)
    _check_subject_topic(db, user, subject_id, topic_id)
    prerequisite_ids = changes.pop("prerequisite_ids", None)
    status = changes.pop("status", None)
    for key, value in changes.items():
        setattr(task, key, value.value if hasattr(value, "value") else value)
    task.topic_id = topic_id
    if status is not None:
        _apply_status(task, status, now)
    if prerequisite_ids is not None:
        _set_prerequisites(db, load_index(db, user), task.id, prerequisite_ids)
    task.updated_at = now
    db.commit()
    return task


def _apply_status(task: Task, status: TaskStatus, now: datetime) -> None:
    task.status = status.value
    task.completed_at = now if status == TaskStatus.completed else None


def set_completed(db: Session, user: User, task_id: int, completed: bool, now: datetime) -> Task:
    task = get_task(db, user, task_id)
    if completed and task.status != TaskStatus.completed.value:
        _apply_status(task, TaskStatus.completed, now)
    elif not completed and task.status == TaskStatus.completed.value:
        _apply_status(task, TaskStatus.pending, now)
    task.updated_at = now
    db.commit()
    return task


def delete_task(db: Session, user: User, task_id: int) -> None:
    get_task(db, user, task_id)
    db.execute(delete(Task).where(Task.id == task_id))  # dependencies, sessions and logs cascade
    db.commit()


def add_prerequisite(db: Session, user: User, task_id: int, depends_on_id: int) -> None:
    get_task(db, user, task_id)
    index = load_index(db, user)
    current = index.prereqs.get(task_id, [])
    if depends_on_id in current:
        raise Conflict("That dependency already exists.", code="duplicate_dependency")
    _set_prerequisites(db, index, task_id, [*current, depends_on_id])
    db.commit()


def remove_prerequisite(db: Session, user: User, task_id: int, depends_on_id: int) -> None:
    get_task(db, user, task_id)
    result = db.execute(
        delete(TaskDependency).where(TaskDependency.task_id == task_id, TaskDependency.depends_on_id == depends_on_id)
    )
    if result.rowcount == 0:
        raise NotFound("That dependency doesn't exist.")
    db.commit()


# ---------- time logs ----------

def list_logs(db: Session, user: User, task_id: int) -> List[StudyLog]:
    get_task(db, user, task_id)
    return list(db.scalars(select(StudyLog).where(StudyLog.task_id == task_id).order_by(StudyLog.started_at.desc())))


def add_log(db: Session, user: User, task_id: int, data: StudyLogIn, now: datetime) -> StudyLog:
    task = get_task(db, user, task_id)
    if data.started_at > now + timedelta(minutes=5):
        raise InvalidInput("You can't log time in the future.", code="log_in_future")
    log = StudyLog(task_id=task_id, started_at=data.started_at, minutes=data.minutes, note=data.note, created_at=now)
    db.add(log)
    if task.status == TaskStatus.pending.value:
        task.status = TaskStatus.in_progress.value
        task.updated_at = now
    db.commit()
    return log


def delete_log(db: Session, user: User, task_id: int, log_id: int) -> None:
    get_task(db, user, task_id)
    result = db.execute(delete(StudyLog).where(StudyLog.id == log_id, StudyLog.task_id == task_id))
    if result.rowcount == 0:
        raise NotFound("Time entry not found.")
    db.commit()


# ---------- dependency graph ----------

def dependency_graph(db: Session, user: User, now: datetime) -> GraphOut:
    index = load_index(db, user)
    adj = index.adjacency()
    cycle = graphs.find_cycle(adj)
    if cycle:
        order: List[int] = []
        levels = {v: 0 for v in adj}
    else:
        order = graphs.topological_sort(adj)
        levels = graphs.longest_path_levels(adj)

    conflicts = []
    for prereq_id, dependents in index.dependents.items():
        prereq = index.tasks[prereq_id]
        if index.is_completed(prereq_id):
            continue
        for dep_id in dependents:
            dependent = index.tasks[dep_id]
            if not index.is_completed(dep_id) and prereq.deadline > dependent.deadline:
                conflicts.append(
                    DeadlineConflict(
                        prerequisite_id=prereq_id,
                        dependent_id=dep_id,
                        message=f"“{prereq.title}” is due after “{dependent.title}”, which needs it first.",
                    )
                )

    return GraphOut(
        nodes=[GraphNode(task=to_out(index.tasks[v], index, now), level=levels[v]) for v in adj],
        edges=[GraphEdge(source=u, target=v) for u, v in graphs.edges_of(adj)],
        topological_order=order,
        cycle=cycle,
        redundant_edges=[] if cycle else [GraphEdge(source=u, target=v) for u, v in graphs.transitive_reduction_edges(adj)],
        deadline_conflicts=conflicts,
    )
