import "server-only";
import { PREVIEW_BUILD_COOKIE, PREVIEW_COOKIE, PREVIEW_SESSION_DAYS } from "@scci/shared";
import { cookies, draftMode } from "next/headers";

/** Build that the Draft Mode cookie belongs to; it changes with every deploy (ADR-0008 §5). */
export const BUILD_ID = process.env.SCCI_BUILD_ID || "dev";

const secure = process.env.NODE_ENV === "production";

/** Starts (or renews) preview mode: our long-lived cookie, Next.js Draft Mode, and the build marker. */
export async function startPreview(sessionToken: string) {
  const jar = await cookies();
  jar.set(PREVIEW_COOKIE, sessionToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: PREVIEW_SESSION_DAYS * 24 * 3600,
  });
  await renewDraftMode();
}

export async function renewDraftMode() {
  (await draftMode()).enable();
  (await cookies()).set(PREVIEW_BUILD_COOKIE, BUILD_ID, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  });
}

export async function endPreview() {
  const jar = await cookies();
  jar.delete(PREVIEW_COOKIE);
  jar.delete(PREVIEW_BUILD_COOKIE);
  (await draftMode()).disable();
}

/** Only same-site paths may be returned to (no open redirect). */
export const safePath = (path: string | null | undefined) =>
  path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") ? path : "/";
