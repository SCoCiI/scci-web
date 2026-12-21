import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Redirects `/` and un-prefixed paths to a locale chosen from Accept-Language.
export default createMiddleware(routing);

export const config = {
  // Skip API routes, Next.js internals and files with an extension (images, icons…).
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
