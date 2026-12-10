import { cn } from "@/lib/cn";

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Keep the label for assistive tech only (e.g. a task completion circle). */
  hideLabel?: boolean;
  shape?: "square" | "round";
  disabled?: boolean;
  className?: string;
}

/** The tick draws itself in as the box fills, so completing something feels like a stroke of the pen. */
export function Checkbox({ checked, onChange, label, hideLabel = false, shape = "square", disabled, className }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={hideLabel ? label : undefined}
      title={hideLabel ? label : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("group inline-flex items-center gap-2.5 text-sm text-ink disabled:opacity-40", hideLabel && "rounded-full", className)}
    >
      <span
        aria-hidden
        className={cn(
          "pressable grid shrink-0 place-items-center",
          shape === "round" ? "size-[20px] rounded-full" : "size-[18px] rounded-[6px]",
          checked
            ? shape === "round"
              ? "bg-ok text-on-solid shadow-[0_0_0_1.5px_var(--color-ok)]"
              : "bg-accent text-white shadow-[0_0_0_1.5px_var(--color-accent)]"
            : "text-transparent shadow-[inset_0_0_0_1.5px_var(--color-line-strong)] group-hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-faint)]",
        )}
      >
        <svg viewBox="0 0 12 12" className="size-3" fill="none">
          <path
            key={checked ? "on" : "off"}
            d="M2.5 6.3 4.9 8.6 9.5 3.6"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={24}
            className={checked ? "animate-draw" : undefined}
          />
        </svg>
      </span>
      {!hideLabel && <span>{label}</span>}
    </button>
  );
}
