# Countrivo

Nine daily geography games and two practice drills. The October 2026 Table redesign
replaces the August K3 interface and the account-based play flow. Since the rebuild of
23 December 2026 the nine dailies are one table a day: every game stands in the same
frame, the site speaks English and German, and it has party rooms, a place of the week
and map quizzes.

@AGENTS.md

Current build contract: `docs/REDESIGN-IMPLEMENTATION.md` (its first section is the state
of the code). Visual reference:
https://www.figma.com/design/ZKNzvFolKFKjU2EVzWpCBY, pages 00 through 08.
`docs/REBUILD-BLUEPRINT.md` remains historical documentation; its account, Friends,
Shoot, black-card, old scoring and deployment restrictions are superseded.

## Stack

Next.js 16.2.1, React 19.2, strict TypeScript, Tailwind v4, Supabase Postgres,
Capacitor iOS wrapper, Vercel. Read the installed Next guides before coding.
No new dependencies without approval.

## Games

| Slug | Daily | Rules |
|---|---|---|
| country-draft | yes | Five rounds: take one of three countries with the first tap, then a person and a free cabinet job. Points revealed only after seating. Maximum 195. |
| geo-wordle | yes | Six country guesses with distance/bearing, an optional costed outline clue, then neighbour/capital discovery. |
| size-up | yes | Five pairs: one country stands at its true size, slide the second to the size it really has. Last pair double, maximum 600, target 420. |
| flag-mixer | yes | Five flags with one colour off: mix it back with hue, vividness and lightness. Last flag double, maximum 600, target 400. |
| pinpoint | yes | Place five countries on a map. Fifth round double, maximum 1,200. |
| flag-quiz | yes | Twenty-second sprint: as many flags as you can name, four names each, a wrong answer costs 2 s. Server clock, score = flags named, target 8. Days frozen under the old ten-flag quiz keep it. |
| higher-or-lower | yes | Ten calls, final three double, maximum 13. Practice remains a streak. |
| stat-guesser | yes | Five rulers with reference countries. Final round double, maximum 600. |
| blind-pick | yes | Eight countries into eight world rankings. Lower excess over the optimal assignment wins. |
| speed-flags | no | Thirty seconds, two answers, incorrect answers cost three seconds. |
| capital-quiz | no | Ten countries, four cities each, optionally one continent. Practice only. |

Use scripts to regenerate registry/data JSON. Do not revive retired game slugs.

## Architecture and persistence

Pure deterministic engines: `src/lib/game-logic/{slug}`. Inject RNG.
Per-game UI: `src/games/{slug}`; host is the client boundary.
One frame for every game: `src/features/play/shell` (`PlayShell`: the chain of nine, the
game, today's board, the next game) and `src/features/play/result`. A host hands its
session (`useGameSession`, or `useQuickSession` for Higher or Lower, Flag Quiz and Stat
Guesser) and its board to `PlayShell`; it draws no bar, board, result or next card itself.
A move answers with the board only: no `revalidatePath` in a move. `day-moves.ts`, `day-stamp.ts`
and `day-fresh.tsx` in `src/features/play` ask again for a page older than the browser's own moves.
Styles of the frame and the games come from two bundles, `src/features/play/board.css` and
`src/games/games.css`; a component never imports its own file (`check-first-screen.mjs`).
The day across the nine games: `src/lib/day-table.ts`, `src/server/day-table.ts`, `src/types/day.ts`.
Size Up and Flag Mixer share the estimate session family: `src/server/estimate-sessions.ts`,
`src/app/actions/estimate-session.ts`, `src/features/play/estimate-remote-host.tsx`,
`src/games/estimate-slide.ts` (how both games' sliders follow a finger).

The nine dailies send decisions to server actions; Flag Quiz moves are stamped with the server receipt time. The server owns the
full solution, commits an action exactly once at the expected revision, and returns
only a sanitized view. Stale requests return the already committed result. Never
serialize future countries, fits, answers, map targets or engine seeds to the client.
Speed Flags and Capital Quiz are local practice, replay-validated on save.

A signed HttpOnly device cookie replaces player accounts. Results save automatically.
Publishing a name is optional after a daily game. No player sign-in, profile or Friends
navigation. The owner admin secret is separate from player identity.
A finished daily stands on that day's board as Guest until its player types a name into
the own row. `/you` shows a device its own days; a transfer code moves them to another device.

Two languages: English keeps every address, German lives under `/de` with the same slugs
(`src/app/(en)`, `src/app/de`, `src/proxy.ts`). Texts are `Localized<T>` records beside
their component; `src/i18n` holds the locale helpers, the context (`useText`, `useLocale`,
`useLocalePath`), number and date formats and the German country, capital and region names.
A missing German line does not build. Stored data holds no German.

Party rooms (`/party`, `src/features/party`, `src/lib/party`, `src/server/party.ts`) are
private rounds by room code, polled through server actions; nothing of them reaches runs or
leaderboards. The place of the week (`/weekly`, `src/features/weekly`, `src/server/weekly.ts`,
`src/data/weekly-places.json` from `scripts/build-weekly-places.mjs`) is one guess per device
from Friday to Sunday. Map quizzes live in `src/features/quiz` (`/quiz`, `/world-map-quiz`).

Current tables are isolated `countrivo_*` tables in the configured FizzAI project.
Use `gameDatabase()` server-side and `COUNTRIVO_SUPABASE_SERVICE_KEY`, never an
unrelated globally exported service key. Never put credentials in tracked files.
Historical tables/accounts in the previous project are untouched.

Daily seeds use server-secret HMAC per slug/date/edition. Full daily board snapshots
are immutable. Archives read snapshots and reject dates at or after today. Today is
Europe/Berlin. Practice excludes current daily draft countries and relevant targets.

## UI

One light theme, paper ground, Erode headings/numerals, system body, one ember accent.
Colors and sizes live in `src/styles/tokens.css`. The muted text token is #6a6b65.
Shared components are in `src/ui`, page features in `src/features`; there is no `src/components`.
Every page writes its content into one `PageMain` with `SiteFoot` beside it, names a game through
`GameName`, and links through `src/ui/link.tsx` or `navigation-link.tsx`, which fetch nothing ahead
unless told to. Fields and quiet buttons carry an edge of `--color-ctl-line`.
A board takes its height from `--table-h`, never from the window, and hears keys through
`useWindowKey` (`src/features/play/keys.ts`), never through a listener of its own.
Clay assets and stop-motion states live in `public/clay`. The Figma tray/map/footer exports
in `public/design` are kept, but no page loads them since the rebuild. Motion respects reduced motion.

Every route includes complete first HTML. No loading.tsx, skeleton, spinner, mounted
blank gate or theme toggle. Every apparent control works; touch targets at least 44 px.
No decorative emoji, em dashes or exclamation marks in system copy. Clipboard share
grids are the exception. Real counts and ranks exclude labelled simulated rivals.

## Verification and release

Run `npm run typecheck`, `npm run lint`, `npm run check:theme`, `npm run check:contracts`,
`npm run check:draft`, `npm run check:estimate` (Size Up and Flag Mixer: engines, sessions,
sliders, import graph), geography/discovery checks and `npm run build`.
`npm run check:render`, `npm run check:day-strip` and `npm run check:auto-advance` take
`PLAYWRIGHT_MODULE` pointing to an already installed playwright-core module; the last two
also read `COUNTRIVO_QA_BASE` and answer or abort every POST themselves. Use them for regression, and Chrome extension Computer Use
for visual walkthroughs. Inspect screenshots, not just HTTP/DOM assertions.

Every check script is listed in `scripts/checks.tsv` with what it needs. `npm run check`
runs the group `static` (no server, database or browser); `npm run check:all -- pw|server|prod`
runs a browser group with `PLAYWRIGHT_MODULE`, and for `server` and `prod` with
`COUNTRIVO_QA_BASE` on localhost (`prod` after a build: `npm run check:frame` reads `.next`).
The group `never` writes to the production database or calls an outside service: the runner
refuses it. A local server writes to the real database unless its POSTs are stopped; the
browser checks stop them themselves. A new check script must be added to the list.

Deploy with `vercel --prod --yes`, verify Ready and countrivo.com, then push main
when authorized. Future board replacement is queued for the next Berlin day;
never reset someone's committed current-day run as a routine deployment step.

## Computer Use

When computer use is needed, always use Claude's Google Chrome extension (skill `claude-in-chrome`, tools `mcp__claude-in-chrome__*`), not Orca Computer Use. Use Orca Computer Use only for native desktop apps that cannot be reached in the browser. Keep Playwright for repeatable regression tests. This applies across all projects, see `~/.claude/CLAUDE.md`. Always on the MacBook with the M1 Max, never the one with the M5: that file has the steps to select it.
