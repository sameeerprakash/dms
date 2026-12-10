import { useState } from "react";

import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui";
import { BoolCell, Demo, Explain, Loading, Mono, NumberField, Output, Presets, RunError, RunForm, TextField, useLabData, useRun } from "./common";

interface TruthTableOut {
  formula: string;
  variables: string[];
  columns: string[];
  rows: { values: boolean[]; results: boolean[] }[];
  classification: "tautology" | "contradiction" | "contingency";
  satisfying_rows: number;
  dnf: string;
  cnf: string;
}

const CLASS_TEXT = {
  tautology: "True in every row: a tautology. It holds no matter what — that’s what makes it a valid rule of reasoning.",
  contradiction: "False in every row: a contradiction. These conditions can never all hold at once.",
  contingency: "True in some rows and false in others: a contingency. Whether it holds depends on the facts.",
};

export function TruthTableDemo() {
  const [formula, setFormula] = useState("(p → q) ∧ p → q");
  const run = useRun<{ formula: string }, TruthTableOut>("/logic/truth-table");
  const go = (f = formula) => run.mutate({ formula: f });
  const presets = [
    { label: "Modus ponens", f: "(p → q) ∧ p → q" },
    { label: "Eligible to start", f: "(r ∧ s) → e" },
    { label: "De Morgan", f: "¬(p ∧ q) ↔ (¬p ∨ ¬q)" },
    { label: "Exclusive slots", f: "(a ⊕ b) ∧ ¬(a ∧ b)" },
    { label: "Contradiction", f: "p ∧ ¬p" },
  ];
  const t = run.data;

  return (
    <Demo
      id="truth-table"
      concept="Unit I · Propositional logic"
      title="Truth-table generator"
      intro={
        <>
          Type any formula. lockin. parses it, evaluates every combination of truth values, and shows each sub-formula as its own column. Use{" "}
          <Mono>¬ ! ~</Mono> not, <Mono>∧ &amp;</Mono> and, <Mono>∨ |</Mono> or, <Mono>⊕ ^</Mono> xor, <Mono>→ -&gt;</Mono> implies, <Mono>↔ &lt;-&gt;</Mono> iff. A scheduling
          rule like “a task is eligible (<Mono>e</Mono>) if its prerequisites are done (<Mono>r</Mono>) and it has a slot (<Mono>s</Mono>)” is the formula <Mono>(r ∧ s) → e</Mono>.
        </>
      }
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Build table">
        <TextField label="Formula" value={formula} onChange={setFormula} mono />
        <Presets items={presets.map((p) => ({ label: p.label, onClick: () => { setFormula(p.f); go(p.f); } }))} />
      </RunForm>
      <RunError error={run.error} />
      {t && (
        <Output>
          <div className="flex flex-wrap items-center gap-2">
            <Mono>{t.formula}</Mono>
            <Badge tone={t.classification === "tautology" ? "ok" : t.classification === "contradiction" ? "danger" : "accent"}>{t.classification}</Badge>
            <span className="text-xs text-ink-faint">
              {t.satisfying_rows} of {t.rows.length} rows true
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="border-collapse font-mono text-[12.5px]">
              <thead>
                <tr>
                  {t.variables.map((v) => (
                    <th key={v} className="border-b border-line px-3 py-1.5 text-center font-medium text-ink-muted">{v}</th>
                  ))}
                  {t.columns.map((c, i) => (
                    <th key={c} className={cn("border-b border-line px-3 py-1.5 text-center font-medium whitespace-nowrap", i === t.columns.length - 1 ? "border-l text-accent-ink" : "text-ink-faint")}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, r) => (
                  <tr key={r} className={row.results[row.results.length - 1] ? "bg-ok/[0.04]" : undefined}>
                    {row.values.map((v, i) => (
                      <td key={i} className="px-3 py-1 text-center"><BoolCell value={v} /></td>
                    ))}
                    {row.results.map((v, i) => (
                      <td key={i} className={cn("px-3 py-1 text-center", i === row.results.length - 1 && "border-l border-line")}><BoolCell value={v} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Explain>
            {CLASS_TEXT[t.classification]}
            <span className="mt-2 block">
              Read straight off the table — <span className="text-ink">DNF</span> (OR of the true rows): <Mono className="break-all">{t.dnf}</Mono>
            </span>
            <span className="mt-1 block">
              <span className="text-ink">CNF</span> (AND that rules out each false row): <Mono className="break-all">{t.cnf}</Mono>
            </span>
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

interface EquivOut {
  equivalent: boolean;
  left: string;
  right: string;
  counterexample: Record<string, boolean> | null;
}

export function ImplicationDemo() {
  const [left, setLeft] = useState("p → q");
  const [right, setRight] = useState("¬q → ¬p");
  const run = useRun<{ left: string; right: string }, EquivOut>("/logic/equivalence");
  const go = (l = left, r = right) => run.mutate({ left: l, right: r });
  const forms = [
    { label: "Contrapositive", r: "¬q → ¬p" },
    { label: "Converse", r: "q → p" },
    { label: "Inverse", r: "¬p → ¬q" },
    { label: "As a disjunction", r: "¬p ∨ q" },
  ];
  const d = run.data;
  return (
    <Demo
      id="implication"
      concept="Unit I · Implication"
      title="Implication and its relatives"
      intro={
        <>
          Take <Mono>p</Mono> = “the lab is submitted” and <Mono>q</Mono> = “the lab record can be written”. The rule <Mono>p → q</Mono> has three relatives. Only the
          contrapositive says the same thing; the converse and inverse are common reasoning mistakes. Compare any two formulas to check equivalence row by row.
        </>
      }
    >
      <RunForm onRun={() => go()} busy={run.isPending} label="Compare">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="First formula" value={left} onChange={setLeft} mono />
          <TextField label="Second formula" value={right} onChange={setRight} mono />
        </div>
        <Presets items={forms.map((f) => ({ label: f.label, onClick: () => { setLeft("p → q"); setRight(f.r); go("p → q", f.r); } }))} />
      </RunForm>
      <RunError error={run.error} />
      {d && (
        <Output>
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <Mono>{d.left}</Mono>
            <span className={d.equivalent ? "text-ok" : "text-danger"}>{d.equivalent ? "≡" : "≢"}</span>
            <Mono>{d.right}</Mono>
            <Badge tone={d.equivalent ? "ok" : "danger"}>{d.equivalent ? "Equivalent" : "Not equivalent"}</Badge>
          </p>
          <Explain>
            {d.equivalent ? (
              "They agree on every row of the truth table, so either can replace the other in any argument."
            ) : (
              <>
                They disagree when{" "}
                {Object.entries(d.counterexample ?? {}).map(([k, v], i) => (
                  <span key={k}>
                    {i > 0 && ", "}
                    <Mono>{k} = {v ? "T" : "F"}</Mono>
                  </span>
                ))}
                : one formula is true there and the other is false. One counterexample is enough to show two statements differ.
              </>
            )}
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

interface PredicatesOut {
  within_days: number;
  domain_size: number;
  rows: { id: number; title: string; R: boolean; D: boolean; H: boolean; schedule_now: boolean }[];
  statements: { text: string; reading: string; value: boolean; witness?: string | null; counterexample?: string | null }[];
}

export function PredicatesDemo() {
  const [days, setDays] = useState(7);
  const [asked, setAsked] = useState(7);
  const data = useLabData<PredicatesOut>(`/my/predicates?within_days=${asked}`);
  const valid = Number.isInteger(days) && days >= 1 && days <= 60;
  return (
    <Demo
      id="predicates"
      concept="Unit I · Predicates and quantifiers"
      title="Deadline predicates over your tasks"
      intro={
        <>
          The domain is your open tasks. <Mono>R(x)</Mono>: every prerequisite of x is done (x is <em>eligible</em>). <Mono>D(x)</Mono>: x is due within N days.{" "}
          <Mono>H(x)</Mono>: x has high priority. The planner’s scheduling constraint is that only tasks with <Mono>R(x)</Mono> may get a session, and quantified
          statements like <Mono>∀x (D(x) → R(x))</Mono> tell you whether something urgent is stuck.
        </>
      }
    >
      <RunForm onRun={() => valid && setAsked(days)} busy={data.isFetching} label="Evaluate">
        <div className="w-40">
          <NumberField label="N (days)" value={days} onChange={setDays} min={1} max={60} />
        </div>
        {!valid && <p className="text-xs text-danger">Use 1–60 days.</p>}
      </RunForm>
      {data.isPending ? (
        <Loading />
      ) : data.error ? (
        <RunError error={data.error} />
      ) : data.data.domain_size === 0 ? (
        <Explain>You have no open tasks, so every ∀ statement is vacuously true and every ∃ statement is false. Add tasks to make this interesting.</Explain>
      ) : (
        <Output>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs text-ink-faint">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">x</th>
                  <th className="px-2 text-center font-medium">R(x)</th>
                  <th className="px-2 text-center font-medium">D(x)</th>
                  <th className="px-2 text-center font-medium">H(x)</th>
                  <th className="px-2 text-center font-medium">R ∧ (D ∨ H)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {data.data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-[260px] truncate py-1.5 pr-3">{r.title}</td>
                    <td className="text-center font-mono"><BoolCell value={r.R} /></td>
                    <td className="text-center font-mono"><BoolCell value={r.D} /></td>
                    <td className="text-center font-mono"><BoolCell value={r.H} /></td>
                    <td className="text-center font-mono"><BoolCell value={r.schedule_now} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2">
            {data.data.statements.map((s) => (
              <li key={s.text} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <Mono>{s.text}</Mono>
                <Badge tone={s.value ? "ok" : "neutral"}>{s.value ? "true" : "false"}</Badge>
                <span className="text-ink-muted">{s.reading}</span>
                {s.witness && s.value && <span className="text-xs text-ink-faint">witness: “{s.witness}”</span>}
                {s.counterexample && !s.value && <span className="text-xs text-ink-faint">counterexample: “{s.counterexample}”</span>}
              </li>
            ))}
          </ul>
          <Explain>
            A <span className="text-ink">∀</span> claim needs only one counterexample to fail; an <span className="text-ink">∃</span> claim needs only one witness to hold.
            Notice <Mono>¬∀x (D(x) → R(x))</Mono> ≡ <Mono>∃x (D(x) ∧ ¬R(x))</Mono> — the two lines always have opposite truth values.
          </Explain>
        </Output>
      )}
    </Demo>
  );
}

export function UnitLogic() {
  return (
    <div className="space-y-16">
      <TruthTableDemo />
      <ImplicationDemo />
      <PredicatesDemo />
    </div>
  );
}

