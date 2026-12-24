import type { NextConfig } from "next";

// User agents that must get a BLOCKING render — Next holds the response until
// <head> is complete instead of streaming the shell and appending <title>/<meta>
// after <body>. Any crawler that doesn't run JavaScript sees no metadata at all
// unless it matches this pattern, so every AI crawler has to be listed here.
//
// WARNING: THIS REPLACES NEXT'S DEFAULT LIST — IT DOES NOT MERGE WITH IT.
// The first block below is a verbatim copy of Next 16.2.1's default
// HTML_LIMITED_BOT_UA_RE (node_modules/next/dist/shared/lib/router/utils/html-bots.js).
// Deleting any of it silently breaks metadata for Bingbot, Applebot,
// facebookexternalhit, Twitterbot, Slackbot and Discordbot. If you upgrade Next,
// re-diff that file against the first block. The second block is ours to extend.
//
// Next reads only `.source` off the RegExp we hand it and re-compiles it with
// the `i` flag at match time, so the `i` below is documentation, not behaviour.

// Verbatim copy of Next 16.2.1's default. DO NOT EDIT — re-diff against
// node_modules/next/dist/shared/lib/router/utils/html-bots.js on every upgrade.
const NEXT_DEFAULT_HTML_LIMITED_BOTS =
  "[\\w-]+-Google|Google-[\\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight";

// Ours to extend — AI answer engines and training crawlers, none of which run
// JavaScript and none of which are in Next's default list.
const AI_CRAWLER_BOTS =
  "GPTBot|OAI-SearchBot|OAI-AdsBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|meta-externalagent|Meta-WebIndexer|Bytespider|CCBot|Amazonbot|DuckAssistBot|MistralAI-User|Diffbot|cohere-ai|Timpibot|YouBot|Gemini-Deep-Research";

const HTML_LIMITED_BOTS = new RegExp(
  `${NEXT_DEFAULT_HTML_LIMITED_BOTS}|${AI_CRAWLER_BOTS}`,
  "i",
);

// Retired published games keep a permanent home on the closest surviving game.
// Trace, Caravan and Budget were removed in May 2026; the others in August.
// Capital Match is not revived: since November 2026 its old URL points at Capital Quiz,
// the new practice game for the same "world capitals quiz" searches.
// Play, leaderboard, run and opengraph-image children follow the landing.
const RETIRED_GAMES: Record<string, string> = {
  countryle: "/games/geo-wordle",
  trace: "/games/geo-wordle",
  caravan: "/games/blind-pick",
  budget: "/games/stat-guesser",
  "capital-match": "/games/capital-quiz",
  blitz: "/games/flag-quiz",
  "population-sort": "/games/higher-or-lower",
  "risk-zone": "/games/higher-or-lower",
  "border-buddies": "/games/geo-wordle",
  borderline: "/games/geo-wordle",
  supremacy: "/games/country-draft",
  cluster: "/games",
  "odd-one-out": "/games",
  "continent-sprint": "/games",
  "country-streak": "/games",
};

const retiredGameRedirects = Object.entries(RETIRED_GAMES).flatMap(([slug, destination]) => [
  { source: `/games/${slug}`, destination, statusCode: 301 as const },
  { source: `/games/${slug}/:path*`, destination, statusCode: 301 as const },
]);

// World Draft and Country Draft were the same game described twice (Aug 2026): the cabinet
// draft now lives at /games/country-draft, the URL that already ranks, so /games/world-draft
// folds into it rather than splitting the search demand across two pages. /games/country-draft
// itself is never redirected — it keeps serving, with the new game on it.
const worldDraftRedirects = [
  { source: "/games/world-draft", destination: "/games/country-draft", statusCode: 301 as const },
  { source: "/games/world-draft/:path*", destination: "/games/country-draft", statusCode: 301 as const },
];

// Share pictures under their old addresses (24 December 2026). Next names the picture of a route inside a
// route group `opengraph-image-<suffix>`, and the suffix is a hash of the folder the route file lies in.
// The rebuild moved every such file under `(en)`, so every address that chats, directories and search
// engines had stored answered 404. Each old address answers with one permanent redirect to the picture
// the same page has now. `old` is the suffix the build before the rebuild handed out, `now` the one of
// the file named beside it; scripts/check-share-image-redirects.mjs computes both from the folders and
// fails when a route file moves again without its line here.
const MOVED_SHARE_IMAGES: readonly { at: string; old: string; now: string }[] = [
  { at: "/games/:slug", old: "12p48d", now: "454gy4" }, // (en)/(play)/games/[slug]
  { at: "/games/:slug/run/:runId", old: "zxndht", now: "av5rc4" }, // (en)/(app)/games/[slug]/run/[runId]
  { at: "/challenge/:token", old: "10qpog", now: "w6k0vn" }, // (en)/(app)/challenge/[token]
  { at: "/quiz/:slug", old: "s3z4ue", now: "7ovuqw" }, // (en)/(play)/quiz/[slug]
  { at: "/countries/:slug", old: "174w5s", now: "15xedp" }, // (en)/(seo)/countries/[slug]
  { at: "/lists/:slug", old: "15svwo", now: "1jc5bn" }, // (en)/(seo)/lists/[slug]
  { at: "/categories/:slug", old: "1gdvz4", now: "cil8d2" }, // (en)/(seo)/categories/[slug]
  { at: "/practice/europe-flags", old: "grkjcv", now: "12jgko" }, // (en)/(play)/practice/europe-flags
  { at: "/practice/urban-geography", old: "1kqou1", now: "vo77w3" }, // (en)/(seo)/practice/urban-geography
  { at: "/world-map-quiz", old: "a4u1w", now: "fv153a" }, // (en)/(play)/world-map-quiz
  { at: "/games-like-worldle", old: "aytvkw", now: "18v4di" }, // (en)/(seo)/games-like-worldle
];

const shareImageRedirects = MOVED_SHARE_IMAGES.map(({ at, old, now }) => ({
  source: `${at}/opengraph-image-${old}`,
  destination: `${at}/opengraph-image-${now}`,
  permanent: true,
}));

/** The suffix of the picture of a game's page today: (en)/(play)/games/[slug]. */
const GAME_IMAGE = MOVED_SHARE_IMAGES[0].now;

// The picture of a retired game is the picture of the game its address leads to; one that leads to the
// list of games shows the site's. Without this rule the address fell to the rule below and answered
// with a page where a picture was asked for.
const retiredImageRedirects = Object.entries(RETIRED_GAMES).map(([slug, destination]) => ({
  source: `/games/${slug}/:image(opengraph-image.*)`,
  destination: destination === "/games" ? "/opengraph-image" : `${destination}/opengraph-image-${GAME_IMAGE}`,
  permanent: true,
}));

// The account areas went with the accounts (October 2026). They answer permanently with the home of
// their language, so an old link counts for the home and is not kept as an address of its own.
const accountRedirects = ["", "/de"].flatMap((prefix) => ["/friends", "/friends/:path*", "/profile", "/profile/:path*", "/auth/:path*"].map((source) => ({
  source: `${prefix}${source}`,
  destination: prefix || "/",
  permanent: true,
})));

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  htmlLimitedBots: HTML_LIMITED_BOTS,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        source: '/clay/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        // The base map of the map games (scripts/build-map-files.mjs): named by content, so it never changes under a name.
        source: '/maps/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/design/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        // Long-cache the non-hashed static assets in /public. Hashed
        // /_next/static files already get immutable caching from Next.js.
        source: "/favicon.svg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // The apex is canonical; www served duplicates with a 200 (SEO audit, Aug 2026).
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.countrivo.com" }],
        destination: "https://countrivo.com/:path*",
        permanent: true,
      },
      { source: "/vs/:code", destination: "/games", permanent: true },
      // Europe's flags have stood under /practice since before there were quiz pages, and keep that address.
      { source: "/quiz/flags-of-europe", destination: "/practice/europe-flags", permanent: true },
      { source: "/de/quiz/flags-of-europe", destination: "/de/practice/europe-flags", permanent: true },
      // Before the rule of the retired games, which sends every other child of a retired game to its landing.
      ...retiredImageRedirects,
      ...shareImageRedirects,
      ...accountRedirects,
      ...worldDraftRedirects,
      ...retiredGameRedirects,
    ];
  },
};

export default nextConfig;
