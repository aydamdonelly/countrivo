Review recent changes against Countrivo quality standards.

Run `git diff HEAD~1` (or the appropriate range) and evaluate against:

- [ ] TypeScript strict: no `any`, no unsafe `as` casts
- [ ] Server/client boundary: "use client" only where needed, no server imports in client code
- [ ] Game logic purity: no React imports in `src/lib/game-logic`, RNG passed as parameter
- [ ] Secrecy: no answer, target, future round or seed of a daily in anything the browser receives
- [ ] Data integrity: JSON files not edited by hand
- [ ] Design tokens: theme variables from `src/styles/tokens.css`, not hardcoded colors
- [ ] Both languages: every visible text has English and German, no emoji, em dash or exclamation mark
- [ ] Database: `gameDatabase()` on the server only, never in a client file
- [ ] `npm run typecheck`, `npm run lint`, `node scripts/check-all.mjs static` and `npm run build` pass
- [ ] No new dependencies added without reason
- [ ] No unnecessary "use client" directives on server components

Report findings with file paths and line numbers.
