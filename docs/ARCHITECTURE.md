# lockin. — Architecture

> Less scrolling. More becoming.

This document is the reference for how lockin. is put together: the folder layout, both halves of the
stack, the scheduling engine, the workload model, the DMS Lab, the database and the API.

---

## 1. Folder structure

```
dms/
├── README.md                     how to run everything
├── docs/
│   └── ARCHITECTURE.md           this file
│
├── backend/                      Python · FastAPI · SQLAlchemy
│   ├── .env.example
│   ├── requirements.txt          runtime deps
│   ├── requirements-dev.txt      pytest, httpx
│   ├── pyproject.toml            pytest + tool config
│   ├── app/
│   │   ├── main.py               app factory, CORS, router mount, startup
│   │   ├── core/
│   │   │   └── config.py         Settings (pydantic-settings, reads .env)
│   │   ├── db/
│   │   │   ├── base.py           DeclarativeBase + naming conventions
│   │   │   └── session.py        engine, SessionLocal, get_db dependency
│   │   ├── models/               SQLAlchemy ORM models (one file per aggregate)      [P3]
│   │   ├── schemas/              Pydantic request/response models                   [P3]
│   │   ├── api/
│   │   │   ├── router.py         mounts every route module under /api/v1
│   │   │   ├── deps.py           shared dependencies (db, current user)             [P3]
│   │   │   └── routes/           health, me, subjects, tasks, dependencies,
│   │   │                         availability, schedule, sessions, analytics, dms
│   │   ├── services/             business logic that touches the DB                 [P3–P5]
│   │   ├── engine/               scheduling engine — pure Python, no DB, no FastAPI  [P4]
│   │   │   ├── types.py          plain dataclasses the engine consumes/produces
│   │   │   ├── slots.py          availability → concrete time slots
│   │   │   ├── urgency.py        urgency / pressure scoring
│   │   │   ├── scheduler.py      constraint-aware allocation heuristic
│   │   │   └── validate.py       independent timetable validator
│   │   └── dms/                  discrete-math algorithms — pure Python             [P3, P6]
│   │       ├── logic.py          propositions, predicates, truth tables
│   │       ├── relations.py      relation properties, closures
│   │       ├── combinatorics.py  nPr, nCr, multisets, linear extensions
│   │       ├── graphs.py         BFS/DFS, cycles, topo sort, coloring, Euler, Hamilton
│   │       ├── trees.py          rooted hierarchies, traversals
│   │       └── assignment.py     Hungarian algorithm
│   └── tests/
│       ├── conftest.py           in-memory SQLite + TestClient fixtures
│       ├── test_health.py
│       ├── engine/               scheduler unit tests                               [P4]
│       └── dms/                  algorithm unit tests                               [P6]
│
└── frontend/                     React · TypeScript · Vite · Tailwind
    ├── .env.example
    ├── index.html
    ├── vite.config.ts            Tailwind plugin, /api proxy → backend
    └── src/
        ├── main.tsx              React root
        ├── App.tsx               router
        ├── index.css             Tailwind + design tokens (CSS variables)
        ├── lib/
        │   ├── api.ts            typed fetch client, error normalisation
        │   └── format.ts         dates, durations                                   [P2]
        ├── types/                API types mirrored from backend schemas             [P3]
        ├── hooks/                data hooks per resource                              [P3]
        ├── hooks/                useDialogBehavior, useMediaQuery, usePersistentState
        ├── components/
        │   ├── ui/               design system: Button, IconButton, Input, Select, Textarea,
        │   │                     Checkbox, Menu, Modal, ConfirmDialog, Toast, SegmentedControl,
        │   │                     MiniCalendar, EmptyState, ErrorState, Skeleton, Badge, Panel,
        │   │                     Stat, Progress                                        [P2]
        │   ├── task/             TaskRow, DeadlineLabel, PriorityMark, SubjectTag      [P2]
        │   └── layout/           AppShell (responsive), Sidebar, Page, PageHeader
        └── features/             one folder per module, each owns its page + parts
            ├── overview/
            ├── tasks/
            ├── planner/
            ├── workload/
            ├── dependencies/
            ├── lab/              DMS Lab (one sub-folder per unit)
            ├── settings/
            ├── onboarding/
            └── dev/              /dev/ui component gallery (dev builds only)
```

**Why this split.** The two places where correctness matters most — the scheduler and the discrete-math
algorithms — live in `engine/` and `dms/` as plain Python with no database or web imports. They take
dataclasses in and return dataclasses out. That makes them trivially unit-testable, reusable by both the
real product (Planner, Dependency Map) and the DMS Lab, and means the Lab demonstrates the *same code*
the product runs rather than a separate toy.

---

## 2. Frontend architecture

| Concern | Choice | Why |
|---|---|---|
| Build | Vite + React + TypeScript (strict) | fast dev loop, type safety end-to-end |
| Styling | Tailwind CSS v4 + CSS variables for tokens | tokens in one place; utilities keep components small |
| Routing | react-router | one route per sidebar section, plus `/onboarding` |
| Server state | TanStack Query | caching + invalidation: completing a task must refresh Overview, Workload and Planner without hand-written refetch logic |
| Icons | lucide-react | requested; tree-shakeable |
| Charts | Recharts | requested; used only with real API data |
| Graphs | @xyflow/react (React Flow) | Dependency Map and graph demos in the Lab |

Principles:

- **Feature folders.** `features/tasks/` owns the Tasks page, its table, its form modal and its hooks.
  Shared building blocks go to `components/ui`. A feature never imports from another feature's internals.
- **No business logic in the browser.** Statistics, urgency, cycle detection and scheduling are computed
  by the backend. The frontend validates input shape for fast feedback; the backend validates again and
  is the authority.
- **One API client.** `lib/api.ts` wraps `fetch`, prefixes `/api/v1`, parses JSON and turns FastAPI
  validation errors into a single `ApiError` the UI can show in toasts and form fields.
- **Design tokens** live in `src/index.css` (`@theme`): surfaces, slate text, one accent, status
  colours, an 8-colour muted subject palette, radius, shadow and motion. Components use token names
  only. Motion is short (140–200 ms) and switched off under `prefers-reduced-motion`.
- **Responsive shell.** ≥1024 px: docked sidebar, collapsible to a 60 px icon rail. 768–1023 px: rail
  by default. <768 px: top bar and a slide-in drawer. The student's collapse choice is remembered.
- **Accessibility.** Modals and the drawer share one hook (focus moves in, Tab is trapped, Escape
  closes only the topmost dialog, focus returns, page scroll is locked until the last dialog closes).
  Menus, the calendar and segmented controls are fully keyboard-operable. Destructive confirms start
  with focus on Cancel.
- **Dev proxy.** Vite proxies `/api` to the backend, so the browser sees one origin in development.
  CORS is still configured on the backend for other setups.

---

## 3. Backend architecture

Layers, top to bottom:

```
routes/      HTTP only: parse, call a service, return a schema. No SQL.
services/    use-cases: "complete task", "add dependency", "apply schedule". Owns transactions.
engine/ dms/ pure algorithms. No I/O.
models/      SQLAlchemy ORM.
db/          engine + session factory.
```

- **Config** via `pydantic-settings` reading `backend/.env`. `DATABASE_URL` defaults to
  `sqlite:///./lockin.db`; switching to PostgreSQL is a URL change plus `psycopg` in requirements.
- **Portability to PostgreSQL.** Only portable column types (no SQLite-only JSON tricks), explicit
  constraint naming conventions (so migrations diff cleanly), timezone-aware datetimes stored in UTC,
  and Alembic migrations (applied automatically on start-up) instead of `create_all`.
- **Users.** The data model is multi-user from day one (every row hangs off `user_id`). The first
  release runs as a single local user resolved by a `current_user` dependency; real authentication can
  replace that one dependency later without touching any query.
- **Validation** happens in Pydantic schemas (types, ranges, string lengths) and in services for
  cross-field and cross-row rules (deadline in a valid semester, no self-dependency, no cycles).
- **Errors** are raised as typed domain exceptions in services and mapped to HTTP status codes in one
  exception handler, so every error the frontend sees has the same `{detail, code}` shape.

### Scheduling engine (`app/engine/`)

Input: open tasks (remaining hours, deadline, difficulty, priority, prerequisites), weekly availability
windows, session length, break length, the daily maximum, and *fixed* sessions — ones the student
locked, created by hand, completed or skipped.

**Hard constraints** (never broken, and re-checked by `validate.py` on every result):

| | Constraint |
|---|---|
| H1 | Every session lies inside an availability window. |
| H2 | No two sessions overlap (fixed sessions included). |
| H3 | Every session ends before its task's deadline. |
| H4 | A task's sessions start only after all of its prerequisites' sessions have ended. |
| H5 | Nothing is placed in the past, and no day exceeds the daily maximum. |

**Algorithm** — least-slack-first list scheduling:

1. Cut each available day into session-length slots with breaks, minus fixed sessions, capped by the
   daily maximum (fixed sessions count towards it).
2. A task is *ready* when all its prerequisites are complete or fully placed. Among ready tasks, pick
   the one with the least **slack** (study hours available before its deadline minus hours it needs);
   ties go to higher priority, then higher difficulty.
3. Give it the earliest slot that satisfies H1–H5 and a soft *spread* limit (at most 60 % of the daily
   maximum per task per day, 45 % for difficulty ≥ 4), relaxed only when the task would not otherwise fit.
   Unused tails of a slot go back to the pool after a break; nothing shorter than 15 minutes is placed.
4. Repeat until every task is placed or nothing more fits.

Each task gets an outcome — `scheduled`, `partial`, `unscheduled`, `blocked`, `overdue` or
`nothing_to_do` — with a sentence explaining it, and every session carries a "why this slot" note.

This is a **heuristic**. Scheduling with deadlines and precedence constraints is NP-hard in general, so
the engine does not claim a globally optimal timetable; it guarantees the hard constraints and does
well on the soft ones. The DMS Lab's assignment demo (Hungarian algorithm) is where a provably optimal
method is shown, on a problem small enough for it.

**Preview → apply.** `POST /schedule/preview` stores a `ScheduleRun` with a fingerprint of its inputs
and changes nothing. `POST /schedule/apply` replaces only generated, still-planned, unlocked future
sessions, and is refused with `stale_preview` if tasks, availability or sessions changed since the
preview. Moving or adding a session locks it, so regeneration keeps it. Marking a session done writes a
`StudyLog`, so planner time shows up in "studied" totals.

### Workload model (`app/services/workload.py`)

For every upcoming deadline, *needed* is the remaining work due by then and *available* is the study
capacity from now until then (availability windows, capped by the daily maximum). Pressure is work due
in the next 28 days divided by the study time available in them. Where needed exceeds available, the warning cites the
pigeonhole principle: *n* hours of work cannot fit into fewer than *n* hours of slots, whatever the
order. The endpoint also returns per-week and per-subject breakdowns, recent logged time, overdue work
and estimate accuracy (estimated vs logged hours on completed tasks).

### DMS Lab (`app/dms/`, `app/services/lab.py`)

Pure, tested implementations, each exposed under `/dms` and used on the student's own data:

| Unit | Algorithms | On your data |
|---|---|---|
| I Logic | parser, truth tables, DNF/CNF, equivalence, implication | predicates over your tasks with ∀/∃, witnesses and counterexamples |
| II Relations | reflexive/symmetric/antisymmetric/transitive with witnesses, closures, Warshall (step by step), equivalence classes, Hasse diagram | your prerequisite relation |
| III Counting | P(n,r), C(n,r), with repetition, binomial theorem, pigeonhole, counting valid orderings (subset DP) | valid study orders of your tasks; capacity vs workload |
| IV Graphs | matrix/list, degrees and handshake lemma, BFS/DFS, components, Euler (Hierholzer), Hamilton (backtracking), colouring (Welsh–Powell and exact), Dijkstra, Kruskal | your dependency graph |
| V Applications | critical path (earliest/latest start, slack), rooted trees, assignment (Hungarian vs greedy vs brute force), study groups by graph colouring | your tasks and subject topic trees |

Inputs are bounded (e.g. Hamilton ≤ 12 vertices, ordering count ≤ 18) so every request answers quickly.

---

## 4. Database structure

```
users ─┬─< semesters ─< subjects ─┬─< topics (self-referencing parent_id → tree)
       │                          └─< tasks
       ├─< tasks ─┬─< task_dependencies (task_id, depends_on_id)   both FK → tasks
       │          ├─< study_sessions
       │          └─< study_logs
       ├── availability_settings (1:1)
       ├─< availability_days (one row per weekday)
       ├── user_preferences (1:1)
       └─< schedule_runs ─< study_sessions
```

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, name, college?, created_at, onboarded_at | |
| `semesters` | id, user_id, name, start_date, end_date, is_current | one current per user |
| `subjects` | id, user_id, semester_id, name, code?, color | unique (semester_id, name) |
| `topics` | id, subject_id, parent_id?, name, position | rooted tree per subject (Unit V) |
| `tasks` | id, user_id, subject_id?, topic_id?, title, description, category, deadline, estimated_hours, difficulty 1–5, priority 1–4, status, completed_at, timestamps | category ∈ exam, assignment, quiz, lab_record, project, personal_study |
| `task_dependencies` | id, task_id, depends_on_id | "task_id requires depends_on_id"; unique pair; check task_id ≠ depends_on_id; acyclicity enforced in the service with a graph check before insert |
| `availability_settings` | user_id (PK), session_minutes, break_minutes, max_daily_hours | |
| `availability_days` | user_id, weekday 0–6, is_available, start_time, end_time | per-day windows; the UI sets them together by default |
| `study_sessions` | id, user_id, task_id, schedule_run_id?, starts_at, ends_at, status, source, is_locked, explanation | status ∈ planned, completed, skipped; source ∈ generated, manual |
| `study_logs` | id, task_id, session_id?, started_at, minutes, note | actual time spent → estimated vs actual |
| `schedule_runs` | id, user_id, created_at, params, unscheduled, conflicts | stores what the engine reported, for explanations |
| `user_preferences` | user_id (PK), timezone, week_starts_on, … | |

All datetimes are stored in UTC; the engine converts to the user's timezone (from preferences) when it
reasons about "Tuesday 18:00".

---

## 5. API structure

All routes live under `/api/v1`. JSON in, JSON out. List endpoints accept filter/sort query params.

| Area | Endpoints |
|---|---|
| Health | `GET /health` — app + DB status |
| Profile | `GET /me`, `PATCH /me`, `POST /onboarding` |
| Semesters | `GET/POST /semesters`, `PATCH/DELETE /semesters/{id}` |
| Subjects | `GET/POST /subjects`, `PATCH/DELETE /subjects/{id}`, `GET/POST /subjects/{id}/topics` |
| Tasks | `GET /tasks?status&category&subject_id&q&sort&overdue`, `POST /tasks`, `GET/PATCH/DELETE /tasks/{id}`, `POST /tasks/{id}/complete`, `POST /tasks/{id}/logs` |
| Dependencies | `POST /tasks/{id}/dependencies`, `DELETE /tasks/{id}/dependencies/{dep_id}`, `GET /graph` (nodes, edges, topological order, cycles) |
| Availability | `GET /availability`, `PUT /availability` |
| Schedule | `POST /schedule/preview`, `POST /schedule/apply`, `GET /sessions?from&to`, `POST /sessions`, `PATCH /sessions/{id}` (move → locks it), `DELETE /sessions/{id}` |
| Analytics | `GET /analytics/overview`, `GET /analytics/workload` |
| DMS Lab | `POST /dms/logic/truth-table`, `/dms/logic/equivalence`, `/dms/relations`, `/dms/counting`, `/dms/binomial`, `/dms/pigeonhole`, `/dms/orderings`, `/dms/graph`, `/dms/critical-path`, `/dms/tree`, `/dms/assignment`, `/dms/study-groups`; `GET /dms/my/workspace`, `/dms/my/predicates`, `/dms/my/assignment` |
| Demo data | `POST /demo/seed`, `POST /demo/reset` (confirmation required in UI) |

Interactive docs are served at `/docs` (Swagger UI) by FastAPI.

---

## 6. Development sequence

All seven phases are complete.

| Phase | Delivers | Exit criteria |
|---|---|---|
| 1 Foundation | this document, backend + frontend skeletons, config, health check, test harness | both servers run; frontend shows live backend status; tests pass |
| 2 Design & UI | design tokens, component library, collapsible sidebar, responsive shell, Overview layout | every component has loading / empty / error states; works at mobile, tablet, desktop |
| 3 Academic management | models + Alembic, onboarding, semesters, subjects, tasks CRUD, dependencies with cycle prevention | CRUD tested end-to-end; data survives restart |
| 4 Smart planner | availability settings, scheduling engine, calendar (day/week), preview → apply, manual reschedule | engine unit tests for every listed constraint |
| 5 Analytics | overview + workload calculations, charts, overload warnings | every number traceable to a query |
| 6 DMS Lab | five units of interactive demos on top of `dms/` | each demo: inputs, run, explanation, real output |
| 7 Testing & polish | full test pass, responsive fixes, persistence check, demo seed | |
