import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/lib/api";
import { queryClient, useProfile } from "@/lib/queries";
import { AppShell } from "@/components/layout/AppShell";
import { ErrorState, Spinner, ToastProvider } from "@/components/ui";
import { OverviewPage } from "@/features/overview/OverviewPage";
import { OnboardingPage } from "@/features/onboarding/OnboardingPage";
import { TasksPage } from "@/features/tasks/TasksPage";
import { SettingsPage } from "@/features/settings/SettingsPage";

// Heavier modules (React Flow, Recharts, the Lab) load on first visit.
const DependenciesPage = lazy(() => import("@/features/dependencies/DependenciesPage").then((m) => ({ default: m.DependenciesPage })));
const PlannerPage = lazy(() => import("@/features/planner/PlannerPage").then((m) => ({ default: m.PlannerPage })));
const WorkloadPage = lazy(() => import("@/features/workload/WorkloadPage").then((m) => ({ default: m.WorkloadPage })));
const LabPage = lazy(() => import("@/features/lab/LabPage").then((m) => ({ default: m.LabPage })));

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="grid min-h-dvh place-items-center px-4 text-ink-faint">{children}</div>;
}

const loading = (
  <div className="grid h-64 place-items-center text-ink-faint">
    <Spinner label="Loading" />
  </div>
);
const lazyEl = (node: ReactNode) => <Suspense fallback={loading}>{node}</Suspense>;

/** Loads the profile once; sends first-time students to onboarding, and explains a dead server. */
function Root() {
  const profile = useProfile();
  if (profile.isPending) {
    return (
      <FullScreen>
        <Spinner label="Loading lockin." />
      </FullScreen>
    );
  }
  if (profile.error) {
    if (profile.error instanceof ApiError && profile.error.code === "onboarding_required") return <Navigate to="/onboarding" replace />;
    return (
      <FullScreen>
        <div className="w-full max-w-md">
          <ErrorState
            title={profile.error instanceof ApiError && profile.error.status === 0 ? "Can’t reach the lockin. server" : "Couldn’t load your profile"}
            message={`${errorMessage(profile.error)} Start the backend (see README), then retry.`}
            onRetry={() => void profile.refetch()}
          />
        </div>
      </FullScreen>
    );
  }
  return <AppShell profile={profile.data} />;
}

const appRoutes: RouteObject[] = [
  { index: true, element: <OverviewPage /> },
  { path: "tasks", element: <TasksPage /> },
  { path: "planner", element: lazyEl(<PlannerPage />) },
  { path: "workload", element: lazyEl(<WorkloadPage />) },
  { path: "dependencies", element: lazyEl(<DependenciesPage />) },
  { path: "lab", element: lazyEl(<LabPage />) },
  { path: "settings", element: <SettingsPage /> },
];

// Dev-only component gallery, removed from production builds by the bundler.
if (import.meta.env.DEV) {
  const UiGallery = lazy(() => import("@/features/dev/UiGallery").then((m) => ({ default: m.UiGallery })));
  appRoutes.push({ path: "dev/ui", element: lazyEl(<UiGallery />) });
}

const router = createBrowserRouter([
  { path: "/onboarding", element: <OnboardingPage /> },
  { path: "/", element: <Root />, children: [...appRoutes, { path: "*", element: <Navigate to="/" replace /> }] },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  );
}
