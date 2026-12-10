import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Only the topmost dialog reacts to Escape / Tab (a confirm inside a modal, say). "Topmost" is
 * decided by when a dialog was opened in *render* order: React renders parents before children
 * but runs children's effects first, so effect order alone would put a nested dialog underneath
 * its parent when both mount together.
 */
let sequence = 0;
const openDialogs = new Set<number>();
const isTopmost = (order: number) => Math.max(...openDialogs) === order;
/** Page scroll is locked while any dialog is open, and restored when the last one closes. */
let overflowBeforeLock = "";

/**
 * Modal behaviour shared by Modal and the mobile navigation drawer:
 * moves focus inside on open (to `[data-autofocus]` if present), traps Tab, closes on Escape,
 * locks page scroll, and returns focus to where it was on close.
 */
export function useDialogBehavior(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const orderRef = useRef<number | null>(null);
  if (active && orderRef.current === null) orderRef.current = ++sequence;
  if (!active) orderRef.current = null;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const order = orderRef.current ?? ++sequence;
    if (openDialogs.size === 0) {
      overflowBeforeLock = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    openDialogs.add(order);
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getAttribute("aria-hidden") !== "true",
      );

    // A nested dialog that mounted at the same time already took focus; don't steal it.
    if (isTopmost(order)) {
      (container.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0] ?? container).focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopmost(order)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openDialogs.delete(order);
      if (openDialogs.size === 0) document.body.style.overflow = overflowBeforeLock;
      previouslyFocused?.focus?.();
    };
  }, [active, containerRef]);
}
