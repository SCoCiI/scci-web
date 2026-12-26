import { getTranslations } from "next-intl/server";
import { getLocaleInfo } from "@scci/shared";
import { buildIcs } from "@/lib/ics";
import { ORG } from "@/lib/site";
import { getPublicEvent, textFor } from "@/lib/events-db";

/** "Add to calendar" (PRD-0005 §6.2): the event as an .ics file in the page language. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; slug: string }> },
) {
  const { locale, slug } = await params;
  const info = getLocaleInfo(locale);
  const event = info ? await getPublicEvent(slug).catch(() => null) : null;
  if (!info || !event || event.ended) return new Response("Not found", { status: 404 });
  const places = await getTranslations({ locale, namespace: "places" });
  const { text } = textFor(event, locale);
  const location = [text.place, event.city ? places(event.city) : null, event.address]
    .filter(Boolean)
    .join(", ");
  const body = buildIcs({
    uid: `${event.id}@scci.ie`,
    start: new Date(event.startsAt),
    end: event.endsAt ? new Date(event.endsAt) : null,
    title: text.title,
    location,
    description: text.summary,
    url: `${ORG.siteUrl}/${info.prefix}/events/upcoming/${slug}`,
  });
  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${slug}.ics"`,
      "cache-control": "no-store",
    },
  });
}
