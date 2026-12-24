Scaffold a new Countrivo game: $ARGUMENTS

Read `CLAUDE.md` and `AGENTS.md` first; the closest example of a daily is `size-up`, of a practice drill `capital-quiz`.

1. **Rules**: `src/lib/game-logic/$ARGUMENTS/`
   - Pure functions, the RNG comes in as a parameter, no React, no side effects
   - Every number of the rules in one place, so that texts and checks read it from there

2. **Game**: `src/games/$ARGUMENTS/`
   - `module.ts`, `codec.ts`, `board.tsx`, `result.tsx`, `story.tsx`, `run-detail.tsx`, `host.tsx`, one stylesheet
   - `host.tsx` is the only "use client" file; the board sits in `PlayShell`, its button in `PlayDock`
   - Text in both languages through `useText({ en, de })`

3. **Session** (dailies): the server owns the solution and returns a sanitized view
   - A new family or an existing one in `src/server/`, its action in `src/app/actions/`
   - Never send future rounds, answers, targets or seeds to the browser

4. **Registry**: the entry comes from the script that writes `src/data/game-registry.json`, never by hand
   - Then `src/games/registry.ts`, `src/games/types.ts`, `src/content/games.ts`, `src/content/table.ts`, `src/lib/seo/game-copy.ts`
   - `rg "size-up" src -l` lists every place that has to know the slug

5. **Checks**: a `scripts/check-$ARGUMENTS.ts` for the rules, one line for it in `scripts/checks.tsv`

Pages, results, leaderboard and sharing need no new files: they read the registry.

Afterwards run `npm run typecheck`, `npm run lint` and `node scripts/check-all.mjs static`.
