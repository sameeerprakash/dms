import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatHours } from "@/lib/format";
import { useWorkload } from "@/lib/queries";
import { Badge, SegmentedControl } from "@/components/ui";
import { Demo, Explain, Facts, Loading, Mono, NumberField, Output, Presets, RunError, RunForm, TextField, parseList, useLabData, useRun } from "./common";
import { taskLabels, type Workspace } from "./types";

type Kind = "permutations" | "combinations" | "repetition";
interface CountOut {
  value: string;
  formula: string;
  substituted: string;
  examples: string[][];
  total_examples: string;
}

const KIND_TEXT: Record<Kind, { label: string; when: string }> = {
  permutations: { label: "Orderings", when: "Order matters, no repeats: e.g. the order you tackle r of your n subjects tonight." },
  combinations: { label: "Selections", when: "Order doesn’t matter, no repeats: e.g. which r subjects to revise this weekend." },
  repetition: { label: "With repetition", when: "Order doesn’t matter, repeats allowed: e.g. filling r study slots, where a subject can take several." },
};

export function CountingDemo() {
  const [kind, setKind] = useState<Kind>("permutations");
  const [items, setItems] = useState("DMS, OS, DBMS, CN");
  const [r, setR] = useState(2);
  const run = useRun<{ kind: Kind; items: string[]; r: number }, CountOut>("/counting");
  const go = (k = kind, i = items, rr = r) => run.mutate({ kind: k, items: parseList(i), r: rr });
  const d = run.data;
  return (
    <Demo
      id="counting"
      concept="Unit III · Permutations and combinations"
      title="How many ways?"
      intro="Pick a counting model, list the things, choose r. You get the formula, the substitution, the exact count (Python integers never overflow) and the actual arrangements when there are few enough to list."
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Count">
        <SegmentedControl label="Counting model" value={kind} onChange={(k) => { setKind(k); go(k); }} options={(Object.keys(KIND_TEXT) as Kind[]).map((k) => ({ value: k, label: KIND_TEXT[k].label }))} />
        <p className="text-xs text-ink-muted">{KIND_TEXT[kind].when}</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <TextField label="Items (n)" value={items} onChange={setItems} hint={`${parseList(items).length} items`} />
          <NumberField label="r" value={r} onChange={setR} min={0} max={60} />
        </div>
      </RunForm>
      <RunError error={run.error} />
      {d && (
        <Output>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-2xl font-semibold tabular-nums break-all">{d.value}</span>
            <Mono>{d.substituted}</Mono>
          </div>
          {d.examples.length > 0 && (
            <div>
              <p className="mb-2 text-xs text-ink-faint">
                {d.examples.length < Number(d.total_examples) ? `First ${d.examples.length} of ${d.total_examples}` : `All ${d.total_examples}`}
              </p>
              <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {d.examples.map((e, i) => (
                  <li key={i} className="rounded-md bg-ink/[0.06] px-2 py-0.5 font-mono text-[12px]">
                    {kind === "permutations" ? `(${e.join(", ")})` : `{${e.join(", ")}}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Explain>
            General formula: <Mono>{d.formula}</Mono>.{" "}
            {kind === "permutations" && "Each arrangement of r is counted once for every order, so there are r! times more orderings than selections."}
            {kind === "combinations" && "Dividing the orderings P(n, r) by r! removes the order — that is exactly C(n, r)."}
            {kind === "repetition" && "Think of r stars split into n groups by n − 1 bars: choose where the r stars go among n + r − 1 positions."}
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

interface OrderingOut {
  vertices: number;
  unrestricted: string;
  valid: string;
  examples: number[][];
  fraction: number;
}

export function OrderingsDemo() {
  const ws = useLabData<Workspace>("/my/workspace");
  const run = useRun<{ vertices: number[]; edges: [number, number][] }, OrderingOut>("/orderings");
  const open = (ws.data?.tasks ?? []).filter((t) => !t.completed).slice(0, 10);
  const labels = taskLabels(open);
  const ids = new Set(open.map((t) => t.id));
  const edges = open.flatMap((t) => t.prerequisites.filter((p) => ids.has(p)).map((p) => [p, t.id] as [number, number]));
  const d = run.data;
  return (
    <Demo
      id="orderings"
      concept="Unit III · Counting with constraints"
      title="How many valid study orders do you have?"
      intro={
        <>
          With n tasks there are n! possible orders. Each prerequisite rules some out. The orders that respect every prerequisite are the <em>linear extensions</em> of
          your dependency order. Counting them is hard in general, so lockin. uses exact dynamic programming over subsets (2ⁿ states) on up to 10 of your open tasks.
        </>
      }
    >
      {ws.isPending ? (
        <Loading />
      ) : open.length === 0 ? (
        <Explain>No open tasks yet. Add a few (with prerequisites) to count their orders.</Explain>
      ) : (
        <RunForm onRun={() => run.mutate({ vertices: open.map((t) => t.id), edges })} busy={run.isPending} label="Count my orders">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            {open.map((t) => (
              <li key={t.id}>
                <span className="font-mono text-ink">{labels.get(t.id)}</span> {t.title}
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-faint">{edges.length} prerequisite link{edges.length === 1 ? "" : "s"} among them.</p>
        </RunForm>
      )}
      <RunError error={run.error} />
      {d && (
        <Output>
          <Facts
            items={[
              { label: "Tasks (n)", value: d.vertices },
              { label: "All orders (n!)", value: d.unrestricted },
              { label: "Valid orders", value: d.valid },
              { label: "Share that is valid", value: `${(d.fraction * 100).toPrecision(3)}%` },
            ]}
          />
          <div>
            <p className="mb-2 text-xs text-ink-faint">Some valid orders</p>
            <ul className="space-y-1 font-mono text-[12.5px]">
              {d.examples.slice(0, 6).map((o, i) => (
                <li key={i}>{o.map((id) => labels.get(id)).join(" → ")}</li>
              ))}
            </ul>
          </div>
          <Explain>
            Every prerequisite you add cuts the number of valid orders. {d.valid === "1" ? "Here exactly one order works: your tasks form a chain." : `You still have ${d.valid} ways to order your work — room to choose by mood, energy or which room is free.`} The
            planner picks among these orders using urgency.
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

interface BinomialOut {
  n: number;
  k: number;
  value: number;
  pascal_rows: number[][];
  expansion: { coefficient: number; x_power: number; y_power: number }[];
  row_sum: number;
}

const term = (c: number, a: number, b: number) =>
  `${c === 1 && (a || b) ? "" : c}${a ? `x${a > 1 ? `^${a}` : ""}` : ""}${b ? `y${b > 1 ? `^${b}` : ""}` : ""}`;

export function BinomialDemo() {
  const [n, setN] = useState(5);
  const [k, setK] = useState(2);
  const run = useRun<{ n: number; k: number }, BinomialOut>("/binomial");
  const d = run.data;
  return (
    <Demo id="binomial" concept="Unit III · Binomial coefficients" title="Pascal’s triangle and (x + y)ⁿ" intro="C(n, k) counts the ways to pick k of n — and is the coefficient of xⁿ⁻ᵏyᵏ in (x + y)ⁿ. Each entry of Pascal’s triangle is the sum of the two above it: C(n, k) = C(n−1, k−1) + C(n−1, k).">
      <RunForm onRun={() => run.mutate({ n, k })} busy={run.isPending} label="Compute">
        <div className="grid w-64 grid-cols-2 gap-3">
          <NumberField label="n" value={n} onChange={setN} min={0} max={30} />
          <NumberField label="k" value={k} onChange={setK} min={0} max={30} />
        </div>
      </RunForm>
      <RunError error={run.error} />
      {d && (
        <Output>
          <p className="text-sm">
            <Mono>C({d.n}, {d.k}) = {d.value}</Mono>
          </p>
          <div className="overflow-x-auto">
            <div className="mx-auto w-max space-y-1 py-1">
              {d.pascal_rows.slice(Math.max(0, d.pascal_rows.length - 12)).map((row, ri, arr) => {
                const rowN = d.n - (arr.length - 1 - ri);
                return (
                  <div key={rowN} className="flex justify-center gap-1">
                    {row.map((v, j) => (
                      <span
                        key={j}
                        className={cn(
                          "min-w-9 rounded px-1 py-0.5 text-center font-mono text-[11.5px] tabular-nums",
                          rowN === d.n && j === d.k ? "bg-accent text-white" : rowN === d.n - 1 && (j === d.k || j === d.k - 1) ? "bg-accent/20 text-accent-ink" : "text-ink-muted",
                        )}
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
          {d.n <= 10 && (
            <p className="font-mono text-[12.5px] break-words text-ink-muted">
              (x + y)<sup>{d.n}</sup> = {d.expansion.map((t) => term(t.coefficient, t.x_power, t.y_power)).join(" + ")}
            </p>
          )}
          <Explain>
            Row {d.n} sums to {d.row_sum} = 2<sup>{d.n}</sup>: the number of subsets of an {d.n}-element set (each element is either in or out).
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

interface PigeonOut {
  items: number;
  boxes: number;
  guaranteed: number;
  explanation: string;
}

export function PigeonholeDemo() {
  const workload = useWorkload();
  const [items, setItems] = useState(13);
  const [boxes, setBoxes] = useState(6);
  const run = useRun<{ items: number; boxes: number }, PigeonOut>("/pigeonhole");
  const go = (i = items, b = boxes) => run.mutate({ items: i, boxes: b });
  const w = workload.data;
  const hoursNeeded = w ? Math.ceil(w.totals.horizon_required_hours) : 0;
  const days = w?.totals.horizon_days ?? 14;
  const d = run.data;
  return (
    <Demo
      id="pigeonhole"
      concept="Unit III · Pigeonhole principle"
      title="Overload, guaranteed"
      intro="If more than k·m pigeons go into m holes, some hole gets more than k. Swap in hours and days: if you need H hours over D days, some day must carry at least ⌈H / D⌉ hours — no matter how cleverly you plan. It’s how lockin. proves an overload is real rather than a bad schedule."
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Apply">
        <div className="grid w-72 grid-cols-2 gap-3">
          <NumberField label="Items (pigeons)" value={items} onChange={setItems} min={0} />
          <NumberField label="Boxes (holes)" value={boxes} onChange={setBoxes} min={1} />
        </div>
        <Presets
          items={[
            ...(w && hoursNeeded > 0 ? [{ label: `My next ${days} days: ${hoursNeeded} h over ${days} days`, onClick: () => { setItems(hoursNeeded); setBoxes(days); go(hoursNeeded, days); } }] : []),
            { label: "13 students, 12 months", onClick: () => { setItems(13); setBoxes(12); go(13, 12); } },
            { label: "6 exams, 5 days", onClick: () => { setItems(6); setBoxes(5); go(6, 5); } },
          ]}
        />
      </RunForm>
      <RunError error={run.error} />
      {d && (
        <Output>
          <div className="flex flex-wrap items-end gap-1" aria-hidden>
            {Array.from({ length: Math.min(d.boxes, 31) }, (_, b) => {
              const count = Math.floor(d.items / d.boxes) + (b < d.items % d.boxes ? 1 : 0);
              return (
                <div key={b} className="flex w-7 flex-col-reverse items-center gap-0.5">
                  <div className="h-1 w-full rounded bg-line-strong" />
                  {Array.from({ length: Math.min(count, 12) }, (_, i) => (
                    <div key={i} className={cn("size-2.5 rounded-full", count === d.guaranteed ? "bg-accent" : "bg-ink-faint/60")} />
                  ))}
                </div>
              );
            })}
          </div>
          <p className="text-sm">
            Some box holds at least <span className="font-semibold tabular-nums">{d.guaranteed}</span>.
          </p>
          <Explain>
            {d.explanation}
            {w && d.items === hoursNeeded && d.boxes === days && (
              <span className="mt-2 block">
                For you: even spread perfectly, some day in the next {days} days needs at least {formatHours(d.guaranteed)} of study
                {` Your availability averages ${formatHours(w.totals.weekly_capacity_hours / 7)} a day across the week.`}
              </span>
            )}
          </Explain>
          {w && d.items === hoursNeeded && d.boxes === days && <Badge tone={w.totals.level === "overloaded" ? "danger" : "neutral"}>Workload: {w.totals.level}</Badge>}
        </Output>
      )}
    </Demo>
  );
}

export function UnitCounting() {
  return (
    <div className="space-y-16">
      <CountingDemo />
      <OrderingsDemo />
      <BinomialDemo />
      <PigeonholeDemo />
    </div>
  );
}
