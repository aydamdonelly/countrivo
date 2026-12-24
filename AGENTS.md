<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Architecture Rules

- Game logic MUST be pure functions in `src/lib/game-logic/{slug}/`. No React imports. No side effects.
- Game UI MUST live in `src/games/{slug}/` as module.ts, codec.ts, board.tsx, story.tsx, run-detail.tsx, host.tsx (result.tsx, no-script.tsx and words where a game needs them). The host is the "use client" file; the two local drills (speed-flags, capital-quiz) also mark their board, and `src/games/_shared/option-list.tsx` is a client component.
- Every game stands in one frame: the host gives its session and its board to `PlayShell` (`src/features/play/shell`). A game draws no bar, no leaderboard, no result screen and no next-game card of its own; its `story.tsx` says what the result screen tells.
- Two languages. Every text a player sees is a `Localized<T>` record with `en` and `de` (`src/i18n/locale.ts`), read with `useText` in client components and by `locale` prop on the server. Links go through `useLocalePath` or the locale helpers, never a hand-written `/de`. No German in stored data.
- Game engines take an RNG function as parameter — never call Math.random() directly.
- All server mutations go through server actions in `src/app/actions/`. No API routes (no route.ts).
- New games MUST be registered in `src/games/registry.ts` and `src/data/game-registry.json`.
- Data loading goes through `src/lib/data/loader.ts` — never import JSON directly in components.

## Code Quality

- TypeScript strict mode. No `any`. No unsafe `as` casts.
- Prefer `interface` for object shapes, `type` for unions/aliases.
- Tailwind v4: use the theme variables from `src/styles/tokens.css` (var(--color-ink), var(--color-ember)), never a raw hex or an arbitrary value.
- No new dependencies without explicit approval. The bundle is intentionally minimal.
- No third-party UI libraries (no shadcn, no MUI, no Chakra). Custom components only.

## Anti-Patterns — NEVER Do These

- Do NOT create API route handlers (route.ts). Use server actions.
- Do NOT use Math.random() in game logic. Use seeded RNG from mulberry32.
- Do NOT edit JSON data files by hand. Run the scripts.
- Do NOT add "use client" to page.tsx files. They are server components.
- Do NOT import `src/server/*` or `gameDatabase()` in client components. There is no `@/lib/supabase` client any more.
- Do NOT store game state in global variables. State is a reducer over the game module.
- Do NOT add a loading.tsx, a skeleton, a spinner or a mounted gate. Every route's first HTML is its final layout.
- Do NOT import from `src/components`, `src/hooks/use-daily-*` or a per-slug route folder. They were deleted in the rebuild. Shared components are in `src/ui`, page features in `src/features`.
- Do NOT add a check script without listing it in `scripts/checks.tsv`.

## Commit Style

Narrative, feature-focused messages. Examples from history:
- "Release 1: Truth Layer — auth, persistence, daily lock, real leaderboards"
- "Ingame juice + result screen overhaul for competitive game feel"
- "Full codebase audit: security hardening, UX polish, accessibility, performance"
