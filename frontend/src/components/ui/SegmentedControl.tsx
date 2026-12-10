import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Small exclusive toggle (e.g. Day / Week). Arrow keys move the selection, like native radios.
 * One thumb slides between segments, so the change reads as movement rather than a repaint.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = "md",
}: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const selectedIndex = options.findIndex((o) => o.value === value);

  useLayoutEffect(() => {
    const el = refs.current[selectedIndex];
    if (!el) return;
    const measure = () => setThumb({ x: el.offsetLeft, w: el.offsetWidth });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [selectedIndex, options.length]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className="relative inline-flex rounded-full bg-ink/[0.06] p-[3px]">
      {thumb && (
        <span
          aria-hidden
          className="absolute top-[3px] bottom-[3px] left-0 rounded-full bg-thumb shadow-[0_1px_3px_rgb(0_0_0/0.14),0_0_0_0.5px_rgb(0_0_0/0.06)] transition-[transform,width] duration-[420ms] ease-[var(--ease-sheet)]"
          style={{ width: thumb.w, transform: `translateX(${thumb.x - 3}px)`, marginLeft: 3 }}
        />
      )}
      {options.map((option, i) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative z-[1] rounded-full font-medium whitespace-nowrap transition-colors duration-300",
              size === "sm" ? "h-6 px-3 text-xs" : "h-7 px-3.5 text-[13px]",
              selected ? "text-ink" : "text-ink-faint hover:text-ink-muted",
              !thumb && selected && "bg-hover",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
