import { Noto_Sans } from "next/font/google";

// Latin, Cyrillic (Mongolian) and Vietnamese are served as web fonts.
// Other scripts use locally installed Noto / system fonts for now (see globals.css);
// per-script web font loading is to be settled in the frontend SPEC.
export const notoSans = Noto_Sans({
  subsets: ["latin", "latin-ext", "cyrillic", "vietnamese"],
  variable: "--font-noto-sans",
  display: "swap",
});
