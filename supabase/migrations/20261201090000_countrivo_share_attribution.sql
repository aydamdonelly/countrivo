-- Share attribution (growth roadmap C). Shared links carry `?via=share|day|challenge|streak|week`;
-- the browser counts the arrival once as a `share_arrival` usage event whose action is that source,
-- then strips the parameter. The summary gains a `shares` list: visits per landing game and the
-- runs those browsers started or finished afterwards, per played game.
-- Apply before (or with) the deploy that ships the client. Until then the server action records
-- these events in a separate batch, so a rejection drops only them.
begin;

alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_event_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_event_check check(event in('page_view','navigation','game_switch','leaderboard_open','entry_manage','entry_action','disclosure','game_control','share_intent','share_result','feedback_open','feedback_submit','feedback_result','feedback_close','game_start','game_action','game_complete','name_saved','feedback_saved','feedback_vote','share_arrival'));
alter table public.countrivo_usage_events drop constraint if exists countrivo_usage_events_action_check;
alter table public.countrivo_usage_events add constraint countrivo_usage_events_action_check check(action in('day','result','challenge','game','site','save_name','change_name','restore_guest','cancel','country_flag','score_details','run_details','history','week','yesterday','world','hint','bonus','replay','next','retry','statistics','open','appoint','guess','drop','answer','lock','place','undo','reveal','commit','timed_round','upvote','downvote','remove_vote','share','streak'));
create index if not exists countrivo_usage_share_arrivals on public.countrivo_usage_events(created_at desc) include (device_id,game,action) where event='share_arrival';

create or replace function public.countrivo_record_usage(p_device uuid,p_events jsonb)
returns void language plpgsql security invoker set search_path=public as $$
declare item jsonb;
begin
  if p_device is null or jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events) not between 1 and 32 then raise exception 'usage_invalid'; end if;
  perform public.countrivo_maintain_usage();
  perform pg_advisory_xact_lock(hashtextextended('usage|'||p_device::text,0));
  if (select count(*) from public.countrivo_usage_events where device_id=p_device and source<>'server' and created_at>now()-interval '1 hour')>=2000 then raise exception 'usage_rate_limited'; end if;
  for item in select value from jsonb_array_elements(p_events) loop
    if item->>'event' not in ('page_view','navigation','game_switch','leaderboard_open','entry_manage','entry_action','disclosure','game_control','share_intent','share_result','feedback_open','feedback_submit','feedback_result','feedback_close','share_arrival') then raise exception 'usage_invalid'; end if;
    if coalesce(item->>'source','other')='server' then raise exception 'usage_invalid'; end if;
    if item->>'event'='share_arrival' and coalesce(item->>'action','') not in ('share','day','challenge','streak','week') then raise exception 'usage_invalid'; end if;
    insert into public.countrivo_usage_events(event_key,device_id,event,game,mode,source,target,target_game,outcome,action)
    values ('client:'||(item->>'id')::uuid::text,p_device,item->>'event',item->>'game',item->>'mode',coalesce(item->>'source','other'),item->>'target',item->>'targetGame',item->>'outcome',item->>'action')
    on conflict(event_key) do nothing;
  end loop;
end;
$$;
revoke all on function public.countrivo_record_usage(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.countrivo_record_usage(uuid,jsonb) to service_role;

create or replace function public.countrivo_usage_summary(p_days integer default 7)
returns jsonb language sql volatile security invoker set search_path=public as $$
select public.countrivo_maintain_usage();
with recent as (
  select * from public.countrivo_usage_events where created_at>=now()-make_interval(days=>greatest(1,least(p_days,90)))
), counts as (
  select event,game,mode,source,action,outcome,target,target_game,count(*) as total
  from recent group by event,game,mode,source,action,outcome,target,target_game
), runs as (
  select game_slug as game,mode,count(*) filter(where revision>0 or status='complete') as started,
    count(*) filter(where status='complete') as completed,
    count(*) filter(where status='open' and revision>0) as unfinished,
    round(avg(score_raw) filter(where status='complete'),1) as average_score
  from public.countrivo_runs where started_at>=now()-make_interval(days=>greatest(1,least(p_days,90))) group by game_slug,mode
), arrivals as (
  select device_id,min(created_at) as arrived from recent where event='share_arrival' group by device_id
), share_visits as (
  select game,count(*) as visits,count(distinct device_id) as visitors from recent where event='share_arrival' group by game
), share_plays as (
  -- Authoritative server run events of browsers after their first share arrival in this period.
  select e.game,count(distinct e.run_id) filter(where e.event='game_start') as started,
    count(distinct e.run_id) filter(where e.event='game_complete') as completed
  from recent e join arrivals a on a.device_id=e.device_id and e.created_at>=a.arrived
  where e.source='server' and e.event in('game_start','game_complete') and e.game is not null
  group by e.game
), shares as (
  select coalesce(v.game,p.game) as game,coalesce(v.visits,0) as visits,coalesce(v.visitors,0) as visitors,
    coalesce(p.started,0) as started,coalesce(p.completed,0) as completed
  from share_visits v full join share_plays p on coalesce(v.game,'')=p.game
)
select jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(counts) order by total desc) from counts),'[]'::jsonb),
  'runs',coalesce((select jsonb_agg(to_jsonb(runs) order by started desc) from runs),'[]'::jsonb),
  'shares',coalesce((select jsonb_agg(to_jsonb(shares) order by visits desc,started desc) from shares),'[]'::jsonb),
  'devices',(select count(distinct device_id) from recent),'received',(select count(*) from recent),
  'first_event',(select min(created_at) from public.countrivo_usage_events));
$$;
revoke all on function public.countrivo_usage_summary(integer) from public, anon, authenticated;
grant execute on function public.countrivo_usage_summary(integer) to service_role;

notify pgrst,'reload schema';
commit;
