# lockin.

**Less scrolling. More becoming.** An academic productivity platform that turns deadlines, workload and
dependencies into a realistic study plan — built on real discrete mathematics.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## What it does

- **Overview** — today's focus (ranked by deadline, slack and what each task unlocks), today's plan,
  workload, upcoming deadlines and alerts.
- **My Tasks** — every deadline with subject, type, difficulty, priority and prerequisites; search,
  filters, time logging (estimated vs actual).
- **Smart Planner** — generates a study timetable inside your availability, before deadlines, in
  dependency order and within your daily maximum. You see a preview with a reason for every session
  before anything changes; sessions you move or add are locked and kept on regeneration.
- **Workload** — hours needed vs hours available, deadline by deadline, with overload warnings and
  concrete suggestions.
- **Dependencies** — a map of what must happen before what. Links that would create a loop are refused
  and the loop is shown.
- **DMS Lab** — Units I–V of discrete mathematics (logic, relations, counting, graphs, applications) as
  interactive demos that run real algorithms, many on your own tasks.
- **Onboarding** with optional sample data, and **Settings** for profile, semester, availability and
  subjects (with topic trees).

## Requirements

- Python 3.9+ (developed on 3.9.6)
- Node.js 20+ (developed on 26)

## Backend (FastAPI) — http://127.0.0.1:8000

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --reload --port 8000
```

- API root: `/api/v1` · health check: `/api/v1/health` · interactive docs: `/docs`
- Data lives in `backend/lockin.db` (SQLite); migrations run automatically on start-up. Set
  `DATABASE_URL` in `.env` to use PostgreSQL later.
- Tests: `.venv/bin/pytest` (96 tests: scheduler constraints, a randomised busy semester checked by
  the independent validator, every API area, and the DMS algorithms)

## Frontend (React + Vite) — http://localhost:5173

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The dev server proxies `/api` to the backend, so start the backend first.

- Type check: `npm run typecheck` · tests: `npm test` (48 tests) · production build: `npm run build`
- Component gallery (dev server only): http://localhost:5173/dev/ui. It shows every UI component and the
  populated Overview using clearly labelled sample props. It is compiled out of production builds.
- Toggle the sidebar with ⌘\ (macOS) or Ctrl+\.

## Trying it

Start both servers and open http://localhost:5173. Onboarding asks for your name, semester, subjects and
study time — or choose **Explore with sample data** to load a realistic semester you can reset later
from Settings → Danger zone.

## Status

All seven phases are complete: foundation, design system, academic management, smart planner,
analytics, DMS Lab, and testing & polish.

Known limits:

- Single local user; the data model is multi-user, but there is no sign-in yet.
- The planner is a heuristic with guaranteed hard constraints, not a proven optimum.
- No frontend lint script is configured; type checking and tests cover the frontend.
