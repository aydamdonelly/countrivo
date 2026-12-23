-- Size Up and Flag Mixer join the slug lists of usage events and game-scoped feedback.
-- Idempotent: every constraint is dropped if present and re-created with the full list.
-- Apply before the deploy that makes both games dailies. It only widens three checks, so the
-- code that is live before the deploy is unaffected.
-- Runs and boards need nothing here: countrivo_runs.game_slug and countrivo_boards.game_slug
-- carry no check constraint, and the run usage trigger swallows its own errors.
begin;

alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_game_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_game_check
  check (game in ('country-draft','blind-pick','higher-or-lower','pinpoint','geo-wordle','stat-guesser','flag-quiz','speed-flags','size-up','capital-quiz','flag-mixer'));

alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_target_game_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_target_game_check
  check (target_game in ('country-draft','blind-pick','higher-or-lower','pinpoint','geo-wordle','stat-guesser','flag-quiz','speed-flags','size-up','capital-quiz','flag-mixer'));

alter table public.countrivo_site_feedback drop constraint if exists countrivo_site_feedback_game_slug_check;
alter table public.countrivo_site_feedback add constraint countrivo_site_feedback_game_slug_check
  check (game_slug in ('country-draft','blind-pick','higher-or-lower','pinpoint','geo-wordle','stat-guesser','flag-quiz','speed-flags','size-up','capital-quiz','flag-mixer'));

commit;
