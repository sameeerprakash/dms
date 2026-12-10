import { useCallback, useEffect, useState } from "react";
import { getHealth, type Health } from "@/lib/api";
import { cn } from "@/lib/cn";

type State =
  | { kind: "loading" }
  | { kind: "ready"; health: Health }
  | { kind: "error"; message: string };

const POLL_MS = 15_000;

/** Shows whether the backend and its database are reachable. `compact` = dot only (collapsed rail). */
export function ServerStatus({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  const check = useCallback(async () => {
    try {
      setState({ kind: "ready", health: await getHealth() });
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Unreachable" });
    }
  }, []);

  useEffect(() => {
    void check();
    const id = window.setInterval(() => void check(), POLL_MS);
    return () => window.clearInterval(id);
  }, [check]);

  const ok = state.kind === "ready" && state.health.status === "ok";
  const label =
    state.kind === "loading"
      ? "Connecting…"
      : state.kind === "error"
        ? "Server offline"
        : ok
          ? "Synced"
          : "Database unavailable";
  const detail =
    state.kind === "error"
      ? state.message
      : state.kind === "ready"
        ? `API v${state.health.version} · database ${state.health.database}`
        : undefined;

  return (
    <div role="status" aria-live="polite" title={detail} className="flex items-center gap-2 text-[11px] text-ink-faint">
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", state.kind === "loading" ? "bg-ink-faint" : ok ? "bg-ok" : "bg-danger")}
      />
      <span className={cn("truncate", compact && "sr-only")}>{label}</span>
    </div>
  );
}
