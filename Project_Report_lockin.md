# RAMAIAH INSTITUTE OF TECHNOLOGY, BANGALORE – 560054
*(Autonomous Institute, Affiliated to VTU)*  
**Department of Computer Science & Engineering**

# 20-Mark Component Report
## On
## Case Study-Driven Problem Solving Using Discrete Mathematical Structures

# lockin.: A Discrete Mathematics Based Academic Study Planner

**25CS35: Discrete Mathematical Structures**

**Student Name 1:** Sameer Prakash  
**USN:** [Enter USN]

**Student Name 2:** [Enter teammate name, if applicable]  
**USN:** [Enter USN, if applicable]

**Under the Guidance of**  
[Enter Faculty Name]

Ramaiah Institute of Technology  
(Autonomous Institute, Affiliated to VTU)  
MSR Nagar, MSRIT Post, Bangalore-560054

August–December 2026

---

# Evaluation Report

**Title of the Case Study:** lockin.: A Discrete Mathematics Based Academic Study Planner

## Team Member Details

| Sl. No. | USN | Name |
|---|---|---|
| 1 | [Enter USN] | Sameer Prakash |
| 2 | [Enter USN, if applicable] | [Enter teammate name, if applicable] |

## Evaluation

| Sl. No. | Component | Maximum Marks | Marks Obtained |
|---:|---|---:|---|
| 1 | Demonstration | 04 |  |
| 2 | Presentation | 03 |  |
| 3 | Report | 03 |  |
|  | **Total Marks** | **10** |  |

**Signature of the Student:** ____________________  
**Signature of the Faculty:** ____________________  
**Signature of Head of the Department:** ____________________

---

# Table of Contents

| Sl. No. | Title | Page No. |
|---:|---|---:|
| 1 | Introduction | ___ |
| 2 | DMS Concept Applied | ___ |
| 3 | Overall View of the Case Study | ___ |
| 4 | Implementation with Results | ___ |
| 5 | Conclusion | ___ |
| 6 | Takeaways of the Case Study | ___ |
| 7 | References | ___ |

*Update page numbers after placing this content in the supplied report template and finalizing pagination.*

---

# 1. Introduction

Students often manage assignments, quizzes, projects, and examinations with different deadlines. These tasks may depend on one another, and students have limited study hours each day. A list of deadlines alone does not answer three useful questions: which task should be done next, what prerequisite work must happen first, and whether the remaining work can fit into the time available.

**lockin.** is an academic productivity application that addresses this planning problem. It stores academic tasks, subjects, deadlines, estimated effort, difficulty, priority, prerequisites, and weekly availability. It provides an overview of current work, a workload analysis, a study timetable, a dependency map, and an interactive DMS Lab.

The project applies discrete mathematics to represent and reason about the student’s workload. In particular, task prerequisites form a directed graph; relation and graph algorithms analyze the dependencies; a least-slack-first heuristic builds a schedule subject to hard constraints; and counting and the pigeonhole principle explain workload capacity. The application is intended to make both the result and the reasoning behind it understandable to the student.

## Objectives

1. Represent academic work and its prerequisites in a structured way.
2. Generate a practical study plan that respects availability, deadlines, task order, and daily limits.
3. Explain overload by comparing required study time with available study capacity.
4. Demonstrate core DMS concepts using interactive examples and the student’s own task data.
5. Preserve student control through schedule previews and manually locked sessions.

# 2. DMS Concept Applied

## 2.1 Directed graphs and DAGs

Let each task be a vertex in a graph. A directed edge records a prerequisite relationship. If task B depends on task A, the edge is represented as A → B, meaning A must be completed before B. A valid prerequisite structure must be acyclic; a directed cycle would make the required order impossible. The application checks for cycles when dependencies are added and refuses a change that would create one.

A topological ordering of an acyclic dependency graph gives an order in which prerequisite tasks can be addressed before dependent tasks. Graph traversal also supports exploring connected tasks and presenting the dependency map. In the DMS Lab, users can inspect graph representations and algorithms such as BFS, DFS, shortest paths, spanning trees, Euler and Hamilton explorations, and graph colouring.

## 2.2 Relations

The prerequisite relation is a relation over the set of tasks. The DMS Lab analyzes properties such as reflexivity, symmetry, antisymmetry, and transitivity, and demonstrates relation closures and Warshall’s algorithm. These ideas help explain how direct and indirect prerequisite relationships differ. Equivalence classes and Hasse diagrams are also included as interactive demonstrations where applicable.

## 2.3 Scheduling as constrained, precedence-aware allocation

The planner divides weekly availability into study slots, accounting for session duration, breaks, existing fixed sessions, and a daily maximum. A task becomes ready when all prerequisites are complete or have been placed. Among ready tasks, the engine prioritizes least slack: available study time before the deadline minus the remaining effort needed. Priority and difficulty are used to break ties.

Every generated session must satisfy the hard constraints: it lies inside an availability window; it does not overlap another session; it ends before the task deadline; it respects prerequisite ordering; it is not in the past; and it stays within the daily limit. These constraints are validated after scheduling. The method is a heuristic and does not claim a globally optimal solution for the general scheduling problem.

## 2.4 Counting and the pigeonhole principle

The workload analysis compares the remaining hours required by upcoming deadlines with the hours the student can study before them. If required work exceeds capacity, it cannot all be completed in that time window regardless of task ordering. This is a direct capacity argument using the pigeonhole principle. The DMS Lab also demonstrates permutations, combinations, binomial expansion, and counting valid task orders using subset dynamic programming for bounded inputs.

## 2.5 Other application concepts

The DMS Lab connects additional algorithms to planning. Critical path analysis calculates earliest and latest starts and slack in dependency structures. Rooted trees represent subject topic hierarchies. Assignment algorithms compare the Hungarian method with greedy and brute-force approaches on small matching problems. Graph colouring is used to demonstrate conflict-free study group formation.

# 3. Overall View of the Case Study

## 3.1 User workflow

1. The student completes onboarding by entering a profile, semester, subjects, and available study windows, or loads optional sample data.
2. The student creates tasks with subject, deadline, estimated hours, difficulty, priority, and status.
3. The student records prerequisite links between tasks. The application prevents self-dependencies and cycles.
4. The student reviews the Overview and Workload pages to understand immediate priorities and capacity pressure.
5. The planner generates a preview with an explanation for each proposed session. The student can apply the preview or revise availability and tasks first.
6. The student can move or create sessions manually; these sessions are locked against replacement during regeneration. Completing sessions can record actual study time.
7. The student uses the Dependencies view and DMS Lab to examine the mathematical structures behind their plan.

## 3.2 Main application areas

- **Overview:** today’s focus, planned sessions, workload, deadlines, and alerts.
- **My Tasks:** task management, filtering, prerequisites, and estimated-versus-actual time logging.
- **Smart Planner:** schedule preview and application, with explanations and preserved fixed sessions.
- **Workload:** required effort compared with available capacity, with overload warnings.
- **Dependencies:** interactive map of task prerequisites and cycle feedback.
- **DMS Lab:** interactive demonstrations for logic, relations, counting, graphs, and applications.
- **Settings and onboarding:** profile, semester, subjects, topic trees, study availability, preferences, and optional sample data.

## 3.3 Architecture

The frontend is built with React and TypeScript using Vite. It communicates with a Python FastAPI backend through JSON endpoints under `/api/v1`. SQLAlchemy models and Alembic migrations manage relational data, with SQLite as the local default and a configurable database URL. The backend separates API routes, schemas, services, algorithms, and database models. The scheduler and DMS algorithms are implemented in backend modules; the frontend presents inputs, outputs, and explanations.

# 4. Implementation with Results

## 4.1 Implementation

The application stores users, semesters, subjects, topics, tasks, task dependencies, availability settings, study sessions, study logs, and schedule runs. A service layer enforces cross-record rules such as valid deadlines, no self-dependencies, and acyclic prerequisites. A typed API error handler provides consistent error responses.

For schedule generation, the engine first forms slots from availability while accounting for fixed sessions and daily capacity. It selects ready tasks based on slack and tie-breaking rules, placing work into the earliest slot that satisfies the hard constraints. Spread limits reduce excessive concentration on one task in a day where capacity allows. Each task receives an outcome such as scheduled, partial, unscheduled, blocked, overdue, or nothing to do. Sessions include a reason for the selected slot.

The schedule workflow separates preview from apply. A preview records a fingerprint of the inputs and does not modify sessions. Applying a stale preview is refused if tasks, availability, or sessions have changed. Applying a current preview replaces only generated, planned, unlocked future sessions. Manual changes and completed or skipped sessions are retained.

The DMS Lab exposes algorithms through API endpoints and interactive frontend units. Inputs are bounded where algorithms can grow rapidly, so demonstrations return promptly. Workload analysis reports capacity by deadline and identifies where required work exceeds available hours. Study logs support comparisons between estimates and actual effort.

## 4.2 Results and expected behavior

The case study produces an explainable study plan that follows prerequisites, deadlines, availability windows, non-overlap, and daily study limits. It identifies tasks that cannot fit and records a reason for each scheduling outcome. The workload view makes overload visible early, while the dependency map helps users understand the order in which work should be completed. Interactive lab examples demonstrate the algorithms on both illustrative inputs and the student’s own tasks where supported.

The project documentation reports a backend suite of 96 tests and a frontend suite of 48 tests, including scheduler constraints, API areas, DMS algorithms, and UI behavior. These figures describe the documented project test suites; they should be re-run against the final submitted version if current test status must be claimed.

## 4.3 Demonstration sequence

For the project video, show the Overview, Tasks, Dependencies, Smart Planner preview, Workload, and selected DMS Lab units. Use sample data if needed. Point out a prerequisite arrow, a scheduling explanation, and the difference between available hours and required hours. The accompanying script is in **Project_Demo_5_Minute_Script.md**.

# 5. Conclusion

lockin. demonstrates how discrete mathematical structures can support a practical academic planning application. Directed graphs and acyclicity checks model task prerequisites and prevent impossible loops. Relation concepts clarify dependency properties. A least-slack-first scheduling heuristic allocates study sessions while enforcing constraints. Counting and the pigeonhole principle explain when workload exceeds capacity. Interactive DMS Lab units connect the theory to task data and algorithm outputs.

The result is an integrated planning tool that combines task management, workload analysis, schedule generation, and mathematical demonstrations. The scheduler is heuristic, so it does not guarantee an optimal timetable; it focuses on producing valid, explainable plans that preserve student control.

# 6. Takeaways of the Case Study

1. Graphs provide a natural representation for prerequisite relationships.
2. Cycle detection is essential when a valid task order must exist.
3. A topological order can inform precedence-aware scheduling.
4. Slack helps prioritize tasks with limited remaining time before deadlines.
5. Hard constraints should be checked independently of scheduling choices.
6. Capacity comparisons give a clear mathematical explanation of overload.
7. Previewing a schedule improves transparency and lets the student decide before changes are applied.
8. A practical heuristic can be useful even when the general optimization problem is difficult, provided its limits are stated.
9. Linking algorithms to real user data makes abstract DMS concepts easier to explore.

# 7. References

1. Rosen, Kenneth H. *Discrete Mathematics and Its Applications*. McGraw-Hill Education. (Use the edition prescribed for 25CS35.)
2. Project source code and documentation: `README.md`, `DESIGN.md`, and `docs/ARCHITECTURE.md` in the lockin. repository.
3. Cormen, Thomas H., et al. *Introduction to Algorithms*. MIT Press. (Reference for graph, scheduling, and algorithmic techniques.)
4. FastAPI documentation, SQLAlchemy documentation, and React documentation, as applicable to the implemented software stack.

---

## Before submission

- Replace bracketed placeholders with the actual USN, teammate details, and faculty name.
- Confirm whether the report requires one or two student entries.
- Transfer this content into `DMS_Report_Format.docx` to retain the supplied cover and evaluation layout, then update the table of contents page numbers.
- Add screenshots or measured outputs if your faculty expects project-specific evidence from a live demonstration.
- Check the final video duration is no longer than five minutes and upload the report and recording through the specified Google Form by the stated deadline.
