import { useState } from "react";
import { Badge, Button, Checkbox, SegmentedControl } from "@/components/ui";
import { Demo, Explain, Facts, GraphView, Matrix, Mono, Output, PALETTE, Presets, RunError, RunForm, TextField, edgeKey, parseEdges, parseList, useLabData, useRun } from "./common";
import { taskLabels, type Workspace } from "./types";

type Trace = { order: string[]; steps: { visit: string; discovered?: string[]; frontier: string[] }[]; tree_edges: [string, string][] };
interface GraphOut {
  vertices: string[];
  directed: boolean;
  matrix: number[][];
  adjacency_list: Record<string, string[]>;
  degrees: Record<string, { in: number; out: number; degree: number }>;
  handshake: string;
  bfs: Trace;
  dfs: Trace;
  components: string[][];
  euler: { has_circuit: boolean; has_path: boolean; reason: string; trail: string[] };
  colouring: { greedy: Record<string, number>; greedy_colours: number; order: string[]; exact: Record<string, number> | null; chromatic_number: number | null } | null;
  dijkstra: { distances: Record<string, number | null>; path: string[]; steps: { settle: string; distance: number; relaxed: string[] }[] };
  mst: { edges: [string, string, number][]; total: number; spanning: boolean; steps: { edge: [string, string, number]; taken: boolean; why: string }[] } | null;
  hamiltonian: { path: string[] | null; cycle: string[] | null; explored: number } | { error: string };
  start: string;
}

type Tab = "rep" | "walk" | "euler" | "colour" | "paths";

const pathEdges = (path: string[], directed: boolean) => new Set(path.slice(1).map((v, i) => edgeKey(path[i]!, v, directed)));

export function GraphExplorer() {
  const [vertices, setVertices] = useState("A, B, C, D");
  const [edges, setEdges] = useState("A-B, A-B, A-C, A-C, A-D, B-D, C-D");
  const [directed, setDirected] = useState(false);
  const [start, setStart] = useState("A");
  const [target, setTarget] = useState("D");
  const [tab, setTab] = useState<Tab>("rep");
  const [walk, setWalk] = useState<"bfs" | "dfs">("bfs");
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [legend, setLegend] = useState<Record<string, string> | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const run = useRun<{ vertices: string[]; edges: [string, string, number][]; directed: boolean; start: string; target: string }, GraphOut>("/graph");
  const ws = useLabData<Workspace>("/my/workspace");

  const go = (v = vertices, e = edges, d = directed, s = start, t = target) => {
    try {
      const parsed = parseEdges(e);
      setParseError(null);
      setStepIndex(null);
      run.mutate({ vertices: parseList(v), edges: parsed, directed: d, start: s.trim(), target: t.trim() });
    } catch (err) {
      setParseError((err as Error).message);
    }
  };
  const preset = (v: string, e: string, d: boolean, s: string, t: string, tabTo: Tab, l: Record<string, string> | null = null) => {
    setVertices(v);
    setEdges(e);
    setDirected(d);
    setStart(s);
    setTarget(t);
    setTab(tabTo);
    setLegend(l);
    go(v, e, d, s, t);
  };
  const myGraph = () => {
    const tasks = (ws.data?.tasks ?? []).slice(0, 14);
    const labels = taskLabels(tasks);
    const ids = new Set(tasks.map((t) => t.id));
    const es = tasks.flatMap((t) => t.prerequisites.filter((p) => ids.has(p)).map((p) => `${labels.get(p)}>${labels.get(t.id)}`));
    const first = tasks[0] ? labels.get(tasks[0].id)! : "";
    const last = tasks.length ? labels.get(tasks[tasks.length - 1]!.id)! : "";
    preset(tasks.map((t) => labels.get(t.id)).join(", "), es.join(", "), true, first, last, "walk", Object.fromEntries(tasks.map((t) => [labels.get(t.id)!, t.title])));
  };

  const d = run.data;
  const trace = d ? (walk === "bfs" ? d.bfs : d.dfs) : null;
  const shownSteps = trace && stepIndex !== null ? trace.steps.slice(0, stepIndex + 1) : trace?.steps;
  const visited = new Set(shownSteps?.map((s) => s.visit));
  const ham = d && !("error" in d.hamiltonian) ? d.hamiltonian : null;
  const colouring = d?.colouring ? (d.colouring.exact ?? d.colouring.greedy) : undefined;
  const graphEdges = run.variables?.edges ?? [];

  let highlightEdges: Set<string> | undefined;
  let highlightVertices: Set<string> | undefined;
  let colors: Record<string, number> | undefined;
  let labels: Record<string, string> | undefined;
  if (d) {
    if (tab === "walk" && trace) {
      const order = shownSteps?.map((s) => s.visit) ?? [];
      highlightVertices = visited;
      highlightEdges = new Set(trace.tree_edges.filter(([u, v]) => order.includes(u) && order.includes(v)).map(([u, v]) => edgeKey(u, v, d.directed)));
      labels = Object.fromEntries(order.map((v, i) => [v, `#${i + 1}`]));
    } else if (tab === "euler") {
      highlightEdges = d.euler.trail.length ? pathEdges(d.euler.trail, d.directed) : ham?.cycle ? pathEdges(ham.cycle, d.directed) : ham?.path ? pathEdges(ham.path, d.directed) : undefined;
    } else if (tab === "colour") {
      colors = colouring;
    } else if (tab === "paths") {
      highlightEdges = d.dijkstra.path.length ? pathEdges(d.dijkstra.path, d.directed) : d.mst ? new Set(d.mst.edges.map(([u, v]) => edgeKey(u, v, false))) : undefined;
      labels = Object.fromEntries(Object.entries(d.dijkstra.distances).map(([v, dist]) => [v, dist === null ? "∞" : String(dist)]));
    } else {
      labels = Object.fromEntries(Object.entries(d.degrees).map(([v, deg]) => [v, d.directed ? `in ${deg.in} · out ${deg.out}` : `deg ${deg.degree}`]));
    }
  }

  return (
    <Demo
      id="graphs"
      concept="Unit IV · Graph theory"
      title="Graph explorer"
      intro={
        <>
          Build any graph — your campus, your timetable, your dependency map — and see it as a picture, a matrix and an adjacency list. Then run the classic algorithms on
          it: BFS and DFS traversals, Euler and Hamiltonian tours, colouring, shortest paths and minimum spanning trees. Edges are written <Mono>A-B</Mono> (add a weight:{" "}
          <Mono>A-B 4</Mono>); directed graphs use <Mono>A&gt;B</Mono> or tick “Directed”.
        </>
      }
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Run algorithms">
        <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
          <TextField label="Vertices" value={vertices} onChange={(v) => { setVertices(v); setLegend(null); }} mono />
          <TextField label="Edges" value={edges} onChange={setEdges} mono />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-28"><TextField label="Start" value={start} onChange={setStart} mono /></div>
          <div className="w-28"><TextField label="Target" value={target} onChange={setTarget} mono /></div>
          <div className="pb-2"><Checkbox label="Directed" checked={directed} onChange={setDirected} /></div>
        </div>
        <Presets
          items={[
            { label: "Seven bridges (multigraph)", onClick: () => preset("A, B, C, D", "A-B, A-B, A-C, A-C, A-D, B-D, C-D", false, "A", "D", "euler") },
            { label: "Campus map (weighted)", onClick: () => preset("Hostel, Library, Lab, Canteen, Block-A", "Hostel-Library 4, Hostel-Canteen 2, Canteen-Library 1, Library-Lab 5, Canteen-Block-A 7, Lab-Block-A 2, Library-Block-A 8", false, "Hostel", "Lab", "paths") },
            { label: "Odd cycle C5", onClick: () => preset("1, 2, 3, 4, 5", "1-2, 2-3, 3-4, 4-5, 5-1", false, "1", "3", "colour") },
            { label: "Complete K4", onClick: () => preset("A, B, C, D", "A-B, A-C, A-D, B-C, B-D, C-D", false, "A", "D", "euler") },
            { label: "My dependency graph", onClick: myGraph },
          ]}
        />
      </RunForm>
      <RunError error={parseError ?? run.error} />
      {d && (
        <Output>
          <SegmentedControl
            label="Algorithm"
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: "rep", label: "Representation" },
              { value: "walk", label: "Traversal" },
              { value: "euler", label: "Euler" },
              { value: "colour", label: "Colouring" },
              { value: "paths", label: "Paths" },
            ]}
          />
          {legend && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
              {Object.entries(legend).map(([k, v]) => (
                <li key={k}><span className="font-mono text-ink">{k}</span> {v}</li>
              ))}
            </ul>
          )}
          <div className="grid gap-5 2xl:grid-cols-[3fr_2fr]">
            <GraphView
              ariaLabel="Graph drawing"
              vertices={d.vertices}
              edges={graphEdges}
              directed={d.directed}
              colors={colors}
              highlightEdges={highlightEdges}
              highlightVertices={highlightVertices}
              labels={labels}
              showWeights={tab === "paths"}
              height={320}
            />
            <div className="min-w-0 space-y-3 text-sm">
              {tab === "rep" && (
                <>
                  <Matrix caption="Adjacency matrix" rows={d.vertices} cols={d.vertices} data={d.matrix} />
                  <div>
                    <p className="mb-1 text-xs text-ink-faint">Adjacency list</p>
                    <ul className="space-y-0.5 font-mono text-[12.5px]">
                      {d.vertices.map((v) => (
                        <li key={v}>{v}: {d.adjacency_list[v]?.join(", ") || "∅"}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
              {tab === "walk" && trace && (
                <>
                  <SegmentedControl label="Traversal" size="sm" value={walk} onChange={(w) => { setWalk(w); setStepIndex(null); }} options={[{ value: "bfs", label: "BFS (queue)" }, { value: "dfs", label: "DFS (stack)" }]} />
                  <p className="font-mono text-[12.5px]">{trace.order.join(" → ")}</p>
                  <div className="flex flex-wrap gap-1">
                    {trace.steps.map((_, i) => (
                      <Button key={i} size="sm" variant={stepIndex === i ? "secondary" : "ghost"} onClick={() => setStepIndex(i)}>
                        {i + 1}
                      </Button>
                    ))}
                    <Button size="sm" variant="ghost" onClick={() => setStepIndex(null)}>All</Button>
                  </div>
                  {stepIndex !== null && trace.steps[stepIndex] && (
                    <p className="text-xs text-ink-muted">
                      Visit <Mono>{trace.steps[stepIndex]!.visit}</Mono>. {walk === "bfs" ? "Queue" : "Stack"} now: <Mono>[{trace.steps[stepIndex]!.frontier.join(", ")}]</Mono>
                    </p>
                  )}
                  {trace.order.length < d.vertices.length && (
                    <p className="text-xs text-warn">{d.vertices.length - trace.order.length} vertex(es) can’t be reached from {d.start}.</p>
                  )}
                </>
              )}
              {tab === "euler" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={d.euler.has_circuit ? "ok" : "neutral"}>Euler circuit: {d.euler.has_circuit ? "yes" : "no"}</Badge>
                    <Badge tone={d.euler.has_path ? "ok" : "neutral"}>Euler path: {d.euler.has_path ? "yes" : "no"}</Badge>
                  </div>
                  <p className="text-xs text-ink-muted">Because {d.euler.reason}.</p>
                  {d.euler.trail.length > 0 && <p className="font-mono text-[12.5px] break-words">{d.euler.trail.join(" → ")}</p>}
                  <div className="border-t border-line pt-3">
                    {"error" in d.hamiltonian ? (
                      <p className="text-xs text-ink-faint">{d.hamiltonian.error}</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-2">
                          <Badge tone={ham?.cycle ? "ok" : "neutral"}>Hamiltonian cycle: {ham?.cycle ? "yes" : "no"}</Badge>
                          <Badge tone={ham?.path ? "ok" : "neutral"}>Hamiltonian path: {ham?.path ? "yes" : "no"}</Badge>
                        </div>
                        {(ham?.cycle ?? ham?.path) && <p className="mt-2 font-mono text-[12.5px]">{(ham?.cycle ?? ham?.path)!.join(" → ")}</p>}
                        <p className="mt-1 text-xs text-ink-faint">Backtracking explored {ham?.explored.toLocaleString()} partial paths.</p>
                      </>
                    )}
                  </div>
                </>
              )}
              {tab === "colour" && (
                d.colouring ? (
                  <>
                    <Facts items={[{ label: "Greedy (Welsh–Powell)", value: `${d.colouring.greedy_colours} colours` }, { label: "Chromatic number χ", value: d.colouring.chromatic_number ?? "too big to prove" }]} />
                    <ul className="flex flex-wrap gap-2">
                      {d.vertices.map((v) => (
                        <li key={v} className="flex items-center gap-1.5 text-xs">
                          <span className="size-3 rounded-full" style={{ background: PALETTE[(colouring?.[v] ?? 0) % PALETTE.length] }} />
                          {v}: colour {(colouring?.[v] ?? 0) + 1}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-xs text-ink-faint">Colouring is defined here for undirected graphs. Untick “Directed”.</p>
                )
              )}
              {tab === "paths" && (
                <>
                  <p>
                    Shortest {d.start} → {target}:{" "}
                    {d.dijkstra.path.length ? (
                      <span className="font-mono text-[12.5px]">{d.dijkstra.path.join(" → ")} (length {d.dijkstra.distances[d.dijkstra.path[d.dijkstra.path.length - 1]!]})</span>
                    ) : (
                      <span className="text-ink-faint">no path</span>
                    )}
                  </p>
                  <ol className="space-y-0.5 text-xs text-ink-muted">
                    {d.dijkstra.steps.map((s, i) => (
                      <li key={i}>
                        {i + 1}. settle <Mono>{s.settle}</Mono> at {s.distance}
                        {s.relaxed.length > 0 && <> · improve {s.relaxed.join(", ")}</>}
                      </li>
                    ))}
                  </ol>
                  {d.mst && (
                    <p className="border-t border-line pt-2">
                      Minimum spanning {d.mst.spanning ? "tree" : "forest"} (Kruskal): weight <span className="font-medium">{d.mst.total}</span>, {d.mst.edges.map(([u, v, w]) => `${u}-${v} ${w}`).join(", ")}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          <Explain>
            {tab === "rep" && <>{d.handshake} {d.components.length > 1 ? `The graph has ${d.components.length} separate pieces: ${d.components.map((c) => `{${c.join(", ")}}`).join(" ")}.` : "The graph is connected."}</>}
            {tab === "walk" && (walk === "bfs"
              ? "BFS uses a queue: it visits everything 1 step away, then 2 steps, and so on — like working outward from your current topic. Its tree gives the fewest-edges route to each vertex."
              : "DFS uses a stack: it follows one chain as deep as possible before backing up — like chasing one prerequisite chain to the bottom. It’s the basis of cycle detection in your dependency map.")}
            {tab === "euler" && "An Euler tour uses every edge exactly once and is decided by degrees alone (Euler, 1736). A Hamiltonian tour visits every vertex exactly once; no fast test is known, so lockin. backtracks — fine for small graphs, hopeless for large ones."}
            {tab === "colour" && "Adjacent vertices must get different colours. If vertices are activities and edges are clashes, each colour is a time slot. Greedy colouring is fast but can waste colours; the exact search proves the minimum χ on small graphs. An odd cycle always needs 3."}
            {tab === "paths" && "Dijkstra settles vertices in order of distance, always expanding the closest unsettled one; it needs non-negative weights. Kruskal builds a spanning tree by taking the lightest edge that doesn’t close a cycle."}
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

export function UnitGraphs() {
  return <GraphExplorer />;
}
