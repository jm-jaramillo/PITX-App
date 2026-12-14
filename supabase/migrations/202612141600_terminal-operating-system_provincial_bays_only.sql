-- TOS: only provincial boarding bays take trips (14 Dec 2026)
--
-- The service set per bay on Devices & rules › Bays now decides what a bay is for:
--   provincial boarding bay: Trip Scheduling books trips on it, and the ANPR entry
--     gate clears the bus by its booking (on time / early / late / no booking).
--   commuter bay (and arrival / modern jeepney bays): no bookings. The Layout tabs
--     show it from its bay sensor (bus in / free) with the routes set for the bay.
--
-- Before this, any bay in service could be picked, so a provincial trip could land
-- on a commuter, arrival or jeepney bay. Trips already booked are not moved.

-- A bay Trip Scheduling may book: in service, provincial, boarding (or not on the
-- floor plan yet, which keeps the old bays working as before).
create or replace function tos.is_bookable_bay(p_bay bigint)
returns boolean
language sql
stable
security definer
set search_path = public, tos
as $$
  select coalesce(
    (select b.is_active
            and coalesce(bf.service, 'provincial') = 'provincial'
            and coalesce(bf.kind, 'boarding') = 'boarding'
       from public.bays b
       left join tos.bay_floor bf on bf.bay_id = b.id
      where b.id = p_bay),
    false);
$$;
revoke all on function tos.is_bookable_bay(bigint) from public, anon;
grant execute on function tos.is_bookable_bay(bigint) to authenticated;

-- 1. Automatic bay pick: provincial boarding bays only.
create or replace function public.pick_balanced_bay(p_route text, p_date date, p_slot smallint, p_exclude uuid default null::uuid)
returns bigint
language sql
stable security definer
set search_path to 'public'
as $function$
  with g as (select public.route_gate(p_route) as gate),
  held as (
    -- every booking currently holding a bay near this date (pending proposals
    -- included), except the one being placed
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
    -- provincial boarding bays only (Devices & rules › Bays)
    and tos.is_bookable_bay(b.id)
    and not exists (
      select 1 from held h
      where h.bay = b.id and h.booking_date = p_date and h.slot = p_slot
    )
  order by
    -- 1. the route's own gate first
    (b.gate is not distinct from (select gate from g)
       and (select gate from g) is not null) desc,
    -- 2. not right next to another trip in the same bay
    exists (
      select 1 from held h
      where h.bay = b.id and h.booking_date = p_date and abs(h.slot - p_slot) <= 2
    ) asc,
    -- 3. emptiest that day
    (select count(*) from held h where h.bay = b.id and h.booking_date = p_date) asc,
    -- 4. emptiest over the fortnight
    (select count(*) from held h where h.bay = b.id) asc,
    -- 5. stable pseudo-random tie-break (never simply the lowest bay number)
    md5(b.id::text || p_date::text || p_slot::text)
  limit 1;
$function$;

-- 2. Staff moving a trip by hand: same rule.
create or replace function public.staff_move_booking(p_booking_id uuid, p_bay bigint, p_slot smallint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_booking public.bookings%rowtype;
  v_bay     public.bays%rowtype;
begin
  if not public.is_staff() then raise exception 'Only staff can move a trip to another bay or time.'; end if;
  if p_slot is null or p_slot < 0 or p_slot > 95 then raise exception 'Pick a time slot between 00:00 and 23:45.'; end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if v_booking.id is null then raise exception 'Booking not found.'; end if;
  if v_booking.status not in ('pending', 'approved') then raise exception 'Only a pending or approved trip can be moved.'; end if;
  select * into v_bay from public.bays where id = p_bay;
  if v_bay.id is null or not v_bay.is_active then raise exception 'That bay is not in service.'; end if;
  if v_booking.assigned_bay_id is not distinct from p_bay and v_booking.slot = p_slot then return; end if;
  if not tos.is_bookable_bay(p_bay) then
    raise exception '% is not a provincial boarding bay, so it does not take trips. Set it to Provincial on Devices & rules › Bays first.', v_bay.name;
  end if;
  if v_booking.plate_no is not null and exists (
    select 1 from public.bookings b2
    where b2.id <> p_booking_id and b2.status in ('pending', 'approved')
      and b2.booking_date = v_booking.booking_date and abs(b2.slot - p_slot) = 1
      and regexp_replace(upper(b2.plate_no), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(v_booking.plate_no), '[^A-Z0-9]', '', 'g')
  ) then raise exception 'That vehicle already has a booking in the adjacent time slot on this date.'; end if;
  begin
    update public.bookings set assigned_bay_id = p_bay, slot = p_slot where id = p_booking_id;
  exception when unique_violation then
    raise exception 'That bay is already taken at that time. Pick a different one.';
  end;
  insert into public.notifications (recipient_role, recipient_id, type, title, body, link, related_table, related_id)
  values ('operator', v_booking.operator_id, 'trip_moved', 'Your trip was moved by PITX staff',
          coalesce(v_booking.route, '') || ' on ' || v_booking.booking_date || ' is now at '
            || to_char(public.slot_start_at(v_booking.booking_date, p_slot) at time zone 'Asia/Manila', 'HH24:MI')
            || ', ' || v_bay.name || '.',
          'my-schedule.html', 'bookings', v_booking.id)
  on conflict do nothing;
end; $function$;

-- 3. Bays offered to a late bus: provincial boarding bays only.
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
       and not exists (select 1 from held h where h.bay = b.id and h.slot between least(cur, sl.s) and sl.s)
       and not exists (select 1 from public.bookings v
                        where k.plate_no is not null and v.plate_no = k.plate_no and v.id <> k.id
                          and v.booking_date = k.booking_date and v.status in ('pending', 'approved')
                          and abs(v.slot - sl.s) <= 1)
  )
  select c.step, c.id, c.name, c.gate, c.floor, c.s, public.slot_start_at(k.booking_date, c.s)
    from cand c
   order by c.step, c.s, (regexp_replace(c.name, '\D', '', 'g'))::int nulls last, c.name;
end $function$;

-- 4. Gate capacity on Analytics: count only the bays that take trips.
create or replace function public.utilization_by_gate(p_from date, p_to date)
returns table(booking_date date, gate text, trips bigint, cancelled bigint, bays_at_gate bigint, slot_capacity bigint)
language sql
stable security definer
set search_path to 'public'
as $function$
  with gates as (
    select coalesce(y.gate, 'Unassigned') as gate, count(*) as bays
    from public.bays y
    where y.is_active and tos.is_bookable_bay(y.id)
    group by coalesce(y.gate, 'Unassigned')
  ),
  booked as (
    select
      b.booking_date,
      coalesce(y.gate, 'Unassigned') as gate,
      count(*) filter (where b.status = 'approved') as trips,
      count(*) filter (where b.status = 'cancelled' and b.previously_approved) as cancelled
    from public.bookings b
    left join public.bays y on y.id = b.assigned_bay_id
    where b.booking_date between p_from and p_to
      and (b.status = 'approved' or (b.status = 'cancelled' and b.previously_approved))
      and b.assigned_bay_id is not null
    group by b.booking_date, coalesce(y.gate, 'Unassigned')
  )
  select
    bk.booking_date,
    bk.gate,
    bk.trips,
    bk.cancelled,
    coalesce(g.bays, 0) as bays_at_gate,
    coalesce(g.bays, 0) * 96 as slot_capacity
  from booked bk
  left join gates g on g.gate = bk.gate
  where public.is_staff()
  order by bk.booking_date, bk.gate;
$function$;

insert into public._schema_migrations (filename, applied_at)
select '202612141600_terminal-operating-system_provincial_bays_only.sql', now()
where not exists (select 1 from public._schema_migrations where filename = '202612141600_terminal-operating-system_provincial_bays_only.sql');
