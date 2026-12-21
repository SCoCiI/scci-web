import Link from "next/link";
import { notoSans } from "@/lib/fonts";

// Fallback for requests outside any locale (rare: the proxy adds a locale prefix to most paths).
export default function GlobalNotFound() {
  return (
    <html lang="en" className={notoSans.variable}>
      <body className="flex min-h-dvh items-center justify-center px-4 text-center">
        <div>
          <p className="bg-brand-gradient bg-clip-text text-8xl font-bold text-transparent">404</p>
          <h1 className="mt-4 text-2xl font-bold text-brand-700">Page not found</h1>
          <Link href="/" className="mt-6 inline-block font-medium text-brand-700 underline">
            Back to home
          </Link>
        </div>
      </body>
    </html>
  );
}
