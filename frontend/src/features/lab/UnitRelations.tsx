import { useState } from "react";
import { cn } from "@/lib/cn";
import { Badge, Button } from "@/components/ui";
import { Demo, Explain, GraphView, Matrix, Mono, Output, Presets, RunError, RunForm, TextField, edgeKey, parseList, parsePairs, useLabData, useRun } from "./common";
import { taskLabels, type Workspace } from "./types";

interface Prop {
  holds: boolean;
  explanation: string;
  witness: string[] | null;
}

interface RelationOut {
  elements: string[];
  pairs: [string, string][];
  matrix: number[][];
  properties: Record<"reflexive" | "irreflexive" | "symmetric" | "antisymmetric" | "asymmetric" | "transitive", Prop>;
  kind: string[];
  reflexive_closure: [string, string][];
  symmetric_closure: [string, string][];
  transitive_closure: [string, string][];
  warshall_steps: { pivot: string; added: [string, string][]; matrix: number[][] }[];
  equivalence_classes: string[][] | null;
  hasse_edges: [string, string][] | null;
  minimal: string[] | null;
  maximal: string[] | null;
  added_by_transitivity: [string, string][];
}

const PROPERTY_ORDER = ["reflexive", "irreflexive", "symmetric", "antisymmetric", "asymmetric", "transitive"] as const;
const fmtPairs = (pairs: [string, string][]) => (pairs.length ? pairs.map(([a, b]) => `(${a}, ${b})`).join(" ") : "∅");

export function RelationDemo() {
  const [elements, setElements] = useState("a, b, c, d");
  const [pairs, setPairs] = useState("(a,b) (b,c) (c,d)");
  const [legend, setLegend] = useState<Record<string, string> | null>(null);
  const [step, setStep] = useState(-1);
  const [parseError, setParseError] = useState<string | null>(null);
  const run = useRun<{ elements: string[]; pairs: [string, string][] }, RelationOut>("/relations");
  const ws = useLabData<Workspace>("/my/workspace");

  const go = (e = elements, p = pairs) => {
    const els = parseList(e);
    const prs = parsePairs(p);
    if (els.length > 12) return setParseError("Use at most 12 elements.");
    setParseError(null);
    setStep(-1);
    run.mutate({ elements: els, pairs: prs });
  };
  const preset = (e: string, p: string, l: Record<string, string> | null = null) => {
    setElements(e);
    setPairs(p);
    setLegend(l);
    go(e, p);
  };

  const fromMyTasks = () => {
    const tasks = (ws.data?.tasks ?? []).filter((t) => !t.completed).slice(0, 10);
    const ids = new Set(tasks.map((t) => t.id));
    const labels = taskLabels(tasks);
    const pr = tasks.flatMap((t) => t.prerequisites.filter((p) => ids.has(p)).map((p) => `(${labels.get(p)},${labels.get(t.id)})`));
    preset(tasks.map((t) => labels.get(t.id)).join(", "), pr.join(" "), Object.fromEntries(tasks.map((t) => [labels.get(t.id)!, t.title])));
  };

  const d = run.data;
  const shown = d ? (step >= 0 ? d.warshall_steps[step]!.matrix : d.matrix) : [];
  const newInStep = d && step >= 0 ? new Set(d.warshall_steps[step]!.added.map(([a, b]) => `${a}|${b}`)) : new Set<string>();

  return (
    <Demo
      id="relations"
      concept="Unit II · Relations"
      title="Relation analyser"
      intro={
        <>
          A relation on a set A is a set of ordered pairs. “<Mono>(a, b)</Mono> = a must be finished before b” is the relation behind your dependency map. Enter elements
          and pairs; lockin. draws the digraph and matrix, checks each property with a concrete reason, and builds the closures — the transitive closure with
          Warshall’s algorithm, one pivot at a time.
        </>
      }
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Analyse">
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <TextField label="Set A" value={elements} onChange={(v) => { setElements(v); setLegend(null); }} mono hint="Comma-separated" />
          <TextField label="Pairs in R" value={pairs} onChange={setPairs} mono hint="e.g. (a,b) (b,c)" />
        </div>
        <Presets
          items={[
            { label: "My prerequisites", onClick: fromMyTasks },
            { label: "Divides on {1,2,3,6}", onClick: () => preset("1, 2, 3, 6", "(1,1) (1,2) (1,3) (1,6) (2,2) (2,6) (3,3) (3,6) (6,6)") },
            { label: "Same subject", onClick: () => preset("os1, os2, dms1, dms2, cn1", "(os1,os1) (os2,os2) (dms1,dms1) (dms2,dms2) (cn1,cn1) (os1,os2) (os2,os1) (dms1,dms2) (dms2,dms1)") },
            { label: "A chain", onClick: () => preset("a, b, c, d", "(a,b) (b,c) (c,d)") },
          ]}
        />
      </RunForm>
      <RunError error={parseError ?? run.error} />
      {d && (
        <Output>
          {legend && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
              {Object.entries(legend).map(([k, v]) => (
                <li key={k}>
                  <span className="font-mono text-ink">{k}</span> {v}
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            <GraphView
              ariaLabel="Digraph of the relation"
              vertices={d.elements}
              edges={(step >= 0 ? d.transitive_closure.filter(([a, b]) => shown[d.elements.indexOf(a)]![d.elements.indexOf(b)]) : d.pairs).map(([a, b]) => [a, b])}
              directed
              highlightEdges={new Set([...newInStep].map((k) => edgeKey(k.split("|")[0]!, k.split("|")[1]!, true)))}
              highlightVertices={step >= 0 ? new Set([d.warshall_steps[step]!.pivot]) : undefined}
            />
            <div className="space-y-3">
              <Matrix
                caption={step < 0 ? "Matrix of R" : `After pivot ${d.warshall_steps[step]!.pivot} (W${step + 1})`}
                rows={d.elements}
                cols={d.elements}
                data={shown}
                highlight={(r, c) => newInStep.has(`${d.elements[r]}|${d.elements[c]}`)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-ink-faint">Warshall:</span>
                <Button size="sm" variant="ghost" onClick={() => setStep(-1)} disabled={step < 0}>
                  R
                </Button>
                {d.warshall_steps.map((s, i) => (
                  <Button key={s.pivot} size="sm" variant={step === i ? "secondary" : "ghost"} onClick={() => setStep(i)}>
                    k = {s.pivot}
                  </Button>
                ))}
              </div>
              {step >= 0 && (
                <p className="text-xs text-ink-muted">
                  Pivot <Mono>{d.warshall_steps[step]!.pivot}</Mono>: add (i, j) whenever i → {d.warshall_steps[step]!.pivot} and {d.warshall_steps[step]!.pivot} → j.{" "}
                  {d.warshall_steps[step]!.added.length ? `New: ${fmtPairs(d.warshall_steps[step]!.added)}` : "Nothing new."}
                </p>
              )}
            </div>
          </div>

          <ul className="grid gap-2 sm:grid-cols-2">
            {PROPERTY_ORDER.map((name) => {
              const p = d.properties[name];
              return (
                <li key={name} className="flex gap-2 rounded-xl bg-ink/[0.035] px-3.5 py-2.5 text-sm">
                  <span className={cn("mt-0.5 font-mono text-xs", p.holds ? "text-ok" : "text-ink-faint")}>{p.holds ? "✓" : "✗"}</span>
                  <span>
                    <span className="font-medium capitalize">{name}</span>
                    <span className="block text-xs text-ink-muted">{p.explanation}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-muted">R is</span>
            {d.kind.length ? d.kind.map((k) => <Badge key={k} tone="accent">{k}</Badge>) : <Badge>none of the special kinds</Badge>}
          </div>

          <Explain>
            <span className="block">Reflexive closure: <Mono className="break-all">{fmtPairs(d.reflexive_closure)}</Mono></span>
            <span className="mt-1 block">Symmetric closure: <Mono className="break-all">{fmtPairs(d.symmetric_closure)}</Mono></span>
            <span className="mt-1 block">
              Transitive closure adds <Mono className="break-all">{fmtPairs(d.added_by_transitivity)}</Mono>
              {legend && d.added_by_transitivity.length > 0 && " — the indirect prerequisites: work that must happen first even though you never linked it directly."}
            </span>
            {d.equivalence_classes && (
              <span className="mt-2 block">
                Equivalence classes (a partition of A): {d.equivalence_classes.map((c) => `{${c.join(", ")}}`).join("  ")}
              </span>
            )}
            {d.hasse_edges && (
              <span className="mt-2 block">
                Hasse diagram edges (order with loops and implied pairs removed): <Mono>{fmtPairs(d.hasse_edges)}</Mono>. Minimal: {d.minimal?.join(", ") || "—"}. Maximal:{" "}
                {d.maximal?.join(", ") || "—"}.
              </span>
            )}
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

export function UnitRelations() {
  return <RelationDemo />;
}
