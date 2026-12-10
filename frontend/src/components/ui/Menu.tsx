import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, MoreHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./Button";

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: LucideIcon;
  danger?: boolean;
  disabled?: boolean;
  /** For choice menus (e.g. sort order): shows a check and uses menuitemradio. */
  selected?: boolean;
}

export interface MenuProps {
  /** Accessible name of the trigger. */
  label: string;
  items: MenuItem[];
  /** Text trigger; omit for an icon-only "more" trigger. */
  buttonText?: string;
  icon?: LucideIcon;
  align?: "start" | "end";
  size?: "sm" | "md";
}

/** Dropdown action menu with full keyboard support (arrows, Home/End, Escape, Tab). */
export function Menu({ label, items, buttonText, icon, align = "end", size = "md" }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const isChoice = items.some((item) => item.selected !== undefined);

  const enabledIndexes = items.flatMap((item, i) => (item.disabled ? [] : [i]));

  const openAt = (index: number) => {
    setActive(index);
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (open) itemRefs.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const move = (direction: 1 | -1) => {
    if (enabledIndexes.length === 0) return;
    const position = enabledIndexes.indexOf(active);
    const next = (position + direction + enabledIndexes.length) % enabledIndexes.length;
    setActive(enabledIndexes[next]!);
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Home":
        event.preventDefault();
        setActive(enabledIndexes[0] ?? 0);
        break;
      case "End":
        event.preventDefault();
        setActive(enabledIndexes[enabledIndexes.length - 1] ?? 0);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openAt(event.key === "ArrowDown" ? (enabledIndexes[0] ?? 0) : (enabledIndexes.at(-1) ?? 0));
    }
  };

  const select = (item: MenuItem) => {
    close();
    item.onSelect();
  };

  const triggerProps = {
    ref: triggerRef,
    "aria-haspopup": "menu" as const,
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
    onClick: () => (open ? close(false) : openAt(enabledIndexes[0] ?? 0)),
    onKeyDown: onTriggerKeyDown,
  };

  return (
    <div ref={rootRef} className="relative inline-block">
      {buttonText ? (
        <Button {...triggerProps} size={size} icon={icon} aria-label={label === buttonText ? undefined : label}>
          {buttonText}
        </Button>
      ) : (
        <IconButton {...triggerProps} icon={icon ?? MoreHorizontal} label={label} size={size} />
      )}

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={cn(
            "absolute top-full z-40 mt-1.5 min-w-48 animate-pop-in rounded-[14px] bg-raised/95 p-1.5 shadow-pop ring-1 ring-ink/[0.06] backdrop-blur-xl",
            align === "end" ? "right-0 origin-top-right" : "left-0 origin-top-left",
          )}
        >
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role={isChoice ? "menuitemradio" : "menuitem"}
                aria-checked={isChoice ? Boolean(item.selected) : undefined}
                tabIndex={i === active ? 0 : -1}
                disabled={item.disabled}
                onClick={() => select(item)}
                onMouseEnter={() => !item.disabled && setActive(i)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-sm outline-none transition-colors duration-150",
                  "focus:bg-hover disabled:opacity-40",
                  item.danger ? "text-danger" : "text-ink",
                )}
              >
                {isChoice ? (
                  <Check
                    className={cn("size-3.5", item.selected ? "text-accent" : "invisible")}
                    strokeWidth={2.25}
                    aria-hidden
                  />
                ) : (
                  Icon && <Icon className="size-4 text-ink-muted" strokeWidth={1.75} aria-hidden />
                )}
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
