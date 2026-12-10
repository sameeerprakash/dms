import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { Menu as MenuIcon, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { BREAKPOINTS, useMediaQuery } from "@/hooks/useMediaQuery";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useDialogBehavior } from "@/hooks/useDialogBehavior";
import { IconButton } from "@/components/ui";
import type { ProfileSummary } from "@/types/domain";
import { Sidebar } from "./Sidebar";

const COLLAPSE_KEY = "lockin.sidebar.collapsed";

/**
 * Responsive application frame.
 *  - desktop (≥1024px): docked sidebar, expanded by default, collapsible to an icon rail
 *  - tablet (768–1023px): docked icon rail by default, expandable
 *  - phone (<768px): top bar + slide-in drawer
 * The collapse choice is remembered; until the student chooses, the width decides.
 */
export function AppShell({ profile = null }: { profile?: ProfileSummary | null }) {
  const isTabletUp = useMediaQuery(BREAKPOINTS.tablet);
  const isDesktop = useMediaQuery(BREAKPOINTS.desktop);
  const [collapsePref, setCollapsePref] = usePersistentState<boolean | null>(COLLAPSE_KEY, null);
  const collapsed = collapsePref ?? !isDesktop;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  const toggleCollapse = () => setCollapsePref(!collapsed);

  // ⌘\ or Ctrl+\ toggles the sidebar.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "\\" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (isTabletUp) setCollapsePref(!collapsed);
        else setDrawerOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [collapsed, isTabletUp, setCollapsePref]);

  // Close the drawer on navigation or when the viewport grows past phone width.
  useEffect(() => setDrawerOpen(false), [location.pathname]);
  useEffect(() => {
    if (isTabletUp) setDrawerOpen(false);
  }, [isTabletUp]);

  return (
    <div className="min-h-dvh md:flex">
      <a
        href="#main"
        className="sr-only z-[70] rounded-md bg-accent px-3 py-2 text-sm text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      {/* docked sidebar (tablet / desktop) */}
      <aside
        aria-label="Sidebar"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r border-ink/[0.05] bg-sidebar transition-[width] duration-[450ms] ease-[var(--ease-sheet)] md:block",
          collapsed ? "w-[64px]" : "w-[248px]",
        )}
      >
        <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapse} profile={profile} />
      </aside>

      {/* phone top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-ink/[0.05] bg-canvas/70 px-3 backdrop-blur-xl backdrop-saturate-150 md:hidden">
        <IconButton
          icon={MenuIcon}
          label="Open navigation"
          aria-expanded={drawerOpen}
          aria-controls="mobile-nav"
          onClick={() => setDrawerOpen(true)}
        />
        <span className="text-display text-[19px] font-bold">
          lockin<span className="text-now">.</span>
        </span>
      </header>

      {drawerOpen && !isTabletUp && <MobileDrawer profile={profile} onClose={() => setDrawerOpen(false)} />}

      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <Outlet />
      </main>
    </div>
  );
}

function MobileDrawer({ profile, onClose }: { profile: ProfileSummary | null; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(panelRef, true, onClose);

  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <div aria-hidden className="absolute inset-0 animate-fade-in bg-scrim backdrop-blur-sm" onMouseDown={onClose} />
      <div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        tabIndex={-1}
        className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-drawer-in bg-sidebar shadow-pop outline-none"
      >
        <div className="absolute top-2.5 right-2 z-10">
          <IconButton icon={X} label="Close navigation" size="sm" onClick={onClose} />
        </div>
        <Sidebar collapsed={false} onNavigate={onClose} profile={profile} />
      </div>
    </div>
  );
}
