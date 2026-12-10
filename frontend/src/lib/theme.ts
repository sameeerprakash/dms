import { useEffect, useSyncExternalStore } from "react";

/** Light is the default. "system" follows the operating system's appearance. */
export type ThemeChoice = "light" | "dark" | "system";

const KEY = "lockin-theme";
const listeners = new Set<() => void>();
const media = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "system" ? v : "light";
  } catch {
    return "light";
  }
}

/** Puts the chosen theme on <html>; index.html runs the same logic before first paint. */
export function applyTheme(choice: ThemeChoice = read()) {
  const dark = choice === "dark" || (choice === "system" && !!media?.matches);
  const root = document.documentElement;
  if (dark) root.dataset.theme = "dark";
  else delete root.dataset.theme;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", dark ? "#09090b" : "#f5f5f7");
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "light") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable: the choice still applies for this visit */
  }
  // Swap colours in one frame without every transition on the page firing at once.
  const root = document.documentElement;
  root.classList.add("theme-switching");
  applyTheme(choice);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribe, read, () => "light" as ThemeChoice);
  useEffect(() => {
    if (choice !== "system" || !media) return;
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [choice]);
  return [choice, setTheme];
}
