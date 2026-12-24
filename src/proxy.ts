import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { localePath, splitLocale } from "@/i18n/locale";
import { signValue, verifyValue } from "@/server/anonymous-identity";
import { NEW_VISITOR, VISITOR_HEADER } from "@/server/visitor";

/** A browser identity replaces the old account session. No authentication request occurs. */
export function proxy(request: NextRequest) {
  const { locale, path } = splitLocale(request.nextUrl.pathname);
  if (path === "/friends" || path.startsWith("/friends/") || path === "/profile" || path.startsWith("/profile/") || path.startsWith("/auth/")) {
    // Permanent, like the rule in next.config.ts that answers these addresses first: the account areas are gone for good.
    return NextResponse.redirect(new URL(localePath(locale, "/"), request.url), 308);
  }
  const mode = path === "/" ? request.nextUrl.searchParams.get("mode") : null;
  const raw = request.cookies.get("cv_device")?.value;
  let device = raw;
  try { if (!raw || !verifyValue(raw)) device = signValue(randomUUID()); }
  catch { device = undefined; }
  if (device) request.cookies.set("cv_device", device);
  // Said on every request that passes here, so a header of this name sent from outside never reaches a page:
  // a device made a moment ago has no row in the database, and nothing needs to look for one.
  request.headers.set(VISITOR_HEADER, device === raw ? "known" : NEW_VISITOR);
  let response: NextResponse;
  if (mode === "daily" || mode === "practice") {
    const url = request.nextUrl.clone();
    url.searchParams.delete("mode");
    response = NextResponse.redirect(url, 303);
    response.cookies.set("cv_mode", mode, { path: "/", maxAge: 31536000, sameSite: "lax" });
  } else response = NextResponse.next({ request });
  if (device && device !== raw) response.cookies.set("cv_device", device, { path: "/", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 63072000 });
  return response;
}

/*
 * The proxy stays off files and off every page that is the same for everyone, in both languages. It runs on
 * the address of a game, because the board of this device stands there. Next reads the matcher at build time,
 * so it has to be a literal.
 */
export const config = {
  matcher: ["/((?!_next/|flags/|clay/|figures/|fonts/|robots\\.txt$|(?:.*/)?sitemap\\.xml$|manifest\\.webmanifest$|(?:.*/)?opengraph-image(?:-[a-z0-9]+)?$|icon$|apple-icon$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|txt|xml)$|(?:de/)?(?:countries(?:/.*)?|categories(?:/.*)?|lists(?:/.*)?|privacy|terms|support|games)$).*)"],
};
