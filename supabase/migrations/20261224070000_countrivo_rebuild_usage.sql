-- The rebuild counts four new places (You, This week's place, Party, Quiz) and what is done on them.
-- Idempotent and purely widening: every constraint is dropped if present and re-created with the full
-- list, so the code that is live before the deploy is unaffected. Apply it before the deploy.
-- With the lock timeout the file gives up after three seconds instead of queueing the usage rows of
-- running games behind it; nothing is changed then, and it can simply be run again.
begin;
set local lock_timeout = '3s';

alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_target_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_target_check
  check (target in ('home','play','game','leaderboard','practice','archive','world','countries','stats','lists','support','about','legal','feedback','other','week','party','you','quiz'));

alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_action_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_action_check
  check (action in ('day','result','challenge','game','site','save_name','change_name','restore_guest','cancel','country_flag','score_details','run_details','history','week','yesterday','world','hint','bonus','replay','next','retry','statistics','open','appoint','guess','drop','answer','lock','place','undo','reveal','commit','timed_round','upvote','downvote','remove_vote','share','streak','language','sound','story','zoom','remind','remind_later','place_guess','room_open','room_join','room_start','room_again','show_code','use_code','forget'));

commit;
