/** Browser-side calls to the back-office API (same origin, cookies included). */

export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code: string;
      retryAfter?: number;
      /** The error object as sent by our API, e.g. { code, fields } for INCOMPLETE. */
      error?: Record<string, unknown>;
    };

export async function postJson<T = unknown>(
  path: string,
  body: unknown,
  options: { captchaToken?: string } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  // Better Auth's captcha plugin reads the Turnstile token from this header.
  if (options.captchaToken) headers["x-captcha-response"] = options.captchaToken;
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers,
      body: JSON.stringify(body ?? {}),
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, status: 0, code: "generic" };
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return { ok: true, data: data as T };
  // Better Auth answers { code, message }; our routes answer { error: { code, message } }.
  const error = (data.error ?? data) as { code?: string };
  const retryAfter = Number(res.headers.get("retry-after")) || undefined;
  return {
    ok: false,
    status: res.status,
    code: res.status === 429 ? "RATE_LIMITED" : (error.code ?? "generic"),
    retryAfter,
    error: error as Record<string, unknown>,
  };
}

/** PUT / PATCH / DELETE with the same error handling as postJson. */
export async function sendJson<T = unknown>(
  method: "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, data: data as T };
    const error = (data.error ?? data) as { code?: string };
    return {
      ok: false,
      status: res.status,
      code: res.status === 429 ? "RATE_LIMITED" : (error.code ?? "generic"),
      error: error as Record<string, unknown>,
    };
  } catch {
    return { ok: false, status: 0, code: "generic" };
  }
}

export async function getJson<T>(path: string): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { credentials: "same-origin" });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, data: data as T };
    const error = (data.error ?? data) as { code?: string };
    return { ok: false, status: res.status, code: error.code ?? "generic" };
  } catch {
    return { ok: false, status: 0, code: "generic" };
  }
}

/** Error codes that have a translated message; anything else shows the generic one. */
export const KNOWN_ERRORS = new Set([
  "INVALID_EMAIL_OR_PASSWORD",
  "INVALID_CODE",
  "OTP_HAS_EXPIRED",
  "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
  "RATE_LIMITED",
  "CAPTCHA_FAILED",
  "PASSWORD_TOO_SHORT",
  "PASSWORD_TOO_LONG",
  "PASSWORD_SAME_AS_EMAIL",
  "PASSWORD_COMPROMISED",
  "INVITATION_INVALID",
  "INVALID_TOKEN",
  "EMAIL_IN_USE",
  "INVALID_PASSWORD",
  "CANNOT_MANAGE_SELF",
  "CANNOT_MANAGE_SUPER_ADMIN",
  "NOT_PENDING",
  "NOT_ACTIVE",
  "FORBIDDEN",
  "VALIDATION_FAILED",
  "SLUG_TAKEN",
  "INVALID_SLUG",
  "INVALID_BODY",
  "INCOMPLETE",
  "EVENT_CONFLICT",
  "INVALID_STATE",
  "NOT_FOUND",
  "UNSUPPORTED_IMAGE",
  "IMAGE_TOO_LARGE",
  "NO_FILE",
  "PREVIEW_UNAVAILABLE",
  "INCIDENT_CONFLICT",
  "INVALID_CATEGORY",
  "EXPORT_TOO_LARGE",
  "CATEGORY_NAME_TAKEN",
  "CATEGORY_IN_USE",
  "CATEGORY_PROTECTED",
]);

export const errorKey = (code: string) => (KNOWN_ERRORS.has(code) ? code : "generic");
