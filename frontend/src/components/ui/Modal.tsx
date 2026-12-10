import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDialogBehavior } from "@/hooks/useDialogBehavior";
import { Button, IconButton } from "./Button";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** While true (e.g. saving), the dialog can't be dismissed by Escape, backdrop or close button. */
  busy?: boolean;
}

const WIDTHS = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" };

/**
 * Accessible modal dialog. On phones it docks to the bottom like a sheet; from `sm` up it is centred.
 */
const EXIT_MS = 190;

/** Keeps a closing dialog mounted long enough to play its exit. */
function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);
  return { mounted: open || mounted, closing: !open && mounted };
}

export function Modal({ open, onClose, title, description, children, footer, size = "md", busy }: ModalProps) {
  const { mounted, closing } = usePresence(open);
  if (!mounted) return null;
  return (
    <ModalContent
      closing={closing}
      onClose={busy ? () => {} : onClose}
      title={title}
      description={description}
      footer={footer}
      size={size}
      showClose={!busy}
    >
      {children}
    </ModalContent>
  );
}

function ModalContent({
  onClose,
  title,
  description,
  children,
  footer,
  size,
  showClose,
  closing,
}: Omit<ModalProps, "open" | "busy"> & { size: "sm" | "md" | "lg"; showClose: boolean; closing: boolean }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // A closing dialog is already inert: focus returns and the page unlocks while it animates out.
  useDialogBehavior(panelRef, !closing, onClose);

  return createPortal(
    <div className={cn("fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6", closing && "pointer-events-none")}>
      <div
        aria-hidden
        className={cn("absolute inset-0 bg-scrim backdrop-blur-md", closing ? "animate-fade-out" : "animate-fade-in")}
        onMouseDown={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col rounded-t-[22px] bg-raised shadow-pop outline-none sm:rounded-[22px]",
          closing ? "animate-slide-down sm:animate-pop-out" : "animate-slide-up sm:animate-pop-in",
          WIDTHS[size],
        )}
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-6 pb-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[19px] font-semibold tracking-[-0.02em]">
              {title}
            </h2>
            {description && (
              <div id={descriptionId} className="mt-1 text-sm text-ink-muted">
                {description}
              </div>
            )}
          </div>
          {showClose && <IconButton icon={X} label="Close" size="sm" onClick={onClose} className="-mt-1 -mr-1.5" />}
        </header>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{children}</div>}
        {footer && (
          <footer className="flex flex-col-reverse gap-2 px-6 pt-4 pb-6 sm:flex-row sm:justify-end">{footer}</footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  /** May return a promise; the dialog shows a loading state until it settles. */
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Confirmation step for destructive or hard-to-undo actions. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      busy={busy}
      size="sm"
      title={title}
      description={
        <span className="flex gap-2.5">
          {tone === "danger" && (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={1.75} aria-hidden />
          )}
          <span>{description}</span>
        </span>
      }
      footer={
        <>
          {/* Destructive confirms start focus on Cancel so Enter never deletes by accident. */}
          <Button variant="ghost" onClick={onCancel} disabled={busy} data-autofocus={tone === "danger" ? true : undefined}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={() => void confirm()}
            loading={busy}
            data-autofocus={tone === "danger" ? undefined : true}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
