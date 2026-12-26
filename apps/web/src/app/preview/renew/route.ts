import { PREVIEW_COOKIE, verifyPreviewToken } from "@scci/shared";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getFreshFlags } from "@/lib/flags";
import { endPreview, renewDraftMode, safePath } from "@/lib/preview-cookies";

/**
 * The proxy sends testers here when Draft Mode has lapsed (browser closed, or a new deploy) while
 * their 30-day preview cookie remains (ADR-0008 §5). Renews Draft Mode, or ends a revoked preview.
 */
export async function GET(request: Request) {
  const next = safePath(new URL(request.url).searchParams.get("next"));
  const secret = process.env.PREVIEW_SECRET;
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const { previewGeneration } = await getFreshFlags();
  const valid =
    secret && previewGeneration > 0
      ? await verifyPreviewToken(secret, token, { kind: "session", generation: previewGeneration })
      : null;
  if (valid) await renewDraftMode();
  else await endPreview();
  redirect(next);
}
