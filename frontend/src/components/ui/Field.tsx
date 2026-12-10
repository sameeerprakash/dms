import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

interface FieldChrome {
  label?: string;
  hint?: string;
  error?: string;
  /** Visually hide the label but keep it for screen readers. */
  hideLabel?: boolean;
}

const CONTROL =
  "w-full rounded-[10px] border bg-ink/[0.035] text-sm text-ink placeholder:text-ink-faint " +
  "transition-[border-color,box-shadow,background-color] duration-200 ease-[var(--ease-out)] hover:border-line-strong " +
  "focus:border-now/70 focus:bg-ink/[0.05] focus:outline-none focus:ring-4 focus:ring-now/15 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

function controlClass(error: string | undefined, extra?: string) {
  return cn(CONTROL, error ? "border-danger/70" : "border-line", extra);
}

/** Label + control + hint/error, wired together with ids for assistive tech. */
function Field({
  id,
  label,
  hint,
  error,
  hideLabel,
  required,
  children,
}: FieldChrome & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className={cn("block px-0.5 text-[13px] font-medium text-ink-muted", hideLabel && "sr-only")}>
          {label}
          {required && <span className="ml-0.5 text-ink-faint" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="animate-rise-in px-0.5 text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="px-0.5 text-xs text-ink-faint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, { error, hint }: FieldChrome) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export type InputProps = ComponentPropsWithRef<"input"> & FieldChrome;

export function Input({ label, hint, error, hideLabel, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field id={fieldId} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, { error, hint })}
        className={controlClass(error, cn("h-9 px-3", className))}
        {...rest}
      />
    </Field>
  );
}

export type TextareaProps = ComponentPropsWithRef<"textarea"> & FieldChrome;

export function Textarea({ label, hint, error, hideLabel, id, className, rows = 3, ...rest }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field id={fieldId} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, { error, hint })}
        className={controlClass(error, cn("resize-y px-3 py-2 leading-relaxed", className))}
        {...rest}
      />
    </Field>
  );
}

export type SelectProps = ComponentPropsWithRef<"select"> & FieldChrome;

/** Native select (best keyboard + mobile support) with lockin. styling. */
export function Select({ label, hint, error, hideLabel, id, className, children, ...rest }: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <Field id={fieldId} label={label} hint={hint} error={error} hideLabel={hideLabel} required={rest.required}>
      <div className="relative">
        <select
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, { error, hint })}
          className={controlClass(error, cn("h-9 appearance-none pr-9 pl-3", className))}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-faint"
          strokeWidth={1.75}
          aria-hidden
        />
      </div>
    </Field>
  );
}
