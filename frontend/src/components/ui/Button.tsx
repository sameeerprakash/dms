import type { ComponentPropsWithRef } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16)] hover:bg-accent-hover",
  secondary: "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-hover",
  ghost: "text-ink-muted hover:bg-hover/80 hover:text-ink",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-[13px] gap-1.5",
  md: "h-9 px-4 text-sm gap-2",
};

const BASE =
  "pressable inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-full font-medium " +
  "disabled:pointer-events-none disabled:opacity-40";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and marks it busy. */
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon: Icon,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      {...rest}
    >
      {loading ? (
        <Spinner className="size-3.5" />
      ) : (
        Icon && <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
      )}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "children"> {
  icon: LucideIcon;
  /** Required: becomes the accessible name and the tooltip. */
  label: string;
  size?: ButtonSize;
  variant?: Exclude<ButtonVariant, "primary">;
}

export function IconButton({
  icon: Icon,
  label,
  size = "md",
  variant = "ghost",
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        BASE,
        VARIANTS[variant],
        size === "sm" ? "size-7" : "size-9",
        className,
      )}
      {...rest}
    >
      <Icon className={size === "sm" ? "size-3.5" : "size-4"} strokeWidth={1.75} aria-hidden />
    </button>
  );
}
