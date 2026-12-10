/** Empty, error and loading states, plus small display primitives. */
import { useId, type ReactNode } from "react";
import { CircleAlert, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        "animate-rise-in",
        compact ? "px-4 py-8" : "rounded-card bg-surface/60 px-6 py-16",
        className,
      )}
    >
      {Icon && (
        <span className="mb-4 grid size-11 place-items-center rounded-full bg-raised text-ink-muted">
          <Icon className="size-[18px]" strokeWidth={1.6} aria-hidden />
        </span>
      )}
      <p className="text-[15px] font-semibold tracking-tight text-ink">{title}</p>
      {description && <div className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-muted">{description}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  compact,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  return (
    <div role="alert">
      <EmptyState
        icon={CircleAlert}
        title={title}
        description={message}
        compact={compact}
        action={
          onRetry && (
            <Button size="sm" icon={RotateCw} onClick={onRetry}>
              Try again
            </Button>
          )
        }
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton-shimmer animate-shimmer rounded-xl", className)} />;
}

export type BadgeTone = "neutral" | "accent" | "ok" | "warn" | "danger";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-ink/[0.06] text-ink-muted",
  accent: "bg-now/[0.14] text-accent-ink",
  ok: "bg-ok/[0.13] text-ok",
  warn: "bg-warn/[0.13] text-warn",
  danger: "bg-danger/[0.14] text-danger",
};

export function Badge({ tone = "neutral", children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-[11.5px] font-medium whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Progress({
  value,
  label,
  tone = "accent",
  className,
}: {
  /** 0–1 */
  value: number;
  label: string;
  tone?: "accent" | "ok" | "warn" | "danger";
  className?: string;
}) {
  const clamped = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), 1);
  const fills = { accent: "bg-now", ok: "bg-ok", warn: "bg-warn", danger: "bg-danger" };
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn("h-1.5 overflow-hidden rounded-full bg-ink/[0.07]", className)}
    >
      <div
        className={cn("h-full origin-left animate-grow-x rounded-full transition-[width] duration-700 ease-[var(--ease-out)]", fills[tone])}
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  );
}

/**
 * Titled section. The heading sits on the canvas; the content sits in a grouped well
 * (no border), the way grouped lists look on Apple platforms. `plain` drops the well.
 */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  plain = false,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  plain?: boolean;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={title ? titleId : undefined} className={cn("min-w-0 animate-rise-in", className)}>
      {title && (
        <header className="mb-3 flex items-end justify-between gap-4 px-1">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cn(!plain && "rounded-card bg-surface", bodyClassName ?? (plain ? undefined : "p-5"))}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  hintTone = "muted",
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  hintTone?: "muted" | "danger" | "ok";
  children?: ReactNode;
}) {
  const hintColor = { muted: "text-ink-faint", danger: "text-danger", ok: "text-ok" }[hintTone];
  return (
    <div className="min-w-0 animate-rise-in px-1 py-1">
      <p className="text-display text-[30px] font-semibold tabular-nums">{value}</p>
      <p className="mt-1.5 text-[13px] text-ink-muted">{label}</p>
      {hint && <p className={cn("mt-0.5 text-xs", hintColor)}>{hint}</p>}
      {children}
    </div>
  );
}
