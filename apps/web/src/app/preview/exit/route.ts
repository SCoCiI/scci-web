import { redirect } from "next/navigation";
import { endPreview, safePath } from "@/lib/preview-cookies";

/** "Leave preview" (PRD-0006 §5): back to the page the tester was on, as an ordinary visitor. */
export async function POST(request: Request) {
  await endPreview();
  const referer = request.headers.get("referer");
  let next = "/";
  if (referer) {
    const from = new URL(referer);
    if (from.host === new URL(request.url).host) next = safePath(from.pathname + from.search);
  }
  redirect(next);
}
