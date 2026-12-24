# Architecture Rules

## Game Pattern (mandatory for all games)
- Logic: `src/lib/game-logic/{slug}/` — pure functions, seeded RNG parameter, no React
- UI: `src/games/{slug}/` — module.ts, codec.ts, board.tsx, story.tsx, run-detail.tsx, host.tsx; the host is the client boundary
- Frame: every host renders `PlayShell` from `src/features/play/shell` with its session (`useGameSession` or `useQuickSession`); bar, today's board, result and next game belong to the frame
- Route: one dynamic route for all games, `src/app/(en)/(play)/games/[slug]` and `src/app/de/(play)/games/[slug]` — server components; no per-slug route folder
- Registry: every game has an entry in `src/games/registry.ts` and `src/data/game-registry.json`

## Server Components by Default
- Only add "use client" to components that need state, effects, or browser APIs
- page.tsx files are ALWAYS server components
- Server actions in `src/app/actions/` with "use server" directive
- No API route handlers (route.ts) — use server actions
- No loading.tsx, skeleton, spinner or mounted gate: the first HTML of a route is its final layout

## Two Languages
- English at the root, German under `/de` with the same slugs: `src/app/(en)`, `src/app/de`, `src/proxy.ts`
- Texts are `Localized<T>` records (`src/i18n/locale.ts`) beside their component; helpers, context, formats and German names in `src/i18n`
- Pages that exist in German are listed in `src/i18n/locale.ts`; everything else is English only

## Data Flow
- Static data: `src/data/*.json` -> `src/lib/data/loader.ts` -> game engines
- Never import JSON directly in components — use the loader
- Never edit JSON by hand — use `scripts/`
- The day across the nine games: `src/server/day-table.ts` reads it, `src/lib/day-table.ts` computes it, `src/types/day.ts` describes it
