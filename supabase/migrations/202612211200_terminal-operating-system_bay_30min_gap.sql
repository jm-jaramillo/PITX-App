-- Provincial bays: departures on the same bay must be at least 30 minutes apart.
--
-- Trip Scheduling books in 15-minute slots (bookings.slot 0-95). A departure holds its bay for
-- 30 minutes, so a time like 11:15 is fine, but the next departure on that bay must be 11:45 or
-- later: at most 2 departures per bay per hour. In slot numbers: two bookings on one bay and date
-- must be at least 2 slots apart. Before this, only the exact same slot was blocked.
--
-- 1. pick_balanced_bay: never proposes a bay that has a pending/approved trip within 15 minutes.
-- 2. repick_conflicting_bay_proposals: when a trip is approved, pending proposals on that bay
--    within 15 minutes get a new bay (not only those in the same slot).
-- 3. New trigger: an approved trip cannot be put on a bay that already has an approved trip
--    within 15 minutes (covers staff moves, late-trip moves and approvals).
-- 4. tos.late_bay_options: the late-bus bay finder also skips bays with a trip 15 minutes later.
-- Existing bookings are not changed.

-- 1 ---------------------------------------------------------------------------------------------
create or replace function public.pick_balanced_bay(p_route text, p_date date, p_slot smallint, p_exclude uuid default null::uuid)
 returns bigint
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with g as (select public.route_gate(p_route) as gate),
  held as (
    select k.assigned_bay_id as bay, k.booking_date, k.slot
    from public.bookings k
    where k.assigned_bay_id is not null
      and k.status in ('pending', 'approved')
      and k.booking_date between p_date - 14 and p_date + 14
      and (p_exclude is null or k.id <> p_exclude)
  )
  select b.id
  from public.bays b
  where b.is_active
    and tos.is_bookable_bay(b.id)
    -- 30-minute rule: no other trip on this bay within 15 minutes.
    and not exists (
      select 1 from held h
      where h.bay = b.id and h.booking_date = p_date and abs(h.slot - p_slot) < 2
    )
  order by
    (b.gate is not distinct from (select gate from g)
       and (select gate from g) is not null) desc,
    exists (
      select 1 from held h
      where h.bay = b.id and h.booking_date = p_date and abs(h.slot - p_slot) <= 2
    ) asc,
    (select count(*) from held h where h.bay = b.id and h.booking_date = p_date) asc,
    (select count(*) from held h where h.bay = b.id) asc,
    md5(b.id::text || p_date::text || p_slot::text)
  limit 1;
$function$;

-- 2 ---------------------------------------------------------------------------------------------
create or replace function public.repick_conflicting_bay_proposals()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.status = 'approved'
     and new.assigned_bay_id is not null
     and (old.status is distinct from 'approved'
          or old.assigned_bay_id is distinct from new.assigned_bay_id
          or old.slot is distinct from new.slot) then
    update public.bookings
       set assigned_bay_id = null
     where status = 'pending'
       and assigned_bay_id = new.assigned_bay_id
       and booking_date = new.booking_date
       and abs(slot - new.slot) < 2
       and id <> new.id;
  end if;
  return null;
end;
$function$;

-- 3 ---------------------------------------------------------------------------------------------
create or replace function public.enforce_bay_30min_gap()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  other record;
begin
  if new.status <> 'approved' or new.assigned_bay_id is null then return new; end if;
  if tg_op = 'UPDATE'
     and old.status = 'approved'
     and old.assigned_bay_id is not distinct from new.assigned_bay_id
     and old.slot = new.slot
     and old.booking_date = new.booking_date then
    return new; -- nothing about its bay or time changed
  end if;
  -- One trip at a time per bay and day, so two approvals cannot slip past each other.
  perform pg_advisory_xact_lock(hashtext('bay30:' || new.assigned_bay_id || ':' || new.booking_date));
  select k.slot into other
    from public.bookings k
   where k.id <> new.id
     and k.status = 'approved'
     and k.assigned_bay_id = new.assigned_bay_id
     and k.booking_date = new.booking_date
     and abs(k.slot - new.slot) = 1
   limit 1;
  if found then
    raise exception 'That bay already has a departure at %. Departures on the same bay must be at least 30 minutes apart.',
      to_char(public.slot_start_at(new.booking_date, other.slot) at time zone 'Asia/Manila', 'HH24:MI');
  end if;
  return new;
end;
$function$;

-- "trg_z_" so it runs after trg_assign_balanced_bay has picked the bay.
drop trigger if exists trg_z_bay_30min_gap on public.bookings;
create trigger trg_z_bay_30min_gap
  before insert or update on public.bookings
  for each row execute function public.enforce_bay_30min_gap();

-- 4 ---------------------------------------------------------------------------------------------
create or replace function tos.late_bay_options(p_booking uuid, p_at timestamp with time zone default now(), p_horizon integer default 8)
 returns table(step smallint, bay_id bigint, bay_name text, gate text, floor text, slot smallint, etd timestamp with time zone)
 language plpgsql
 stable security definer
 set search_path to 'public', 'tos'
as $function$
declare
  k        public.bookings;
  d0       timestamptz;
  ob       public.bays;
  ofloor   text;
  cur      int;
  s_min    int;
begin
  select * into k from public.bookings where id = p_booking;
  if not found or k.status not in ('pending', 'approved') then return; end if;
  d0  := k.booking_date::timestamp at time zone 'Asia/Manila';
  cur := greatest(0, floor(extract(epoch from (p_at - d0)) / 900))::int;
  s_min := greatest(k.slot, ceil(extract(epoch from (p_at + interval '15 minutes' - d0)) / 900)::int);
  if s_min > 95 then return; end if;

  select * into ob from public.bays where id = k.assigned_bay_id;
  select bf.floor into ofloor from tos.bay_floor bf where bf.bay_id = k.assigned_bay_id;

  return query
  with slots as (
    select s::smallint as s from generate_series(s_min, least(95, s_min + p_horizon - 1)) s
  ), held as (
    select x.assigned_bay_id as bay, x.slot
      from public.bookings x
      left join tos.trip_state ts on ts.booking_id = x.id
     where x.booking_date = k.booking_date and x.id <> k.id
       and x.status in ('pending', 'approved') and x.assigned_bay_id is not null
       and ts.departed_at is null
  ), cand as (
    select case when b.id = k.assigned_bay_id then 1
                when ob.gate is not null and b.gate = ob.gate then 2
                else 3 end::smallint as step,
           b.id, b.name, b.gate, bf.floor, sl.s
      from public.bays b
      left join tos.bay_floor bf on bf.bay_id = b.id
      cross join slots sl
     where b.is_active
       and coalesce(bf.service, 'provincial') = 'provincial'
       and coalesce(bf.kind, 'boarding') = 'boarding'
       and (b.id = k.assigned_bay_id
            or (ob.gate is not null and b.gate = ob.gate)
            or coalesce(bf.floor, '') = coalesce(ofloor, ''))
       -- Free from now until 15 minutes after the new time (30-minute rule).
       and not exists (select 1 from held h where h.bay = b.id and h.slot between least(cur, sl.s) and sl.s + 1)
       and not exists (select 1 from public.bookings v
                        where k.plate_no is not null and v.plate_no = k.plate_no and v.id <> k.id
                          and v.booking_date = k.booking_date and v.status in ('pending', 'approved')
                          and abs(v.slot - sl.s) <= 1)
  )
  select c.step, c.id, c.name, c.gate, c.floor, c.s, public.slot_start_at(k.booking_date, c.s)
    from cand c
   order by c.step, c.s, (regexp_replace(c.name, '\D', '', 'g'))::int nulls last, c.name;
end $function$;
