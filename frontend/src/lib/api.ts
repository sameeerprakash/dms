/**
 * The single HTTP client for the backend. Every request goes through `api()` so errors
 * arrive in one shape (`ApiError`) whether they come from FastAPI validation, a domain
 * rule, or the network.
 */

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;
  /** Machine-readable reason from a domain rule, e.g. "dependency_cycle". */
  readonly code: string | null;
  /** Extra fields the backend attached to the error (e.g. `cycle` for dependency cycles). */
  readonly extra: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
    code: string | null = null,
    extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
    this.extra = extra;
  }
}

interface FastApiValidationItem {
  loc: (string | number)[];
  msg: string;
}

/** Turns FastAPI's `detail` (a string or a list of validation items) into an ApiError. */
export function toApiError(status: number, body: unknown): ApiError {
  const record = (body ?? {}) as Record<string, unknown>;
  const detail = record.detail;
  if (typeof detail === "string") {
    const { detail: _d, code, ...extra } = record;
    return new ApiError(detail, status, {}, typeof code === "string" ? code : null, extra);
  }
  if (Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {};
    for (const item of detail as FastApiValidationItem[]) {
      const field = item.loc.filter((part) => part !== "body").join(".");
      fieldErrors[field || "_"] = item.msg;
    }
    const first = Object.values(fieldErrors)[0];
    return new ApiError(first ?? "Invalid request", status, fieldErrors);
  }
  return new ApiError(`Request failed (${status})`, status);
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError("Can't reach the lockin. server. Is the backend running?", 0);
  }

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(`The server sent an unreadable response (${response.status}).`, response.status);
  }
  if (!response.ok) throw toApiError(response.status, body);
  return body as T;
}

export interface Health {
  status: "ok" | "degraded";
  app: string;
  version: string;
  environment: string;
  database: "ok" | "unavailable";
}

export const getHealth = () => api<Health>("/health");

const json = (method: string, data?: unknown): RequestInit => ({
  method,
  body: data === undefined ? undefined : JSON.stringify(data),
});

export const http = {
  get: <T>(path: string) => api<T>(path),
  post: <T>(path: string, data?: unknown) => api<T>(path, json("POST", data ?? {})),
  put: <T>(path: string, data: unknown) => api<T>(path, json("PUT", data)),
  patch: <T>(path: string, data: unknown) => api<T>(path, json("PATCH", data)),
  delete: <T = null>(path: string) => api<T>(path, { method: "DELETE" }),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
