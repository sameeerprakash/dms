import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AppShell } from "./AppShell";
import { TaskRow } from "@/components/task/TaskRow";
import type { TaskSummary } from "@/types/domain";

/** Pretend the viewport is `width` px wide for matchMedia(min-width) queries. */
function mockViewport(width: number) {
  window.matchMedia = ((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: width >= min,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

function renderShell() {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AppShell />,
        children: [
          { index: true, element: <p>overview page</p> },
          { path: "tasks", element: <p>tasks page</p> },
        ],
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  // ServerStatus polls /health; keep tests offline.
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppShell", () => {
  it("is expanded on desktop and remembers when the student collapses it", async () => {
    mockViewport(1280);
    const user = userEvent.setup();
    const { unmount } = renderShell();
    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    expect(sidebar).toHaveTextContent("My Tasks");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(window.localStorage.getItem("lockin.sidebar.collapsed")).toBe("true");

    unmount();
    renderShell();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("defaults to the icon rail on tablet widths", () => {
    mockViewport(900);
    renderShell();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Tasks" })).toBeInTheDocument();
  });

  it("uses a drawer on phones that closes after navigating", async () => {
    mockViewport(390);
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(drawer).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "My Tasks" });
    await user.click(links[links.length - 1]!);
    expect(screen.getByText("tasks page")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument();
  });

  it("toggles with Ctrl+\\", async () => {
    mockViewport(1280);
    const user = userEvent.setup();
    renderShell();
    await user.keyboard("{Control>}\\{/Control}");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });
});

describe("TaskRow", () => {
  const task: TaskSummary = {
    id: 1,
    title: "Normalization worksheet",
    category: "assignment",
    deadline: new Date(2026, 11, 10, 9).toISOString(),
    estimated_hours: 2.5,
    difficulty: 3,
    priority: 3,
    status: "pending",
    subject: { id: 1, name: "DBMS", color: 1 },
  };
  const now = new Date(2026, 11, 9, 14);

  it("renders details and reports completion", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(<TaskRow task={task} now={now} onToggleComplete={onToggle} reasons={["Due tomorrow"]} />);
    expect(screen.getByText("Tomorrow, 09:00")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "High priority" })).toBeInTheDocument();
    expect(screen.getByText("2.5 h est.")).toBeInTheDocument();
    expect(screen.getByText("Due tomorrow")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: 'Mark "Normalization worksheet" as done' }));
    expect(onToggle).toHaveBeenCalledWith(task, true);
  });

  it("has no completion control when read-only", () => {
    render(<TaskRow task={task} now={now} />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
