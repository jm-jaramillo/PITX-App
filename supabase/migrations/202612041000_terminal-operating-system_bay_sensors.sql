-- Terminal Operating System: one presence sensor per bay.
--
-- The entry-gate ANPR camera identifies the bus. A cheap presence sensor at
-- each bay (loop, radar or ultrasonic) only says "occupied" or "free". TOS
-- joins the two: when a bay turns occupied, the bus that entered the gate and
-- is due at that bay is marked "at bay". A bay that turns occupied with no
-- such bus raises an alert (unexpected vehicle, or a bus at the wrong bay),
-- and a bus that entered but has not reached its bay after
-- rules.bay_missing_min minutes is flagged on Gate monitor (computed on the
-- page from the snapshot).
--
-- Every bay gets a sensor device row (SNS-<bay id>) in tos.devices, kept in
-- step with public.bays by tos.ensure_bay_sensors(), so bays added with
-- tos_add_bay get a sensor too. No change to public.bays or Trip Scheduling.
--
-- Test events (from the staff test tool or device test=true) only match test
-- trip states and keep their own sensor state, so they never change real data.

-- ------------------------------------------------------------------ schema

alter table tos.devices add column if not exists bay_id bigint;

alter table tos.trip_state
  add column if not exists at_bay_at   timestamptz,
  add column if not exists at_bay_id   bigint,
  add column if not exists left_bay_at timestamptz;

alter table tos.rules
  add column if not exists bay_missing_min int not null default 10
    check (bay_missing_min between 2 and 60);

create table if not exists tos.bay_sensor_state (
  bay_id      bigint      not null,
  is_test     boolean     not null default false,
  occupied    boolean     not null,
  changed_at  timestamptz not null default now(),
  booking_id  uuid,                      -- trip matched to the current occupancy
  primary key (bay_id, is_test)
);

create table if not exists tos.bay_events (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  bay_id          bigint      not null,
  occupied        boolean     not null,
  kind            text        not null check (kind in ('arrived', 'wrong_bay', 'unexpected', 'left', 'cleared', 'repeat')),
  booking_id      uuid,                  -- trip confirmed (arrived / left)
  suggested_id    uuid,                  -- wrong_bay: the bus that is probably there
  trip_number     text,
  route           text,
  plate           text,
  reason          text,
  is_test         boolean     not null default false,
  source          text        not null default 'device',
  device_key_id   uuid,
  device_read_id  text,
  acknowledged_at timestamptz,
  acknowledged_by uuid
);
create unique index if not exists bay_events_device_read
  on tos.bay_events (device_key_id, device_read_id) where device_read_id is not null;
create index if not exists bay_events_created on tos.bay_events (created_at);

alter table tos.bay_sensor_state enable row level security;
alter table tos.bay_events       enable row level security;
revoke all on tos.bay_sensor_state, tos.bay_events from anon, authenticated;

-- ------------------------------------------------------- sensor device rows

create or replace function tos.ensure_bay_sensors()
returns void
language sql
security definer
set search_path = public, tos
as $$
  insert into tos.devices (id, gate_id, location, kind, role, status, sort_order, bay_id)
  select 'SNS-' || b.id, null, b.name, 'Bay sensor',
         'Occupied / free; confirms the bus reached its bay', 'planned', 1000 + b.id::int, b.id
    from public.bays b
  on conflict (id) do update set location = excluded.location, bay_id = excluded.bay_id
   where tos.devices.location is distinct from excluded.location
      or tos.devices.bay_id is distinct from excluded.bay_id;
$$;
revoke all on function tos.ensure_bay_sensors() from public, anon, authenticated;

select tos.ensure_bay_sensors();

-- --------------------------------------------------------- matching core

create or replace function tos.bay_sensor_core(
  p_bay      bigint,
  p_occupied boolean,
  p_at       timestamptz,
  p_test     boolean,
  p_source   text,
  p_key_id   uuid,
  p_read_id  text
) returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
declare
  today  date := (p_at at time zone 'Asia/Manila')::date;
  b      public.bays;
  prev   tos.bay_sensor_state;
  t      record;
  ev     tos.bay_events;
  v_kind text;
  v_book uuid;
  v_sugg uuid;
  v_why  text;
  v_disp text;
  v_trip text;
  v_route text;
  v_plate text;
begin
  select * into b from public.bays where id = p_bay;
  if not found then raise exception 'BAY_UNKNOWN: no bay %', p_bay; end if;

  select * into prev from tos.bay_sensor_state where bay_id = p_bay and is_test = p_test;

  -- Same state as before: record nothing new (sensors may repeat themselves).
  if found and prev.occupied = p_occupied then
    return jsonb_build_object('bay', b.name, 'bay_id', b.id, 'occupied', p_occupied, 'kind', 'repeat',
                              'booking_id', prev.booking_id, 'display', null, 'duplicate', false);
  end if;

  if p_occupied then
    -- A bus that entered the gate, is not at a bay yet, and is due at this bay.
    select f.*, s.arrived_at into t
      from public.tos_trip_feed(today) f
      join tos.trip_state s on s.booking_id = f.booking_id
     where f.bay_id = p_bay and s.arrived_at is not null and s.departed_at is null
       and s.at_bay_at is null and not s.denied and s.is_test = p_test
     order by abs(extract(epoch from f.etd - p_at)), s.arrived_at
     limit 1;
    if found then
      v_kind := 'arrived';
      v_book := t.booking_id;
      v_trip := t.trip_number; v_route := t.route; v_plate := t.plate_no;
      v_why  := concat_ws(' ', coalesce(t.trip_number, 'Trip'), t.plate_no, 'reached', b.name);
      v_disp := format('%s · %s', upper(coalesce(t.route, '')), to_char(t.etd at time zone 'Asia/Manila', 'HH24:MI'));
      update tos.trip_state set at_bay_at = p_at, at_bay_id = p_bay, left_bay_at = null, updated_at = now()
       where booking_id = t.booking_id;
    else
      -- Nobody due here. Is a bus that entered for another bay the likely one?
      select f.*, s.arrived_at into t
        from public.tos_trip_feed(today) f
        join tos.trip_state s on s.booking_id = f.booking_id
       where s.arrived_at is not null and s.departed_at is null and s.at_bay_at is null
         and not s.denied and s.is_test = p_test
       order by s.arrived_at desc
       limit 1;
      if found then
        v_kind := 'wrong_bay';
        v_sugg := t.booking_id;
        v_trip := t.trip_number; v_route := t.route; v_plate := t.plate_no;
        v_why  := format('%s turned occupied but no bus due here has entered. Probably %s, due at %s',
                         b.name, concat_ws(' ', coalesce(t.trip_number, 'a trip'), t.plate_no), coalesce(t.bay_name, 'another bay'));
        v_disp := 'WRONG BAY · SEE MARSHAL';
      else
        v_kind := 'unexpected';
        v_why  := format('%s turned occupied but no bus has entered the gates for it', b.name);
        v_disp := 'BAY RESERVED · SEE MARSHAL';
      end if;
    end if;
  else
    -- Bay free again: the trip that was at this bay has left it.
    select s.booking_id into v_book
      from tos.trip_state s
     where s.at_bay_id = p_bay and s.left_bay_at is null and s.is_test = p_test
     order by s.at_bay_at desc
     limit 1;
    if v_book is not null then
      v_kind := 'left';
      update tos.trip_state set left_bay_at = p_at, updated_at = now() where booking_id = v_book;
      select f.trip_number, f.route, f.plate_no into v_trip, v_route, v_plate
        from public.tos_trip_feed(today) f where f.booking_id = v_book;
      v_why := concat_ws(' ', coalesce(v_trip, 'Trip'), v_plate, 'left', b.name);
    else
      v_kind := 'cleared';
      v_why  := format('%s is free', b.name);
    end if;
  end if;

  insert into tos.bay_sensor_state (bay_id, is_test, occupied, changed_at, booking_id)
  values (p_bay, p_test, p_occupied, p_at, case when p_occupied then v_book end)
  on conflict (bay_id, is_test) do update
     set occupied = excluded.occupied, changed_at = excluded.changed_at, booking_id = excluded.booking_id;

  insert into tos.bay_events (bay_id, occupied, kind, booking_id, suggested_id, trip_number, route, plate,
                              reason, is_test, source, device_key_id, device_read_id, created_at)
  values (p_bay, p_occupied, v_kind, v_book, v_sugg,
          v_trip, v_route, v_plate,
          v_why, p_test, p_source, p_key_id, p_read_id, p_at)
  returning * into ev;

  return jsonb_build_object('event_id', ev.id, 'bay', b.name, 'bay_id', b.id, 'occupied', p_occupied,
                            'kind', v_kind, 'booking_id', coalesce(v_book, v_sugg), 'trip_number', ev.trip_number,
                            'reason', v_why, 'display', v_disp, 'duplicate', false);
end $$;
revoke all on function tos.bay_sensor_core(bigint, boolean, timestamptz, boolean, text, uuid, text)
  from public, anon, authenticated;

-- Bay given as id (24), name ("Bay 33") or number ("33").
create or replace function tos.bay_from_text(p text)
returns bigint
language sql
stable
security definer
set search_path = public, tos
as $$
  select id from public.bays
   where lower(name) = lower(trim(p))
      or lower(name) = 'bay ' || lower(trim(p))
   order by id limit 1;
$$;
revoke all on function tos.bay_from_text(text) from public, anon, authenticated;

-- ------------------------------------------------------- device endpoint

create or replace function public.tos_device_bay(
  p_key      text,
  p_bay      text,
  p_occupied boolean,
  p_read_at  timestamptz default null,
  p_read_id  text default null,
  p_test     boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
declare
  k   tos.device_keys := tos.device_auth(p_key);
  at  timestamptz := coalesce(p_read_at, now());
  bid bigint;
  ev  tos.bay_events;
  r   jsonb;
begin
  if k.gate_id is not null then
    raise exception 'DEVICE_GATE: this key is for gate %; bay sensors need a terminal-wide key', k.gate_id;
  end if;
  if p_occupied is null then raise exception 'occupied must be true or false'; end if;
  if at > now() + interval '5 minutes' then raise exception 'read_at is in the future'; end if;
  if at < now() - interval '3 days' then raise exception 'read_at is more than 3 days old'; end if;

  perform tos.ensure_bay_sensors();
  bid := tos.bay_from_text(p_bay);
  if bid is null then raise exception 'BAY_UNKNOWN: no bay "%"', p_bay; end if;

  if p_read_id is not null then
    select * into ev from tos.bay_events where device_key_id = k.id and device_read_id = p_read_id;
    if found then
      return jsonb_build_object('event_id', ev.id, 'bay_id', ev.bay_id, 'occupied', ev.occupied, 'kind', ev.kind,
                                'booking_id', coalesce(ev.booking_id, ev.suggested_id), 'trip_number', ev.trip_number,
                                'reason', ev.reason, 'duplicate', true);
    end if;
  end if;

  -- A sensor report also counts as a heartbeat for that bay's sensor.
  update tos.devices set status = 'online', last_heartbeat = now() where id = 'SNS-' || bid;

  r := tos.bay_sensor_core(bid, p_occupied, at, coalesce(p_test, false), 'device', k.id, p_read_id);
  return r || jsonb_build_object('server_time', now());
end $$;
revoke all on function public.tos_device_bay(text, text, boolean, timestamptz, text, boolean) from public, anon, authenticated;
grant execute on function public.tos_device_bay(text, text, boolean, timestamptz, text, boolean) to service_role;

-- --------------------------------------------------------- staff functions

-- Test tool on Devices & keys: flip a bay's test sensor. Only test trips match.
create or replace function public.tos_bay_sensor_test(p_bay bigint, p_occupied boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can send test sensor events'; end if;
  perform tos.ensure_bay_sensors();
  return tos.bay_sensor_core(p_bay, p_occupied, now(), true, 'staff', null, null);
end $$;
revoke all on function public.tos_bay_sensor_test(bigint, boolean) from public, anon;
grant execute on function public.tos_bay_sensor_test(bigint, boolean) to authenticated;

-- Staff clear a bay alert (unexpected vehicle / wrong bay) once handled.
create or replace function public.tos_ack_bay_event(p_event bigint)
returns void
language plpgsql
security definer
set search_path = public, tos
as $$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can clear bay alerts'; end if;
  update tos.bay_events set acknowledged_at = now(), acknowledged_by = auth.uid()
   where id = p_event and acknowledged_at is null;
end $$;
revoke all on function public.tos_ack_bay_event(bigint) from public, anon;
grant execute on function public.tos_ack_bay_event(bigint) to authenticated;

-- Rules: add bay_missing_min.
create or replace function public.tos_set_rules(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
declare out tos.rules;
begin
  if not public.is_staff() then
    raise exception 'Only terminal staff can change gate rules';
  end if;
  update tos.rules set
    early_min       = coalesce((p ->> 'early_min')::int, early_min),
    grace_min       = coalesce((p ->> 'grace_min')::int, grace_min),
    on_late         = coalesce(p ->> 'on_late', on_late),
    on_expired      = coalesce(p ->> 'on_expired', on_expired),
    on_no_booking   = coalesce(p ->> 'on_no_booking', on_no_booking),
    on_unregistered = coalesce(p ->> 'on_unregistered', on_unregistered),
    on_substitute   = coalesce(p ->> 'on_substitute', on_substitute),
    min_confidence  = coalesce((p ->> 'min_confidence')::int, min_confidence),
    bay_missing_min = coalesce((p ->> 'bay_missing_min')::int, bay_missing_min),
    updated_at      = now(),
    updated_by      = auth.uid()
  where id = 1
  returning * into out;
  return to_jsonb(out);
end $$;

-- Clearing test reads also clears test sensor events and state.
create or replace function public.tos_clear_tests()
returns integer
language plpgsql
security definer
set search_path = public, tos
as $$
declare n int; m int;
begin
  if not public.is_staff() then
    raise exception 'Only terminal staff can clear test reads';
  end if;
  delete from tos.gate_events where is_test;
  get diagnostics n = row_count;
  delete from tos.bay_events where is_test;
  get diagnostics m = row_count;
  delete from tos.bay_sensor_state where is_test;
  delete from tos.trip_state where is_test;
  return n + m;
end $$;

-- Snapshot: trip at-bay fields, sensor states and today's bay events.
create or replace function public.tos_snapshot(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $$
declare
  d     date := coalesce(p_date, (now() at time zone 'Asia/Manila')::date);
  d0    timestamptz := d::timestamp at time zone 'Asia/Manila';
  trips jsonb;
begin
  if not public.is_staff() then
    raise exception 'Only terminal staff can open the Terminal Operating System';
  end if;
  if d = (now() at time zone 'Asia/Manila')::date then
    perform tos.release_due();
  end if;
  perform tos.ensure_bay_sensors();

  select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object(
           'arrived_at', s.arrived_at, 'departed_at', s.departed_at,
           'held', coalesce(s.held, false), 'denied', coalesce(s.denied, false),
           'is_test', coalesce(s.is_test, false),
           'at_bay_at', s.at_bay_at, 'at_bay_id', s.at_bay_id, 'left_bay_at', s.left_bay_at,
           'service', coalesce(rs.service, 'provincial')) order by f.slot, f.route), '[]')
    into trips
    from public.tos_trip_feed(d) f
    left join tos.trip_state s on s.booking_id = f.booking_id
    left join tos.route_service rs on rs.route = f.route;

  return jsonb_build_object(
    'now',       now(),
    'date',      d,
    'day_start', d0,
    'rules',     (select to_jsonb(r) from tos.rules r where id = 1),
    'gates',     (select coalesce(jsonb_agg(to_jsonb(g) order by g.sort_order), '[]') from tos.gates g),
    'devices',   (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order), '[]') from tos.devices x),
    'bays',      (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'gate', b.gate, 'active', b.is_active) order by b.id), '[]')
                    from public.bays b),
    'trips',     trips,
    'events',    (select coalesce(jsonb_agg(to_jsonb(e) || jsonb_build_object('resolved_by_name', p.username)
                    order by e.created_at desc, e.id desc), '[]')
                    from tos.gate_events e
                    left join public.profiles p on p.id = e.resolved_by
                   where e.created_at >= d0 and e.created_at < d0 + interval '1 day'),
    'bay_sensors', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from tos.bay_sensor_state x),
    'bay_events',  (select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc, e.id desc), '[]')
                      from tos.bay_events e
                     where e.created_at >= d0 and e.created_at < d0 + interval '1 day'),
    'vehicles',  (select coalesce(jsonb_agg(to_jsonb(m)), '[]')
                    from public.tos_vehicle_masterfile() m
                   where m.plate_no in (select x->>'plate_no' from jsonb_array_elements(trips) x)
                      or m.plate_no in (select e.plate from tos.gate_events e
                                         where e.created_at >= d0 and e.created_at < d0 + interval '1 day'))
  );
end $$;
