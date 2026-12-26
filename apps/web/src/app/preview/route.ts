import { previewExpiry, signPreviewToken, verifyPreviewToken } from "@scci/shared";
import { redirect } from "next/navigation";
import { getFreshFlags } from "@/lib/flags";
import { endPreview, startPreview } from "@/lib/preview-cookies";

/**
 * Opening a preview link (PRD-0006 §5, SPEC-0005 §6.3): a valid link starts preview mode for 30 days;
 * an invalid or expired one leads to an explanation page.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const secret = process.env.PREVIEW_SECRET;
  const { previewGeneration } = await getFreshFlags();
  const valid =
    secret && previewGeneration > 0
      ? await verifyPreviewToken(secret, token, { kind: "link", generation: previewGeneration })
      : null;
  if (!secret || !valid) {
    await endPreview();
    redirect("/preview-expired");
  }
  await startPreview(
    await signPreviewToken(secret, { k: "session", g: previewGeneration, e: previewExpiry("session") }),
  );
  redirect("/");
}
