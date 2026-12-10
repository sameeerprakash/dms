import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Content column with the app's responsive gutters. Each page eases in as it mounts. */
export function Page({ children, width = "default", className }: { children: ReactNode; width?: "default" | "wide"; className?: string }) {
  return (
    <div
      className={cn(
        "mx-auto w-full animate-rise-in px-5 pt-7 pb-24 sm:px-8 lg:px-12 lg:pt-12",
        width === "wide" ? "max-w-[1400px]" : "max-w-[1120px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Large title, Apple style: the title carries the page; the line under it is quiet. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-5 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-display text-[30px] font-bold sm:text-[34px]">{title}</h1>
        {description && <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
