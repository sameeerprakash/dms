# lockin. — 5-minute project demo script

**Target length:** about 4 minutes 40 seconds at a clear speaking pace. Keep the recording within the 5-minute limit. Replace bracketed stage directions with screen actions; personal details are optional.

## 0:00–0:25 | Opening

**[Show the app landing page or Overview.]**

Hello, I’m Sameer Prakash, and this is **lockin.**, an academic productivity application built for students. The goal is simple: help students turn deadlines, available study time, and task dependencies into a realistic study plan. The project also demonstrates how discrete mathematical structures can solve practical planning problems.

## 0:25–1:05 | The problem and app overview

**[Navigate through Overview, Tasks, Workload, and Planner.]**

A student may have many assignments, quizzes, and exams, but not every task can be done in any order, and there are only so many study hours available. Lockin brings these details together. The Overview highlights today’s focus, upcoming deadlines, workload, and planned sessions. In My Tasks, a student can record a task’s subject, deadline, estimated hours, difficulty, priority, and prerequisites. The Workload view compares the time needed with the time available and warns when the workload cannot fit.

## 1:05–1:50 | Dependency graph and discrete structures

**[Show Dependencies, then the DMS Lab graph or relation demo.]**

The first important DMS idea is a **directed graph**. Each task is a vertex, and an arrow from one task to another means the first task depends on the second. For example, completing research may be required before writing a report. The application checks dependencies for cycles. A cycle would mean tasks depend on one another in an impossible loop, so the app rejects it and shows the cycle.

Topological ordering identifies tasks that can come first. The DMS Lab demonstrates these ideas on dependency data.

## 1:50–2:45 | Smart scheduling and algorithm

**[Open the Smart Planner and show its preview.]**

The Smart Planner uses a least-slack-first scheduling heuristic. Slack means the study time that can still fit before a deadline, minus the hours the task needs. The planner gives priority to ready tasks with the least slack, while also considering priority and difficulty. A task is ready only when its prerequisites are complete or have been scheduled first.

The schedule must obey hard constraints: sessions stay inside the student’s available hours, do not overlap, end before deadlines, respect prerequisite order, avoid the past, and stay within the daily study limit. The planner first makes a preview and explains each proposed session. The student can review it before applying it. Sessions the student moves or creates manually are locked so regeneration keeps them.

The algorithm is a practical heuristic, not a claim of globally optimal scheduling. Its value is that it follows the important constraints and explains its choices.

## 2:45–3:35 | Workload and pigeonhole principle

**[Show the Workload page and an overload warning if sample data is available.]**

The Workload page applies counting and capacity reasoning. It compares the remaining work due by each deadline with the available study capacity before that date. If ten hours of work are due but only six study hours are available, no rearrangement can make all ten hours fit. This is an application of the pigeonhole principle: the required work cannot fit into fewer hours than it requires. The page shows the pressure and gives the student an early warning to adjust their plan.

## 3:35–4:20 | DMS Lab and implementation

**[Briefly show several DMS Lab units, then the task logging or results screen.]**

The DMS Lab covers logic, relations, counting, graphs, and applications. It demonstrates truth tables, relation properties, permutations and combinations, graph traversal, shortest paths, and algorithms such as critical path and assignment. These examples connect mathematical ideas to tasks and topic trees.

The system uses a React frontend, a Python FastAPI backend, and a relational database for tasks, sessions, availability, and study logs. Comparing estimated and actual time can help improve future planning.

## 4:20–4:45 | Closing

**[Return to Overview.]**

To conclude, lockin. uses graphs, relations, counting, and scheduling algorithms to make academic planning clearer and more realistic. It helps students see what to do next, why a task matters, and whether their workload fits their available time. Thank you.

## Recording checklist

- Keep the app running before recording; use sample data if personal data is unavailable.
- Capture the screen while narrating, and move through the screens at the stage directions.
- Avoid showing passwords, tokens, or private student information.
- Speak clearly and leave brief pauses during screen changes; stay below five minutes.
