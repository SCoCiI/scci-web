import type { ReactNode } from "react";
import "./globals.css";

// The <html> element is rendered by app/[locale]/layout.tsx (and app/not-found.tsx).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
