import {
  CalendarClock,
  FlaskConical,
  Gauge,
  LayoutGrid,
  ListChecks,
  Settings,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** One line shown under the page title. */
  summary: string;
  /** Phase in which the module's real functionality is built. */
  phase: number;
}

export const NAV_ITEMS: NavItem[] = [
  { path: "/", label: "Overview", icon: LayoutGrid, phase: 2, summary: "What matters today, and why." },
  { path: "/tasks", label: "My Tasks", icon: ListChecks, phase: 3, summary: "Every deadline, in one list." },
  { path: "/planner", label: "Planner", icon: CalendarClock, phase: 4, summary: "A study schedule that fits your week." },
  { path: "/workload", label: "Workload", icon: Gauge, phase: 5, summary: "How much is on your plate, honestly." },
  { path: "/dependencies", label: "Dependencies", icon: Workflow, phase: 3, summary: "What has to happen before what." },
  { path: "/lab", label: "DMS Lab", icon: FlaskConical, phase: 6, summary: "The discrete math behind lockin., live." },
  { path: "/settings", label: "Settings", icon: Settings, phase: 4, summary: "Availability, sessions and preferences." },
];
