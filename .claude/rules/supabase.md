# Supabase Patterns

## Client Selection
- One client: `gameDatabase()` from `src/server/anonymous-identity.ts`, server-side only, with `COUNTRIVO_SUPABASE_SERVICE_KEY`
- No browser client, no Supabase auth, no Realtime. `src/lib/supabase` is gone
- NEVER import `src/server/*` in "use client" files

## Server Actions
- No accounts: the player is the signed HttpOnly device cookie, read on the server
- Return typed results: `{ success: boolean; data?: T; error?: string }`
- Location: `src/app/actions/`
- Always add "use server" directive at top of file

## Tables
- Only the isolated `countrivo_*` tables and functions; migrations in `supabase/migrations`
- Never change the shape of stored data or an applied migration; add a new migration

## Party rooms
- `src/server/party.ts`, `src/app/actions/party.ts`, `src/lib/party`; tables `countrivo_party_*`
- A room is polled through a server action, not through Realtime
- Room codes: 4 letters from `BCDFGHJKMNPQRSTVWXYZ` (`src/lib/party/code.ts`)
- Nothing of a party reaches runs or leaderboards
