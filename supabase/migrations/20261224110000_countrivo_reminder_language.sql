begin;

-- The daily reminder speaks the language of the phone (24 December 2026). Additive and idempotent:
-- tokens saved before this file keep working and read English until the app registers them again.
alter table public.countrivo_push_tokens
  add column if not exists language text not null default 'en';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'countrivo_push_tokens_language_check' and conrelid = 'public.countrivo_push_tokens'::regclass) then
    alter table public.countrivo_push_tokens
      add constraint countrivo_push_tokens_language_check check (language in ('en', 'de'));
  end if;
end
$$;

alter table public.countrivo_push_tokens enable row level security;
revoke all on public.countrivo_push_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.countrivo_push_tokens to service_role;
comment on table public.countrivo_push_tokens is 'Opt-in daily reminder tokens from the iOS app: APNs token, device id, IANA time zone, language of the phone (en or de), last local send date. No names or game data.';
comment on column public.countrivo_push_tokens.language is 'Language of the reminder text: de for a German phone or a German page at registration, otherwise en.';

commit;
