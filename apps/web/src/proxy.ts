import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_LOCALE_HEADER, pickAdminLocale } from "./lib/admin/locale";
import { routing } from "./i18n/routing";

// Redirects `/` and un-prefixed paths to a locale chosen from Accept-Language.
const publicSite = createMiddleware(routing);

/**
 * Host isolation (ADR-0002 §8, SPEC-0003 §9.1):
 * - the back-office host (ADMIN_HOST, e.g. admin.scci.ie) serves only app/admin, without the
 *   `/admin` prefix in its URLs;
 * - every other host serves only the public site, and /admin/* is a 404 there.
 */
export default function proxy(request: NextRequest) {
  const { pathname: path } = request.nextUrl;
  // Local development and end-to-end tests only: forward /api/* to Fastify so pages and API
  // share an origin. In production Nginx routes /api/* before requests reach Next.js.
  if (path.startsWith("/api/")) {
    const target = process.env.API_PROXY_TARGET;
    if (!target) return NextResponse.next();
    return NextResponse.rewrite(new URL(path + request.nextUrl.search, target));
  }

  // Revalidation called by the API over the Docker network (SPEC-0004 §9.2); Nginx blocks it
  // from outside. Not a page, so neither host isolation nor locale prefixes apply.
  if (path.startsWith("/internal/")) return NextResponse.next();

  const adminHost = process.env.ADMIN_HOST;
  const host = request.headers.get("host");
  const { pathname, searchParams } = request.nextUrl;

  if (adminHost && host === adminHost) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return notFound(request);
    const url = request.nextUrl.clone();
    url.pathname = `/admin${pathname === "/" ? "" : pathname}`;
    const headers = new Headers(request.headers);
    headers.set(
      ADMIN_LOCALE_HEADER,
      pickAdminLocale(searchParams.get("lang"), request.headers.get("accept-language")),
    );
    return NextResponse.rewrite(url, { request: { headers } });
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) return notFound(request);
  return publicSite(request);
}

/** Renders the public 404 page with status 404. */
function notFound(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = `/${routing.defaultLocale}/__not-found`;
  url.search = "";
  return NextResponse.rewrite(url);
}

export const config = {
  // Skip Next.js internals and files with an extension (images, icons…). /api/* is matched for
  // the development proxy above.
  matcher: ["/api/:path*", "/((?!api|_next|_vercel|.*\\..*).*)"],
};
