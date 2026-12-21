import { siInstagram } from "simple-icons";

// Instagram glyph from Simple Icons (CC0). Inherits the surrounding text colour.
export function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d={siInstagram.path} />
    </svg>
  );
}
