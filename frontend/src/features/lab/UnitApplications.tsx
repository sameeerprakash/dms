import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatHours } from "@/lib/format";
import { Badge, Button } from "@/components/ui";
import { Demo, Explain, Facts, GraphView, Loading, Mono, Output, PALETTE, Presets, RunError, RunForm, TextField, edgeKey, useLabData, useRun } from "./common";
import { taskLabels, type LabTopic, type Workspace } from "./types";

// ---------- dependency network & critical path ----------

interface CpmOut {
  order: string[];
  rows: { name: string; duration: number; earliest_start: number; earliest_finish: number; latest_start: number; latest_finish: number; slack: number }[];
  project_length: number;
  critical: string[];
  critical_path: string[];
}

export function CriticalPathDemo() {
  const ws = useLabData<Workspace>("/my/workspace");
  const run = useRun<{ activities: { name: string; duration: number; prerequisites: string[] }[] }, CpmOut>("/critical-path");
  const open = (ws.data?.tasks ?? []).filter((t) => !t.completed && t.remaining_hours > 0).slice(0, 30);
  const labels = taskLabels(open);
  const ids = new Set(open.map((t) => t.id));
  const titles = new Map(open.map((t) => [labels.get(t.id)!, t.title]));
  const edges = open.flatMap((t) => t.prerequisites.filter((p) => ids.has(p)).map((p) => [labels.get(p)!, labels.get(t.id)!] as [string, string]));

  // Network measures computed from the same edges.
  const network = useMemo(() => {
    const out = new Map<string, string[]>();
    const indeg = new Map<string, number>();
    for (const t of open) {
      out.set(labels.get(t.id)!, []);
      indeg.set(labels.get(t.id)!, 0);
    }
    for (const [u, v] of edges) {
      out.get(u)!.push(v);
      indeg.set(v, (indeg.get(v) ?? 0) + 1);
    }
    const reach = (v: string) => {
      const seen = new Set<string>();
      const stack = [...(out.get(v) ?? [])];
      while (stack.length) {
        const x = stack.pop()!;
        if (!seen.has(x)) {
          seen.add(x);
          stack.push(...(out.get(x) ?? []));
        }
      }
      return seen.size;
    };
    const rows = [...out.keys()].map((v) => ({ v, in: indeg.get(v) ?? 0, out: out.get(v)!.length, unlocks: reach(v) }));
    return { rows: rows.sort((a, b) => b.unlocks - a.unlocks), sources: rows.filter((r) => r.in === 0).length, sinks: rows.filter((r) => r.out === 0).length };
  }, [ws.data]);

  const d = run.data;
  const critical = new Set(d?.critical_path ?? []);
  const levels = useMemo(() => {
    if (!d) return {};
    // One column per distinct earliest start, so close start times never overlap.
    const byStart = new Map<number, string[]>();
    for (const r of d.rows) byStart.set(r.earliest_start, [...(byStart.get(r.earliest_start) ?? []), r.name]);
    const columns = [...byStart.keys()].sort((a, b) => a - b);
    const lastCol = Math.max(1, columns.length - 1);
    const pos: Record<string, { x: number; y: number }> = {};
    columns.forEach((start, col) => {
      const names = byStart.get(start)!;
      names.forEach((n, i) => (pos[n] = { x: columns.length === 1 ? 0.5 : col / lastCol, y: names.length === 1 ? 0.5 : i / (names.length - 1) }));
    });
    return pos;
  }, [d]);

  return (
    <Demo
      id="critical-path"
      concept="Unit V · Dependency graphs and network analysis"
      title="Your critical path"
      intro={
        <>
          Your tasks form a directed acyclic graph. Give each task its remaining hours as a duration and ask: if you could work on independent tasks in parallel, what is the
          shortest possible finish, and which chain decides it? That chain is the <em>critical path</em> — any delay on it delays everything. Tasks off it have{" "}
          <em>slack</em>.
        </>
      }
    >
      {ws.isPending ? (
        <Loading />
      ) : open.length === 0 ? (
        <Explain>No open tasks with remaining work. Add some tasks (and link prerequisites) to analyse your network.</Explain>
      ) : (
        <RunForm
          onRun={() => run.mutate({ activities: open.map((t) => ({ name: labels.get(t.id)!, duration: Math.max(t.remaining_hours, 0.01), prerequisites: t.prerequisites.filter((p) => ids.has(p)).map((p) => labels.get(p)!) })) })}
          busy={run.isPending}
          label="Find the critical path"
        >
          <Facts
            items={[
              { label: "Tasks (vertices)", value: open.length },
              { label: "Prerequisites (edges)", value: edges.length },
              { label: "Can start now (sources)", value: network.sources },
              { label: "End points (sinks)", value: network.sinks },
            ]}
          />
          {network.rows[0] && network.rows[0].unlocks > 0 && (
            <p className="text-sm text-ink-muted">
              Most connected: <span className="text-ink">“{titles.get(network.rows[0].v)}”</span> — {network.rows[0].unlocks} task{network.rows[0].unlocks === 1 ? "" : "s"} depend on it directly or
              indirectly (its descendants in the graph).
            </p>
          )}
        </RunForm>
      )}
      <RunError error={run.error} />
      {d && (
        <Output>
          <GraphView
            ariaLabel="Dependency network, laid out by earliest start"
            vertices={d.rows.map((r) => r.name)}
            edges={edges}
            directed
            positions={levels}
            highlightVertices={critical}
            highlightEdges={new Set(d.critical_path.slice(1).map((v, i) => edgeKey(d.critical_path[i]!, v, true)))}
            height={Math.max(220, 56 * Math.max(...[...d.rows.reduce((m, r) => m.set(r.earliest_start, (m.get(r.earliest_start) ?? 0) + 1), new Map<number, number>()).values()]))}
          />
          <p className="text-sm">
            Shortest possible finish: <span className="font-semibold">{formatHours(d.project_length)}</span> of work along{" "}
            <span className="font-mono text-[12.5px]">{d.critical_path.join(" → ")}</span>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-ink-faint">
                <tr>
                  <th className="py-1.5 pr-2 font-medium">Task</th>
                  <th className="px-2 text-right font-medium">Hours</th>
                  <th className="px-2 text-right font-medium">Earliest start</th>
                  <th className="px-2 text-right font-medium">Latest start</th>
                  <th className="px-2 text-right font-medium">Slack</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {d.rows.map((r) => (
                  <tr key={r.name} className={critical.has(r.name) ? "text-ink" : "text-ink-muted"}>
                    <td className="max-w-[260px] truncate py-1.5 pr-2">
                      <span className="font-mono text-xs">{r.name}</span> {titles.get(r.name)}
                    </td>
                    <td className="px-2 text-right tabular-nums">{r.duration.toFixed(1)}</td>
                    <td className="px-2 text-right tabular-nums">{r.earliest_start.toFixed(1)}</td>
                    <td className="px-2 text-right tabular-nums">{r.latest_start.toFixed(1)}</td>
                    <td className="px-2 text-right tabular-nums">{r.slack < 1e-6 ? <Badge tone="accent">critical</Badge> : r.slack.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Explain>
            Earliest start = the longest path of prerequisite work before a task (a forward pass in topological order). Latest start = how late it can begin without pushing the
            finish (a backward pass). Slack = latest − earliest. These are hours of work, not calendar time: the Planner turns them into real sessions inside your
            availability.
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

// ---------- rooted tree ----------

interface TreeOut {
  root: string;
  nodes: number;
  edges: number;
  height: number;
  depth: Record<string, number>;
  children: Record<string, string[]>;
  leaves: string[];
  preorder: string[];
  postorder: string[];
  level_order: string[];
  levels: string[][];
  max_children: number;
  facts: string[];
}

const SAMPLE_TREE = `Semester
Semester > DMS
Semester > OS
DMS > Logic
DMS > Relations
DMS > Graphs
Graphs > Euler paths
Graphs > Colouring
OS > Processes
OS > Memory`;

function parseTree(text: string): Record<string, string | null> {
  const parent: Record<string, string | null> = {};
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(">").map((s) => s.trim());
    if (parts.length === 1) parent[parts[0]!] ??= null;
    else if (parts.length === 2 && parts[0] && parts[1]) {
      parent[parts[0]] ??= null;
      parent[parts[1]] = parts[0];
    } else throw new Error(`Couldn’t read “${line}”. Use “parent > child”.`);
  }
  return parent;
}

export function TreeDemo() {
  const ws = useLabData<Workspace>("/my/workspace");
  const [text, setText] = useState(SAMPLE_TREE);
  const [parseError, setParseError] = useState<string | null>(null);
  const run = useRun<{ parent: Record<string, string | null> }, TreeOut>("/tree");
  const go = (t = text) => {
    try {
      setParseError(null);
      run.mutate({ parent: parseTree(t) });
    } catch (e) {
      setParseError((e as Error).message);
    }
  };
  const mine = () => {
    if (!ws.data) return;
    const root = (ws.data.semester ?? "Semester").slice(0, 40);
    const lines = [root];
    const used = new Set([root]);
    const unique = (name: string) => {
      let n = name.slice(0, 36);
      let i = 2;
      while (used.has(n)) n = `${name.slice(0, 33)} (${i++})`;
      used.add(n);
      return n;
    };
    for (const s of ws.data.subjects) {
      const sn = unique(s.name);
      lines.push(`${root} > ${sn}`);
      const walk = (nodes: LabTopic[], parent: string) =>
        nodes.forEach((n) => {
          const nn = unique(n.name);
          lines.push(`${parent} > ${nn}`);
          walk(n.children, nn);
        });
      walk(s.topics, sn);
    }
    const t = lines.slice(0, 80).join("\n");
    setText(t);
    go(t);
  };
  const d = run.data;

  return (
    <Demo
      id="tree"
      concept="Unit V · Rooted trees"
      title="Subject and topic hierarchy"
      intro="Your semester is a rooted tree: subjects are children of the root, units and topics below them. lockin. checks the structure really is a tree (one root, no cycles, so n − 1 edges), then reports its height, leaves and the three standard traversals."
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Analyse tree">
        <TextField label="One “parent > child” per line" value={text} onChange={setText} rows={6} mono />
        <Presets items={[{ label: "My subjects and topics", onClick: mine }, { label: "Sample syllabus", onClick: () => { setText(SAMPLE_TREE); go(SAMPLE_TREE); } }]} />
      </RunForm>
      <RunError error={parseError ?? run.error} />
      {d && (
        <Output>
          <Facts items={[{ label: "Vertices", value: d.nodes }, { label: "Edges", value: d.edges }, { label: "Height", value: d.height }, { label: "Leaves", value: d.leaves.length }]} />
          <div className="overflow-x-auto rounded-[14px] bg-canvas/70 p-4">
            <TreeDiagram root={d.root} children={d.children} />
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <p><span className="text-xs text-ink-faint">Preorder</span><span className="mt-0.5 block font-mono text-[12px] break-words">{d.preorder.join(", ")}</span></p>
            <p><span className="text-xs text-ink-faint">Postorder</span><span className="mt-0.5 block font-mono text-[12px] break-words">{d.postorder.join(", ")}</span></p>
            <p><span className="text-xs text-ink-faint">Level order</span><span className="mt-0.5 block font-mono text-[12px] break-words">{d.level_order.join(", ")}</span></p>
          </div>
          <Explain>
            <ul className="list-disc space-y-0.5 pl-4">
              {d.facts.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <span className="mt-2 block">Preorder lists a topic before its subtopics (a syllabus); postorder lists subtopics first (a revision order that builds up to the whole).</span>
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

function TreeDiagram({ root, children }: { root: string; children: Record<string, string[]> }) {
  const render = (node: string, depth: number): ReactNode => (
    <li key={node} className="relative">
      <span className={cn("inline-block rounded-md border px-2 py-0.5 text-xs", depth === 0 ? "border-accent/50 text-accent-ink" : (children[node]?.length ?? 0) === 0 ? "border-line text-ink-muted" : "border-line-strong text-ink")}>{node}</span>
      {(children[node]?.length ?? 0) > 0 && <ul className="mt-1 ml-3 space-y-1 border-l border-line pl-4">{children[node]!.map((c) => render(c, depth + 1))}</ul>}
    </li>
  );
  return <ul className="space-y-1">{render(root, 0)}</ul>;
}

// ---------- assignment ----------

interface AssignOut {
  optimal: { assignment: number[]; total: number };
  greedy: { assignment: number[]; total: number };
  brute_force: { assignment: number[]; total: number; checked: number } | null;
  infeasible: boolean;
  forbidden: number;
}
interface MyProblem {
  tasks: { id: number; title: string; urgency: number; difficulty: number }[];
  slots: { label: string; hours: number }[];
  cost: number[][];
  note: string;
}

const SAMPLE_COST = `9 2 7 8
6 4 3 7
5 8 1 8
7 6 9 4`;

export function AssignmentDemo() {
  const [text, setText] = useState(SAMPLE_COST);
  const [rowNames, setRowNames] = useState<string[] | null>(null);
  const [colNames, setColNames] = useState<string[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [loadMine, setLoadMine] = useState(false);
  const mine = useLabData<MyProblem>("/my/assignment", loadMine);
  const run = useRun<{ cost: number[][] }, AssignOut>("/assignment");

  const parse = (t: string) =>
    t.trim().split("\n").filter((l) => l.trim()).map((l) => l.trim().split(/[\s,]+/).map((x) => (x === "∞" || x.toLowerCase() === "inf" ? 1_000_000 : Number(x))));
  const go = (t = text) => {
    const cost = parse(t);
    if (cost.some((r) => r.some((x) => !Number.isFinite(x) || x < 0))) return setParseError("Use non-negative numbers (or ∞ for not allowed).");
    if (cost.some((r) => r.length !== cost[0]!.length)) return setParseError("Every row needs the same number of columns.");
    setParseError(null);
    run.mutate({ cost });
  };
  const applyMine = (p: MyProblem) => {
    const t = p.cost.map((r) => r.map((x) => (x >= 1_000_000 ? "∞" : String(x))).join(" ")).join("\n");
    setText(t);
    setRowNames(p.tasks.map((x) => x.title));
    setColNames(p.slots.map((s) => s.label));
    go(t);
  };

  const cost = run.variables?.cost ?? null;
  const d = run.data;
  const rows = cost ? cost.map((_, i) => rowNames?.[i] ?? `Task ${i + 1}`) : [];
  const cols = cost ? cost[0]!.map((_, j) => colNames?.[j] ?? `Slot ${j + 1}`) : [];

  return (
    <Demo
      id="assignment"
      concept="Unit V · Assignment optimisation"
      title="Best task for each slot"
      intro={
        <>
          Rows are tasks, columns are study slots, each cell a cost — lower is better. The cost mixes <em>urgency</em> (urgent work shouldn’t wait), <em>suitability</em>{" "}
          (hard tasks suit longer slots) and <em>capacity</em> (∞ when the slot ends after the deadline). The Hungarian algorithm finds the cheapest one-to-one assignment
          exactly in O(n³); a greedy “cheapest first” choice can be worse.
        </>
      }
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Optimise">
        <TextField label="Cost matrix (one row per task)" value={text} onChange={(v) => { setText(v); setRowNames(null); setColNames(null); }} rows={5} mono />
        <Presets
          items={[
            { label: "Sample 4 × 4", onClick: () => { setText(SAMPLE_COST); setRowNames(null); setColNames(null); go(SAMPLE_COST); } },
            { label: "Greedy trap", onClick: () => { const t = "1 2\n1 100"; setText(t); setRowNames(null); setColNames(null); go(t); } },
          ]}
        />
        {!loadMine ? (
          <Button size="sm" variant="ghost" onClick={() => setLoadMine(true)}>Build from my tasks and slots</Button>
        ) : mine.isPending ? (
          <Loading />
        ) : mine.data && mine.data.tasks.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <Button size="sm" onClick={() => applyMine(mine.data!)}>Use my {mine.data.tasks.length} most urgent tasks × next {mine.data.slots.length} slots</Button>
            <span>{mine.data.note}</span>
          </div>
        ) : (
          <p className="text-xs text-ink-faint">{mine.data?.note ?? "Couldn’t build a problem from your data."}</p>
        )}
      </RunForm>
      <RunError error={parseError ?? run.error} />
      {d && cost && (
        <Output>
          <div className="overflow-x-auto">
            <table className="border-collapse text-[12.5px]">
              <thead>
                <tr>
                  <th />
                  {cols.map((c) => <th key={c} className="px-2 py-1 text-center font-medium whitespace-nowrap text-ink-faint">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {cost.map((row, i) => (
                  <tr key={i}>
                    <th className="max-w-[180px] truncate pr-3 text-left font-normal text-ink-muted">{rows[i]}</th>
                    {row.map((x, j) => {
                      const opt = d.optimal.assignment[i] === j;
                      const gr = d.greedy.assignment[i] === j;
                      return (
                        <td key={j} className={cn("h-8 min-w-12 border border-ink/[0.06] px-2 text-center font-mono tabular-nums", opt && "bg-accent/25 text-accent-ink", !opt && gr && "bg-warn/10 text-warn", !opt && !gr && "text-ink-faint")}>
                          {x >= d.forbidden ? "∞" : x}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Facts
            items={[
              { label: "Hungarian (optimal)", value: d.infeasible ? "no feasible plan" : d.optimal.total },
              { label: "Greedy", value: d.greedy.total >= d.forbidden ? "infeasible" : d.greedy.total },
              { label: "Brute force check", value: d.brute_force ? `${d.brute_force.total} (${d.brute_force.checked.toLocaleString()} tried)` : "too large" },
              { label: "Saved vs greedy", value: d.greedy.total >= d.forbidden || d.infeasible ? "—" : d.greedy.total - d.optimal.total },
            ]}
          />
          <Explain>
            <span className="inline-block size-2.5 rounded-sm bg-accent/60" /> optimal choice · <span className="inline-block size-2.5 rounded-sm bg-warn/40" /> where greedy differs.{" "}
            {d.greedy.total > d.optimal.total
              ? "Greedy grabbed a cheap cell early and was forced into an expensive one later — the optimum gives up a little on one row to save a lot on another."
              : "Here greedy happened to find the optimum too; the Hungarian algorithm guarantees it, greedy doesn’t."}{" "}
            {d.brute_force && `Checking all ${d.brute_force.checked.toLocaleString()} assignments confirms the minimum.`}
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

// ---------- study-group colouring ----------

interface GroupsOut {
  conflicts: [string, string, string[]][];
  colouring: { greedy: Record<string, number>; greedy_colours: number; exact: Record<string, number> | null; chromatic_number: number | null };
  slots: string[][];
}

const SAMPLE_GROUPS = `DMS revision: Asha, Ben, Chen
OS lab prep: Ben, Divya
DBMS project: Asha, Eli
CN quiz drill: Farah, Gopal
Maths tutoring: Chen, Farah`;

export function StudyGroupsDemo() {
  const [text, setText] = useState(SAMPLE_GROUPS);
  const [parseError, setParseError] = useState<string | null>(null);
  const run = useRun<{ groups: Record<string, string[]> }, GroupsOut>("/study-groups");
  const go = (t = text) => {
    const groups: Record<string, string[]> = {};
    for (const line of t.split("\n")) {
      if (!line.trim()) continue;
      const [name, members] = line.split(":");
      if (!name?.trim() || members === undefined) return setParseError(`Write each line as “Group: member, member” (problem: “${line.trim()}”).`);
      groups[name.trim().slice(0, 40)] = members.split(",").map((m) => m.trim()).filter(Boolean);
    }
    setParseError(null);
    run.mutate({ groups });
  };
  const d = run.data;
  const names = d ? Object.keys(d.colouring.exact ?? d.colouring.greedy) : [];
  const colours = d ? (d.colouring.exact ?? d.colouring.greedy) : {};

  return (
    <Demo
      id="study-groups"
      concept="Unit V · Graph colouring for scheduling"
      title="Study groups and shared rooms"
      intro="Two study groups clash only if they share a member (or a resource such as the one lab room). Draw a vertex per group and an edge per clash; a proper colouring assigns time slots so no one is double-booked. Groups with nothing in common get no edge, so they’re free to share a slot — colouring never separates independent activities."
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Assign slots">
        <TextField label="Groups (Group: members)" value={text} onChange={setText} rows={5} mono />
        <Presets
          items={[
            { label: "Sample groups", onClick: () => { setText(SAMPLE_GROUPS); go(SAMPLE_GROUPS); } },
            { label: "Lab room as a resource", onClick: () => { const t = "OS lab: Lab-1, Ana\nNetworks lab: Lab-1, Raj\nDMS tutorial: Ana, Raj\nReading group: Mei"; setText(t); go(t); } },
            { label: "No clashes", onClick: () => { const t = "Group A: Ana\nGroup B: Ben\nGroup C: Chen"; setText(t); go(t); } },
          ]}
        />
      </RunForm>
      <RunError error={parseError ?? run.error} />
      {d && (
        <Output>
          <div className="grid gap-5 lg:grid-cols-2">
            <GraphView ariaLabel="Conflict graph between study groups" vertices={names} edges={d.conflicts.map(([a, b]) => [a, b])} colors={colours} height={280} />
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">{d.slots.length}</span> time slot{d.slots.length === 1 ? "" : "s"} needed
                {d.colouring.chromatic_number !== null && " — proven minimum (χ)"}.
              </p>
              <ol className="space-y-2">
                {d.slots.map((groups, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span>
                      <span className="text-ink-faint">Slot {i + 1}:</span> {groups.join(", ")}
                    </span>
                  </li>
                ))}
              </ol>
              {d.conflicts.length > 0 && (
                <ul className="space-y-0.5 text-xs text-ink-muted">
                  {d.conflicts.map(([a, b, shared]) => (
                    <li key={`${a}-${b}`}>
                      {a} ✕ {b} <span className="text-ink-faint">share {shared.join(", ")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <Explain>
            {d.conflicts.length === 0
              ? "No two groups share anyone, so the conflict graph has no edges and a single slot works for all of them."
              : `Each colour is one slot. Groups joined by an edge always get different colours; groups with no edge between them may share one. ${d.colouring.chromatic_number !== null ? `An exact search confirms ${d.colouring.chromatic_number} is the fewest possible.` : ""}`}{" "}
            <Mono>χ(G)</Mono> is at least the size of the largest group of mutually clashing activities, and greedy colouring never uses more than (max degree + 1) colours.
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

export function UnitApplications() {
  return (
    <div className="space-y-16">
      <CriticalPathDemo />
      <TreeDemo />
      <AssignmentDemo />
      <StudyGroupsDemo />
    </div>
  );
}
