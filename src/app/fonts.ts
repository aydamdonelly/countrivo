import localFont from "next/font/local";

/**
 * Erode, the only display face (blueprint section 2). Self-hosted from src/fonts,
 * exposed as --font-erode for the tokens' --font-display. The root layout puts
 * `erode.variable` on <html>. Only the 600 weight is loaded: every Erode class in
 * type.css is 600, and the OG routes embed their own copy (src/lib/seo/erode-font.ts).
 *
 * `swap`: text is readable at once in the fallback and changes face when the 18 KB file is there. With
 * `block` every heading and number stayed invisible until then, up to three seconds on a slow line.
 */
export const erode = localFont({
  src: [
    { path: "../fonts/erode-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-erode",
  display: "swap",
  preload: true,
  // Until the file is there, headings stand in "Erode Fallback" (src/styles/type.css): the bold Times of the
  // device, scaled to stay within Erode's width, so the swap breaks no line anew. Next's own adjusted fallback takes the regular
  // Times and lets the browser thicken it, which ran 3 % wide on average and up to 13 % on numerals.
  fallback: ["Erode Fallback", "Georgia", "serif"],
  adjustFontFallback: false,
});
