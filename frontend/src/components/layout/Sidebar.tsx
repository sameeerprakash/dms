import { useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { PanelLeftClose, PanelLeftOpen, User } from "lucide-react";
import { NAV_ITEMS } from "@/app/navigation";
import { cn } from "@/lib/cn";
import { formatShortDate, initials } from "@/lib/format";
import type { ProfileSummary } from "@/types/domain";
import { IconButton } from "@/components/ui";
import { ServerStatus } from "./ServerStatus";

export interface SidebarProps {
  /** Icon rail instead of full width (desktop/tablet only). */
  collapsed: boolean;
  onToggleCollapse?: () => void;
  /** Called after a link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
  profile: ProfileSummary | null;
}

/** Hover/focus label for the collapsed rail. */
function RailTip({ show, children }: { show: boolean; children: string }) {
  if (!show) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-x-1 -translate-y-1/2 rounded-lg bg-raised px-2.5 py-1.5",
        "text-xs whitespace-nowrap text-ink opacity-0 shadow-pop ring-1 ring-ink/[0.06]",
        "transition-[opacity,transform] duration-200 ease-[var(--ease-out)]",
        "group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100",
      )}
    >
      {children}
    </span>
  );
}

function isActivePath(path: string, pathname: string) {
  return path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
}

/** How far through the semester today is, 0–1. */
function semesterProgress(start: string, end: string, now = new Date()) {
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!(b > a)) return 0;
  return Math.min(Math.max((now.getTime() - a) / (b - a), 0), 1);
}

export function Sidebar({ collapsed, onToggleCollapse, onNavigate, profile }: SidebarProps) {
  const semester = profile?.semester ?? null;
  const { pathname } = useLocation();
  const activeIndex = NAV_ITEMS.findIndex((item) => isActivePath(item.path, pathname));

  // One pill for the active item that glides to wherever you go next.
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [pill, setPill] = useState<{ y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = itemRefs.current[activeIndex];
    setPill(el ? { y: el.offsetTop, h: el.offsetHeight } : null);
  }, [activeIndex, collapsed]);

  const progress = semester ? semesterProgress(semester.start_date, semester.end_date) : 0;

  return (
    <div className="flex h-full flex-col">
      {/* wordmark + collapse */}
      <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center" : "justify-between pr-3 pl-6")}>
        {!collapsed && (
          <span className="text-display text-[21px] font-bold">
            lockin<span className="text-now">.</span>
          </span>
        )}
        {onToggleCollapse && (
          <IconButton
            icon={collapsed ? PanelLeftOpen : PanelLeftClose}
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-keyshortcuts="Control+Backslash Meta+Backslash"
            size="sm"
            onClick={onToggleCollapse}
          />
        )}
      </div>

      {/* semester: a quiet line that fills as the term goes by */}
      {!collapsed && (
        <div className="shrink-0 px-6 pt-1 pb-6">
          <p className="truncate text-[13px] text-ink">{semester ? semester.name : "No semester yet"}</p>
          {semester && (
            <>
              <div
                className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-ink/[0.07]"
                role="progressbar"
                aria-label="Semester elapsed"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <div className="h-full origin-left animate-grow-x rounded-full bg-ink-muted" style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="mt-2 flex justify-between text-[11px] text-ink-faint tabular-nums">
                <span>{formatShortDate(new Date(semester.start_date))}</span>
                <span>{formatShortDate(new Date(semester.end_date))}</span>
              </p>
            </>
          )}
        </div>
      )}

      {/* navigation */}
      <nav aria-label="Main" className={cn("min-h-0 flex-1 px-3", collapsed ? "overflow-visible pt-2" : "overflow-y-auto")}>
        <ul className="relative space-y-0.5">
          {pill && (
            <li
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 rounded-[10px] bg-ink/[0.075] transition-transform duration-500 ease-[var(--ease-sheet)]"
              style={{ height: pill.h, transform: `translateY(${pill.y}px)` }}
            />
          )}
          {NAV_ITEMS.map(({ path, label, icon: Icon }, index) => (
            <li key={path}>
              <NavLink
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                to={path}
                end={path === "/"}
                onClick={onNavigate}
                aria-label={collapsed ? label : undefined}
                className={({ isActive }) =>
                  cn(
                    "pressable group relative flex h-9 items-center gap-3 rounded-[10px] text-[14px]",
                    collapsed ? "justify-center" : "px-3",
                    isActive ? "text-ink" : "text-ink-muted hover:bg-ink/[0.035] hover:text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn("size-[17px] shrink-0 transition-colors duration-300", isActive ? "text-now" : "text-ink-faint group-hover:text-ink-muted")}
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                    <RailTip show={collapsed}>{label}</RailTip>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* profile + server status */}
      <div className="shrink-0 px-3 py-4">
        <div className={cn("group relative flex items-center gap-3", collapsed ? "justify-center" : "px-3")}>
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full bg-raised text-[12px] font-semibold text-ink-muted ring-1 ring-ink/[0.06]"
            aria-hidden
          >
            {profile ? initials(profile.name) : <User className="size-4" strokeWidth={1.75} />}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-ink">{profile?.name ?? "Guest"}</p>
              <ServerStatus />
            </div>
          )}
          {collapsed && <span className="sr-only">{profile?.name ?? "Guest"}</span>}
        </div>
        {collapsed && (
          <div className="mt-3 flex justify-center">
            <ServerStatus compact />
          </div>
        )}
      </div>
    </div>
  );
}
