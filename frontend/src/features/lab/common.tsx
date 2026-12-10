import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { errorMessage, http } from "@/lib/api";
import { cn } from "@/lib/cn";
import { Button, Spinner } from "@/components/ui";

// ---------- running a demo ----------

/** POST to a DMS Lab endpoint; keeps the latest result and error for display. */
export function useRun<TIn, TOut>(path: string) {
  return useMutation<TOut, Error, TIn>({ mutationFn: (input) => http.post<TOut>(`/dms${path}`, input) });
}

export function useLabData<T>(path: string, enabled = true) {
  return useQuery({ queryKey: ["lab", path], queryFn: () => http.get<T>(`/dms${path}`), enabled });
}

// ---------- layout ----------

export function Demo({
  id,
  title,
  concept,
  intro,
  children,
}: {
  id: string;
  title: string;
  concept: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 animate-rise-in">
      <header className="mb-4 px-1">
        <h2 id={`${id}-title`} className="text-display text-[24px] font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-[13px] text-ink-faint">{concept}</p>
        <div className="mt-3 max-w-[68ch] text-[14.5px] leading-relaxed text-ink-muted">{intro}</div>
      </header>
      <div className="space-y-6 rounded-card bg-surface p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** Input form + Run button. */
export function RunForm({ onRun, busy, children, label = "Run", extra }: { onRun: () => void; busy?: boolean; children: ReactNode; label?: string; extra?: ReactNode }) {
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onRun();
      }}
      className="space-y-3"
      noValidate
    >
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" size="sm" icon={Play} loading={busy}>
          {label}
        </Button>
        {extra}
      </div>
    </form>
  );
}

export function Presets({ items }: { items: { label: string; onClick: () => void }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-ink-faint">Try:</span>
      {items.map((p) => (
        <button key={p.label} type="button" onClick={p.onClick} className="pressable rounded-full bg-ink/[0.05] px-3 py-1 text-xs text-ink-muted hover:bg-ink/[0.09] hover:text-ink">
          {p.label}
        </button>
      ))}
    </div>
  );
}

export function RunError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="animate-rise-in rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
      {errorMessage(error)}
    </p>
  );
}

export function Output({ children, title = "Result" }: { children: ReactNode; title?: string }) {
  return (
    <div className="animate-rise-in space-y-4 border-t border-ink/[0.06] pt-6" aria-live="polite">
      <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
      {children}
    </div>
  );
}

export function Explain({ children }: { children: ReactNode }) {
  return <div className="rounded-[14px] bg-ink/[0.035] px-4 py-3.5 text-sm leading-relaxed text-ink-muted">{children}</div>;
}

export function Loading() {
  return (
    <div className="py-4 text-ink-faint">
      <Spinner label="Loading your data" />
    </div>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <code className={cn("rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] text-ink", className)}>{children}</code>;
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  mono,
  rows,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  mono?: boolean;
  rows?: number;
  placeholder?: string;
}) {
  const [id] = useState(() => `f-${Math.random().toString(36).slice(2)}`);
  const cls = cn(
    "w-full rounded-[10px] border border-line bg-ink/[0.035] px-3 text-sm text-ink placeholder:text-ink-faint transition-[border-color,box-shadow] duration-200 hover:border-line-strong focus:border-now/70 focus:ring-4 focus:ring-now/15 focus:outline-none",
    mono && "font-mono text-[13px]",
  );
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-muted">
        {label}
      </label>
      {rows ? (
        <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cn(cls, "resize-y py-2")} />
      ) : (
        <input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={cn(cls, "h-9")} />
      )}
      {hint && <p className="text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}

export function NumberField({ label, value, onChange, min, max }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const [id] = useState(() => `n-${Math.random().toString(36).slice(2)}`);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        type="number"
        value={Number.isNaN(value) ? "" : value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        className="h-9 w-full rounded-[10px] border border-line bg-ink/[0.035] px-3 text-sm tabular-nums transition-[border-color,box-shadow] duration-200 hover:border-line-strong focus:border-now/70 focus:ring-4 focus:ring-now/15 focus:outline-none"
      />
    </div>
  );
}

// ---------- parsing ----------

export const parseList = (text: string) =>
  [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];

/** "(a,b) (b,c)" or "a b, b c" or "a-b; b-c" → [["a","b"],["b","c"]] */
export function parsePairs(text: string): [string, string][] {
  const pairs: [string, string][] = [];
  const re = /\(?\s*([^\s(),;>-]+)\s*(?:,|\s|->|-|>)\s*([^\s(),;>-]+)\s*\)?/g;
  for (const m of text.matchAll(re)) pairs.push([m[1]!, m[2]!]);
  return pairs;
}

/** One edge per line or comma: "A-B", "A-B 4", "A>B 2" → [u, v, weight] */
export function parseEdges(text: string): [string, string, number][] {
  return text
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([^\s>-]+)\s*(?:->|-|>)\s*([^\s>-]+)(?:\s+(-?\d+(?:\.\d+)?))?$/);
      if (!m) throw new Error(`Couldn’t read the edge “${part}”. Use the form A-B or A-B 3.`);
      return [m[1]!, m[2]!, m[3] ? Number(m[3]) : 1] as [string, string, number];
    });
}

// ---------- visualisations ----------

export const PALETTE = [
  "var(--color-subject-1)",
  "var(--color-subject-2)",
  "var(--color-subject-3)",
  "var(--color-subject-4)",
  "var(--color-subject-5)",
  "var(--color-subject-6)",
  "var(--color-subject-7)",
  "var(--color-subject-8)",
];

export interface GraphViewProps {
  vertices: string[];
  edges: [string, string, number?][];
  directed?: boolean;
  colors?: Record<string, number>;
  highlightEdges?: Set<string>;
  highlightVertices?: Set<string>;
  labels?: Record<string, string>;
  showWeights?: boolean;
  /** Optional fixed positions (0–1) instead of the circle layout. */
  positions?: Record<string, { x: number; y: number }>;
  height?: number;
  ariaLabel: string;
}

export const edgeKey = (u: string, v: string, directed: boolean) => (directed || u < v ? `${u}→${v}` : `${v}→${u}`);

/** Small dependency-free SVG graph drawing: circle layout, arrows for directed graphs. */
export function GraphView({ vertices, edges, directed = false, colors, highlightEdges, highlightVertices, labels, showWeights, positions, height = 280, ariaLabel }: GraphViewProps) {
  const W = 520;
  const H = height;
  const R = 17;
  const n = vertices.length;
  const pos: Record<string, { x: number; y: number }> = {};
  vertices.forEach((v, i) => {
    if (positions?.[v]) pos[v] = { x: 40 + positions[v]!.x * (W - 80), y: 30 + positions[v]!.y * (H - 60) };
    else {
      const angle = (2 * Math.PI * i) / Math.max(n, 1) - Math.PI / 2;
      const rx = W / 2 - 50;
      const ry = H / 2 - 36;
      pos[v] = n === 1 ? { x: W / 2, y: H / 2 } : { x: W / 2 + rx * Math.cos(angle), y: H / 2 + ry * Math.sin(angle) };
    }
  });
  const seen = new Map<string, number>();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-[14px] bg-canvas/70" role="img" aria-label={ariaLabel} style={{ maxHeight: H }}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--color-line-strong)" />
        </marker>
        <marker id="arrow-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--color-accent)" />
        </marker>
      </defs>
      {edges.map(([u, v, w], i) => {
        const a = pos[u];
        const b = pos[v];
        if (!a || !b) return null;
        const key = edgeKey(u, v, directed);
        const hi = highlightEdges?.has(key);
        const pairKey = [u, v].sort().join("|");
        const k = seen.get(pairKey) ?? 0;
        seen.set(pairKey, k + 1);
        if (u === v) {
          return <circle key={i} cx={a.x} cy={a.y - R - 8} r={9} fill="none" stroke={hi ? "var(--color-accent)" : "var(--color-line-strong)"} strokeWidth={1.5} />;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const sx = a.x + ux * R;
        const sy = a.y + uy * R;
        const ex = b.x - ux * (R + (directed ? 3 : 0));
        const ey = b.y - uy * (R + (directed ? 3 : 0));
        // parallel edges and two-way arcs bend so both stay visible
        const bend = k * 26 * (k % 2 ? 1 : -1) + (directed && edges.some(([p, q]) => p === v && q === u) ? 18 : 0);
        const mx = (sx + ex) / 2 - uy * bend;
        const my = (sy + ey) / 2 + ux * bend;
        return (
          <g key={i}>
            <path
              d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`}
              fill="none"
              stroke={hi ? "var(--color-accent)" : "var(--color-line-strong)"}
              strokeWidth={hi ? 2.5 : 1.5}
              markerEnd={directed ? `url(#${hi ? "arrow-hi" : "arrow"})` : undefined}
            />
            {showWeights && w !== undefined && (
              <text x={mx} y={my - 4} textAnchor="middle" className="fill-ink-muted text-[11px] tabular-nums">
                {w}
              </text>
            )}
          </g>
        );
      })}
      {vertices.map((v) => {
        const p = pos[v]!;
        const c = colors?.[v];
        const hi = highlightVertices?.has(v);
        return (
          <g key={v}>
            <circle cx={p.x} cy={p.y} r={R} fill={c !== undefined ? PALETTE[c % PALETTE.length] : "var(--color-raised)"} fillOpacity={c !== undefined ? 0.85 : 1} stroke={hi ? "var(--color-accent)" : "var(--color-line-strong)"} strokeWidth={hi ? 2.5 : 1.25} />
            <text x={p.x} y={p.y + 4} textAnchor="middle" className={cn("text-[11px] font-medium", c !== undefined ? "fill-canvas" : "fill-ink")}>
              {v.length > 4 ? v.slice(0, 4) : v}
            </text>
            {labels?.[v] && (
              <text x={p.x} y={p.y + R + 13} textAnchor="middle" className="fill-ink-faint text-[10px]">
                {labels[v]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function Matrix({ rows, cols, data, highlight, caption }: { rows: string[]; cols: string[]; data: (number | string)[][]; highlight?: (r: number, c: number) => boolean; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="border-collapse font-mono text-[12.5px]">
        {caption && <caption className="mb-1.5 text-left font-sans text-xs text-ink-faint">{caption}</caption>}
        <thead>
          <tr>
            <th />
            {cols.map((c) => (
              <th key={c} className="px-2 py-1 text-center font-medium text-ink-faint">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, r) => (
            <tr key={rows[r]}>
              <th className="pr-2 text-right font-medium text-ink-faint">{rows[r]}</th>
              {row.map((cell, c) => (
                <td
                  key={c}
                  className={cn(
                    "h-7 min-w-7 border border-ink/[0.06] px-2 text-center tabular-nums transition-colors duration-300",
                    cell === 0 || cell === "0" ? "text-ink-faint/60" : "text-ink",
                    highlight?.(r, c) && "bg-accent/20 text-accent-ink",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BoolCell({ value }: { value: boolean }) {
  return <span className={value ? "font-medium text-ok" : "text-ink-faint"}>{value ? "T" : "F"}</span>;
}

export function Facts({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-[14px] bg-ink/[0.035] px-4 py-3">
          <dt className="text-[11px] text-ink-faint">{i.label}</dt>
          <dd className="mt-0.5 text-sm font-medium tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
