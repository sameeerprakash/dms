import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Button } from "./Button";
import { ConfirmDialog, Modal } from "./Modal";
import { Menu } from "./Menu";
import { ToastProvider, useToast } from "./Toast";
import { MiniCalendar } from "./MiniCalendar";
import { SegmentedControl } from "./SegmentedControl";
import { Input } from "./Field";

describe("Button", () => {
  it("is disabled and busy while loading", async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Input", () => {
  it("links the label and announces errors", () => {
    render(<Input label="Title" error="Required" />);
    const input = screen.getByLabelText("Title");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Required");
  });
});

describe("Modal", () => {
  it("focuses inside, closes on Escape and restores focus", async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <Modal open={open} onClose={() => setOpen(false)} title="New task">
            <input aria-label="Title" data-autofocus />
          </Modal>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "open" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "New task" })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveFocus();
    await user.keyboard("{Escape}");
    // Focus comes back at once; the dialog leaves after its exit animation.
    expect(trigger).toHaveFocus();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("traps Tab inside the dialog", async () => {
    const user = userEvent.setup();
    render(
      <Modal open onClose={() => {}} title="Trap">
        <input aria-label="first" data-autofocus />
        <button>last</button>
      </Modal>,
    );
    // Focus order inside: Close (header), first, last.
    screen.getByRole("button", { name: "last" }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "last" })).toHaveFocus();
  });
});

describe("ConfirmDialog", () => {
  it("starts on Cancel for destructive actions and confirms on click", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ConfirmDialog open title="Delete task?" description="Gone for good." confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("only the topmost dialog handles Escape", async () => {
    const outerClose = vi.fn();
    const innerCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal open onClose={outerClose} title="Outer">
        <ConfirmDialog open title="Inner" description="x" onConfirm={() => {}} onCancel={innerCancel} />
      </Modal>,
    );
    await user.keyboard("{Escape}");
    expect(innerCancel).toHaveBeenCalledOnce();
    expect(outerClose).not.toHaveBeenCalled();
  });
});

describe("Menu", () => {
  it("opens with the keyboard, moves with arrows and selects", async () => {
    const edit = vi.fn();
    const remove = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu
        label="Actions"
        items={[
          { label: "Edit", onSelect: edit },
          { label: "Archive", onSelect: () => {}, disabled: true },
          { label: "Delete", onSelect: remove, danger: true },
        ]}
      />,
    );
    screen.getByRole("button", { name: "Actions" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveFocus();
    await user.keyboard("{ArrowDown}"); // skips the disabled item
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(remove).toHaveBeenCalledOnce();
    expect(edit).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actions" })).toHaveFocus();
  });
});

describe("Toast", () => {
  function Trigger() {
    const toast = useToast();
    return <button onClick={() => toast.success("Task completed")}>notify</button>;
  }

  it("shows a toast, dismisses on click and auto-expires", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await user.click(screen.getByRole("button", { name: "notify" }));
    expect(screen.getByRole("status")).toHaveTextContent("Task completed");
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await waitFor(() => expect(screen.queryByText("Task completed")).not.toBeInTheDocument());

    vi.useFakeTimers();
    try {
      act(() => screen.getByRole("button", { name: "notify" }).click());
      expect(screen.getByText("Task completed")).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(4100 + 300));
      expect(screen.queryByText("Task completed")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("throws a clear error outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Trigger />)).toThrow("useToast must be used inside <ToastProvider>");
  });
});

describe("MiniCalendar", () => {
  const today = new Date(2026, 11, 9);

  it("selects a clicked day and marks today", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<MiniCalendar value={null} onChange={onChange} today={today} />);
    expect(screen.getByRole("button", { name: /Wednesday, 9 December, today/ })).toHaveAttribute("aria-current", "date");
    await user.click(screen.getByRole("button", { name: /Friday, 11 December/ }));
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 11, 11));
  });

  it("moves focus with arrow keys and crosses into the next month", async () => {
    const user = userEvent.setup();
    render(<MiniCalendar value={new Date(2026, 11, 30)} onChange={() => {}} today={today} />);
    screen.getByRole("button", { name: /Wednesday, 30 December/ }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /Wednesday, 6 January 2027/ })).toHaveFocus();
    expect(screen.getByRole("grid", { name: "January 2027" })).toBeInTheDocument();
  });
});

describe("SegmentedControl", () => {
  it("changes value with arrow keys", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <SegmentedControl
        label="View"
        value="day"
        onChange={onChange}
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
        ]}
      />,
    );
    screen.getByRole("radio", { name: "Day" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("week");
  });
});

describe("scroll lock", () => {
  it("stays locked until the last of several dialogs closes", () => {
    const { rerender } = render(
      <Modal open onClose={() => {}} title="Outer">
        <Modal open onClose={() => {}} title="Inner" />
      </Modal>,
    );
    expect(document.body.style.overflow).toBe("hidden");
    rerender(
      <Modal open onClose={() => {}} title="Outer">
        <Modal open={false} onClose={() => {}} title="Inner" />
      </Modal>,
    );
    expect(document.body.style.overflow).toBe("hidden");
    rerender(<Modal open={false} onClose={() => {}} title="Outer" />);
    expect(document.body.style.overflow).toBe("");
  });
});
