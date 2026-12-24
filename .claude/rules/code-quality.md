# Code Quality

## TypeScript
- Strict mode is ON. No `any`. No unsafe `as` casts.
- Prefer `interface` for object shapes, `type` for unions/aliases.
- Export shared types from `src/types/` — don't define inline in components.

## React
- No class components. Functions only.
- Game state is a reducer over the game module (`module.ts`); the server owns it for the nine dailies.
- Reusable behavior: hooks in `src/hooks/`, session hooks in `src/features/play`.
- No third-party UI libraries. All components are custom and live in `src/ui`.

## Tailwind CSS 4
- Design tokens live in `src/styles/tokens.css` (`@theme` block).
- Use semantic tokens: var(--color-ink), var(--color-ember), var(--ease-out), etc.
- No hardcoded colors in className strings or stylesheets; `npm run check:theme` holds this.

## Imports
- Use `@/*` alias (maps to `src/*`). Never use relative paths like `../../`.
- Group: React -> Next -> third-party -> @/lib -> @/ui and @/features -> @/types -> local.

## Checks
- `npm run typecheck`, `npm run lint`, `npm run check` (every check that needs no server).
- Every check script is listed in `scripts/checks.tsv`.
