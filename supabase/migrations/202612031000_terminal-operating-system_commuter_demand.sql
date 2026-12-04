-- Terminal Operating System: commuter demand plan, live supply and shortage alerts.
--
-- Steps 1-4 of the City PUV journey, on top of commuter tracking (202611191000):
--   1 Supply      units inside the terminal per route, live: plates read at a
--                 commuter entry camera with no exit read after it.
--   2 Demand      tos.commuter_demand, uploaded by staff (pasted from the demand
--                 sheet): route, day type, hour, pax per hour, planned headway
--                 and unit capacity. There are no people counters yet.
--   3 Matching    tos_commuter_live() compares the plan for this hour with what
--                 the cameras saw in the last 60 minutes and flags routes short of units.
--   4 Pax info    the same function feeds the commuter display board.
--
-- PITX's planning formulas (from the demand sheet), per route and hour:
--   arrival rate     lambda = pax per hour / 60                       (pax/min)
--   queue length     Q = lambda x headway                              (pax)
--   queue space      Q x sqm per pax (0.45, rule commuter_sqm_per_pax)  (sqm)
--   leftover queue   max(0, Q - unit capacity)                         (pax)
--   extra space      leftover x sqm per pax                            (sqm)
--   wait             headway / 2 + (leftover / capacity) x headway     (min)
-- Worked out with the planned headway and again with the actual headway
-- (60 / dispatches in the last hour). Values are exact; pages round for display.
--
-- Status per route this hour:
--   units needed per hour = ceil(pax per hour / capacity)
--   short   dispatched in the last 60 min + units waiting inside < units needed
--   watch   dispatched < needed, but enough units are waiting inside
--   ok      dispatched >= needed
--   no plan no demand row for this route and hour

alter table tos.rules add column if not exists commuter_sqm_per_pax numeric(5,2) not null default 0.45
  check (commuter_sqm_per_pax > 0 and commuter_sqm_per_pax < 10);
-- The demand sheet sometimes rounds the arrival rate up before working out the queue
-- (e.g. 79 pax/hr -> 2 pax/min, not 1.3). Off = exact; on = round up, as the sheet does.
alter table tos.rules add column if not exists commuter_round_lambda boolean not null default false;

-- Staff: square metres per waiting passenger, and the rounding switch.
create or replace function public.tos_commuter_set_options(p_sqm_per_pax numeric, p_round_lambda boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can change commuter settings'; end if;
  if p_sqm_per_pax is null or p_sqm_per_pax <= 0 or p_sqm_per_pax >= 10 then
    raise exception 'Space per passenger must be above 0 and below 10 sqm';
  end if;
  update tos.rules set commuter_sqm_per_pax = p_sqm_per_pax, commuter_round_lambda = coalesce(p_round_lambda, false),
                       updated_at = now(), updated_by = auth.uid()
   where id = 1;
  return jsonb_build_object('sqm_per_pax', p_sqm_per_pax, 'round_lambda', coalesce(p_round_lambda, false));
end $$;
revoke all on function public.tos_commuter_set_options(numeric, boolean) from public, anon;
grant execute on function public.tos_commuter_set_options(numeric, boolean) to authenticated;

create table if not exists tos.commuter_demand (
  route         text not null,
  day_type      text not null default 'all' check (day_type in ('all', 'weekday', 'weekend')),
  hour          smallint not null check (hour between 0 and 23),
  pax_per_hour  int not null check (pax_per_hour >= 0),
  headway_min   numeric(6,1) not null check (headway_min > 0),
  capacity      int not null check (capacity > 0),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references auth.users(id) on delete set null,
  primary key (route, day_type, hour)
);
alter table tos.commuter_demand enable row level security;
drop policy if exists "staff can read" on tos.commuter_demand;
create policy "staff can read" on tos.commuter_demand for select to authenticated using ((select public.is_staff()));
create index if not exists commuter_demand_updated_by_idx on tos.commuter_demand (updated_by);

-- The plan, as stored.
create or replace function public.tos_commuter_demand()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, tos
as $$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can open the Terminal Operating System'; end if;
  return jsonb_build_object(
    'sqm_per_pax', (select commuter_sqm_per_pax from tos.rules where id = 1),
    'round_lambda', (select commuter_round_lambda from tos.rules where id = 1),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
               'route', route, 'day_type', day_type, 'hour', hour, 'pax_per_hour', pax_per_hour,
               'headway_min', headway_min, 'capacity', capacity, 'updated_at', updated_at)
             order by route, day_type, hour), '[]') from tos.commuter_demand));
end $$;
revoke all on function public.tos_commuter_demand() from public, anon;
grant execute on function public.tos_commuter_demand() to authenticated;

-- Save the uploaded plan. p_rows: [{route, day_type, hour, pax_per_hour, headway_min, capacity}, ...]
-- p_replace = true clears the old plan first; otherwise rows are added or updated.
create or replace function public.tos_commuter_set_demand(p_rows jsonb, p_replace boolean default false)
returns int
language plpgsql
security definer
set search_path = public, tos
as $$
declare
  n int;
  bad text;
begin
  if not public.is_staff() then raise exception 'Only terminal staff can change the demand plan'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Send the plan as a list of rows'; end if;

  select format('row %s', i) into bad
    from jsonb_array_elements(p_rows) with ordinality x(r, i)
   where coalesce(trim(r ->> 'route'), '') = ''
      or (r ->> 'hour') !~ '^\d{1,2}$' or (r ->> 'hour')::int > 23
      or (r ->> 'pax_per_hour') !~ '^\d+$'
      or (r ->> 'headway_min') !~ '^\d+(\.\d+)?$' or (r ->> 'headway_min')::numeric <= 0
      or (r ->> 'capacity') !~ '^\d+$' or (r ->> 'capacity')::int <= 0
      or coalesce(r ->> 'day_type', 'all') not in ('all', 'weekday', 'weekend')
   limit 1;
  if bad is not null then
    raise exception 'The plan has a row TOS cannot read (%): each row needs a route, an hour 0-23, pax per hour, a headway above 0 and a capacity above 0', bad;
  end if;

  if p_replace then delete from tos.commuter_demand; end if;
  insert into tos.commuter_demand (route, day_type, hour, pax_per_hour, headway_min, capacity, updated_by)
  select upper(trim(r ->> 'route')), coalesce(r ->> 'day_type', 'all'), (r ->> 'hour')::smallint,
         (r ->> 'pax_per_hour')::int, (r ->> 'headway_min')::numeric, (r ->> 'capacity')::int, auth.uid()
    from jsonb_array_elements(p_rows) r
  on conflict (route, day_type, hour) do update
    set pax_per_hour = excluded.pax_per_hour, headway_min = excluded.headway_min, capacity = excluded.capacity,
        updated_at = now(), updated_by = excluded.updated_by;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.tos_commuter_set_demand(jsonb, boolean) from public, anon;
grant execute on function public.tos_commuter_set_demand(jsonb, boolean) to authenticated;

-- Live supply, plan and shortage per commuter route, for staff and the display board.
create or replace function public.tos_commuter_live(p_include_tests boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, tos
as $$
declare
  now_m  timestamptz := now();
  local  timestamp := now() at time zone 'Asia/Manila';
  hr     int := extract(hour from local)::int;
  dtype  text := case when extract(isodow from local) >= 6 then 'weekend' else 'weekday' end;
  sqm    numeric := (select commuter_sqm_per_pax from tos.rules where id = 1);
  rnd    boolean := (select commuter_round_lambda from tos.rules where id = 1);
begin
  if not public.is_staff() then raise exception 'Only terminal staff can open the Terminal Operating System'; end if;

  return (
    with mf as (
      select plate_no, route from public.tos_vehicle_masterfile()
    ), raw as (
      select r.plate, r.gate_id, r.created_at, g.direction,
             coalesce(cp.route, mf.route) as route,
             lag(r.created_at) over (partition by r.plate, r.gate_id order by r.created_at) as prev_at,
             row_number() over (partition by r.plate order by r.created_at desc) as rn
        from tos.commuter_reads r
        join tos.gates g on g.id = r.gate_id
        left join tos.commuter_plates cp on cp.plate = r.plate
        left join mf on mf.plate_no = r.plate
       where r.created_at >= now_m - interval '8 hours'
         and (p_include_tests or not r.is_test)
    ), inside as (            -- a unit is inside if its latest read is at an entry lane (within 8 h)
      select coalesce(route, '') as route, count(*) as units, min(created_at) as oldest_at,
             (array_agg(plate order by created_at))[1] as next_plate
        from raw where rn = 1 and direction = 'entry' group by 1
    ), disp as (              -- dispatches in the last 60 minutes, same 10-minute repeat rule
      select coalesce(route, '') as route, count(*) as n, max(created_at) as last_at
        from raw
       where direction = 'exit' and created_at >= now_m - interval '60 minutes'
         and (prev_at is null or created_at - prev_at > interval '10 minutes')
       group by 1
    ), plan as (
      select distinct on (route) route, pax_per_hour, headway_min, capacity
        from tos.commuter_demand
       where hour = hr and day_type in (dtype, 'all')
       order by route, (day_type = dtype) desc
    ), routes as (
      select route from plan union select route from inside union select route from disp
    ), calc as (
      select r.route,
             coalesce(i.units, 0) as units_inside, i.next_plate, i.oldest_at,
             coalesce(d.n, 0) as dispatched_60, d.last_at as last_dispatch_at,
             p.pax_per_hour, p.headway_min, p.capacity,
             case when rnd then ceil(p.pax_per_hour / 60.0) else p.pax_per_hour / 60.0 end as lambda,
             case when coalesce(d.n, 0) > 0 then 60.0 / d.n end as actual_headway
        from routes r
        left join inside i on i.route = r.route
        left join disp d on d.route = r.route
        left join plan p on p.route = r.route
    ), calc2 as (
      select c.*,
             c.lambda * c.headway_min as queue_planned,
             c.lambda * coalesce(c.actual_headway, 60) as queue_actual,
             ceil(c.pax_per_hour::numeric / nullif(c.capacity, 0)) as units_needed
        from calc c
    )
    select jsonb_build_object(
      'now', now_m, 'hour', hr, 'day_type', dtype, 'sqm_per_pax', sqm, 'round_lambda', rnd, 'include_tests', p_include_tests,
      'has_plan', exists (select 1 from tos.commuter_demand),
      'routes', (select coalesce(jsonb_agg(jsonb_build_object(
          'route', nullif(c.route, ''),
          'units_inside', c.units_inside, 'next_plate', c.next_plate, 'oldest_inside_at', c.oldest_at,
          'dispatched_60', c.dispatched_60, 'last_dispatch_at', c.last_dispatch_at,
          'actual_headway', round(c.actual_headway, 1),
          'plan', case when c.pax_per_hour is null then null else jsonb_build_object(
              'pax_per_hour', c.pax_per_hour, 'headway_min', c.headway_min, 'capacity', c.capacity,
              'lambda', round(c.lambda, 2),
              'queue', round(c.queue_planned, 1),
              'queue_sqm', round(c.queue_planned * sqm, 1),
              'leftover', round(greatest(0, c.queue_planned - c.capacity), 1),
              'extra_sqm', round(greatest(0, c.queue_planned - c.capacity) * sqm, 1),
              'wait', round(c.headway_min / 2 + greatest(0, c.queue_planned - c.capacity) / c.capacity * c.headway_min, 1),
              'units_needed', c.units_needed) end,
          'actual', case when c.pax_per_hour is null then null else jsonb_build_object(
              'queue', round(c.queue_actual, 1),
              'queue_sqm', round(c.queue_actual * sqm, 1),
              'leftover', round(greatest(0, c.queue_actual - c.capacity), 1),
              'extra_sqm', round(greatest(0, c.queue_actual - c.capacity) * sqm, 1),
              'wait', case when c.actual_headway is null then null else
                       round(c.actual_headway / 2 + greatest(0, c.queue_actual - c.capacity) / c.capacity * c.actual_headway, 1) end) end,
          'units_short', case when c.pax_per_hour is null then null
                              else greatest(0, c.units_needed - c.dispatched_60 - c.units_inside) end,
          'status', case when c.pax_per_hour is null then 'no_plan'
                         when c.dispatched_60 >= c.units_needed then 'ok'
                         when c.dispatched_60 + c.units_inside >= c.units_needed then 'watch'
                         else 'short' end)
        order by case when c.pax_per_hour is null then 3
                      when c.dispatched_60 + c.units_inside < c.units_needed then 0
                      when c.dispatched_60 < c.units_needed then 1 else 2 end,
                 c.route), '[]') from calc2 c)
    )
  );
end $$;
revoke all on function public.tos_commuter_live(boolean) from public, anon;
grant execute on function public.tos_commuter_live(boolean) to authenticated;
