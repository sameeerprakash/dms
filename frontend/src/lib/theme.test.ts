import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, setTheme } from "./theme";

describe("theme", () => {
  afterEach(() => setTheme("light"));

  it("is light by default", () => {
    localStorage.clear();
    applyTheme();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("switches to dark and back, remembering the choice", () => {
    setTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("lockin-theme")).toBe("dark");
    setTheme("light");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem("lockin-theme")).toBeNull();
  });
});
