import { describe, expect, it } from "vitest";
import { api, toApiError } from "./api";

describe("toApiError", () => {
  it("uses a string detail as the message", () => {
    const error = toApiError(409, { detail: "This dependency would create a cycle" });
    expect(error.message).toBe("This dependency would create a cycle");
    expect(error.status).toBe(409);
  });

  it("maps FastAPI validation items to field errors", () => {
    const error = toApiError(422, {
      detail: [
        { loc: ["body", "estimated_hours"], msg: "Input should be greater than 0" },
        { loc: ["body", "title"], msg: "Field required" },
      ],
    });
    expect(error.fieldErrors).toEqual({
      estimated_hours: "Input should be greater than 0",
      title: "Field required",
    });
    expect(error.message).toBe("Input should be greater than 0");
  });

  it("falls back to a generic message", () => {
    expect(toApiError(500, null).message).toBe("Request failed (500)");
  });
});

describe("domain errors", () => {
  it("keeps the machine-readable code and any extra fields", () => {
    const err = toApiError(409, { detail: "That would create a loop", code: "dependency_cycle", cycle: [3, 5, 3] });
    expect(err.message).toBe("That would create a loop");
    expect(err.code).toBe("dependency_cycle");
    expect(err.extra).toEqual({ cycle: [3, 5, 3] });
  });

  it("reports an unreachable server as status 0", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new TypeError("offline"))) as typeof fetch;
    try {
      await expect(api("/health")).rejects.toMatchObject({ status: 0 });
    } finally {
      globalThis.fetch = original;
    }
  });
});
