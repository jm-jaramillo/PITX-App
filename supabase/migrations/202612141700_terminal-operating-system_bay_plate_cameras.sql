-- TOS: a plate-recognition camera on every bay, in place of bay sensors (14 Dec 2026)
--
-- Every bay is covered by a plate (ANPR) camera. A read says which plate is in the
-- bay, or that the bay is empty. What happens with it depends on the bay's service
-- (Devices & rules › Bays):
--   provincial boarding bay: the plate is matched to its trip of the day.
--     arrived     the bus cleared at the entry gate and is in its own bay
--     wrong_bay   the bus cleared at the gate but is in another bay      -> admin
--     not_cleared the bus has a trip today but never cleared at the gate -> admin
--     unexpected  the plate has no trip today                            -> admin
--     unclear     the read is below the gate rules' minimum match        -> admin
--   commuter, arrival and modern jeepney bays: no bookings and no clearance; the
--     read is recorded as bus in / bus out with its plate, for utilization.
--   an empty read (no plate): the bus left (left / cleared, as before).
--
-- Devices keep their ids (SNS-<bay id>) so nothing that refers to them breaks;
-- they are now listed as "Bay camera". The occupied/free sensor call is replaced.

alter table tos.bay_sensor_state add column if not exists plate text;
alter table tos.bay_sensor_state add column if not exists confidence numeric;

do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'tos.bay_events'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table tos.bay_events drop constraint %I', c);
  end loop;
end $$;
alter table tos.bay_events add constraint bay_events_kind_check check (kind in (
  'arrived', 'wrong_bay', 'unexpected', 'not_cleared', 'unclear', 'left', 'cleared', 'repeat',
  'bus_in', 'bus_out'));
alter table tos.bay_events add column if not exists confidence numeric;

-- Bay devices: plate cameras.
update tos.devices
   set kind = 'Bay camera', role = 'Reads the plate of the bus in the bay'
 where id like 'SNS-%';

create or replace function tos.ensure_bay_sensors()
returns void
language sql
security definer
set search_path = public, tos
as $function$
  insert into tos.devices (id, gate_id, location, kind, role, status, sort_order, bay_id)
  select 'SNS-' || b.id, null, b.name, 'Bay camera',
         'Reads the plate of the bus in the bay', 'planned', 1000 + b.id::int, b.id
    from public.bays b
    left join tos.bay_floor bf on bf.bay_id = b.id
   where b.is_active or bf.floor is not null
  on conflict (id) do update set location = excluded.location, bay_id = excluded.bay_id
   where tos.devices.location is distinct from excluded.location
      or tos.devices.bay_id is distinct from excluded.bay_id;
$function$;

-- One bay camera read. p_plate null or blank = the bay is empty.
create or replace function tos.bay_plate_core(p_bay bigint, p_plate text, p_confidence numeric, p_at timestamptz,
                                              p_test boolean, p_source text, p_key_id uuid, p_read_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $function$
declare
  today  date := (p_at at time zone 'Asia/Manila')::date;
  norm   text := nullif(upper(regexp_replace(coalesce(p_plate, ''), '[^A-Za-z0-9]', '', 'g')), '');
  r      tos.rules;
  b      public.bays;
  bf     tos.bay_floor;
  prev   tos.bay_sensor_state;
  t      record;
  ev     tos.bay_events;
  bookable boolean;
  v_occ  boolean := norm is not null;
  v_kind text;
  v_book uuid;
  v_sugg uuid;
  v_why  text;
  v_disp text;
  v_trip text;
  v_route text;
begin
  select * into b from public.bays where id = p_bay;
  if not found then raise exception 'BAY_UNKNOWN: no bay %', p_bay; end if;
  select * into bf from tos.bay_floor where bay_id = p_bay;
  select * into r from tos.rules where id = 1;
  bookable := coalesce(bf.service, 'provincial') = 'provincial' and coalesce(bf.kind, 'boarding') = 'boarding';
  if p_confidence is not null and (p_confidence < 0 or p_confidence > 1) then
    raise exception 'Read confidence must be between 0 and 1';
  end if;

  select * into prev from tos.bay_sensor_state where bay_id = p_bay and is_test = p_test;

  -- Same as the last read: nothing new.
  if found and prev.occupied = v_occ and prev.plate is not distinct from norm then
    return jsonb_build_object('bay', b.name, 'bay_id', b.id, 'plate', norm, 'occupied', v_occ, 'kind', 'repeat',
                              'booking_id', prev.booking_id, 'display', null, 'duplicate', false);
  end if;

  -- A different bus in a bay that was occupied: the one before has left.
  if found and prev.occupied and (not v_occ or prev.plate is distinct from norm) then
    select s.booking_id into v_book
      from tos.trip_state s
     where s.at_bay_id = p_bay and s.left_bay_at is null and s.is_test = p_test
     order by s.at_bay_at desc
     limit 1;
    if v_book is not null then
      update tos.trip_state set left_bay_at = p_at, updated_at = now() where booking_id = v_book;
      select f.trip_number, f.route into v_trip, v_route from public.tos_trip_feed(today) f where f.booking_id = v_book;
    end if;
    insert into tos.bay_events (bay_id, occupied, kind, booking_id, trip_number, route, plate, reason,
                                is_test, source, device_key_id, device_read_id, created_at)
    values (p_bay, false, case when v_book is not null then 'left' when bookable then 'cleared' else 'bus_out' end,
            v_book, v_trip, v_route, prev.plate,
            concat_ws(' ', coalesce(v_trip, case when v_book is not null then 'Trip' end), prev.plate, 'left', b.name),
            p_test, p_source, p_key_id, case when v_occ then null else p_read_id end, p_at)
    returning * into ev;
    v_book := null; v_trip := null; v_route := null;
    if not v_occ then
      insert into tos.bay_sensor_state (bay_id, is_test, occupied, changed_at, booking_id, plate, confidence)
      values (p_bay, p_test, false, p_at, null, null, null)
      on conflict (bay_id, is_test) do update
         set occupied = false, changed_at = excluded.changed_at, booking_id = null, plate = null, confidence = null;
      return jsonb_build_object('event_id', ev.id, 'bay', b.name, 'bay_id', b.id, 'plate', null, 'occupied', false,
                                'kind', ev.kind, 'booking_id', ev.booking_id, 'reason', ev.reason, 'display', null, 'duplicate', false);
    end if;
  end if;

  if not v_occ then
    -- Empty read on a bay that was already empty (or never read).
    v_kind := case when bookable then 'cleared' else 'bus_out' end;
    v_why  := format('%s is free', b.name);
  elsif p_confidence is not null and p_confidence * 100 < r.min_confidence then
    v_kind := 'unclear';
    v_why  := format('Bay camera at %s read %s with only %s%% match. Check the camera view.', b.name, norm, round(p_confidence * 100));
    v_disp := 'BAY CHECK · SEE MARSHAL';
  elsif not bookable then
    -- Commuter, arrival or jeepney bay: utilization only.
    v_kind := 'bus_in';
    v_why  := format('%s in %s', norm, b.name);
  else
    -- Provincial boarding bay: match the plate to its trip today.
    select f.*, s.arrived_at, s.departed_at, s.denied into t
      from public.tos_trip_feed(today) f
      left join tos.trip_state s on s.booking_id = f.booking_id
     where f.plate_no = norm and coalesce(s.is_test, p_test) = p_test
       and s.departed_at is null and not coalesce(s.denied, false)
     order by (f.bay_id = p_bay) desc, (s.arrived_at is not null) desc, abs(extract(epoch from f.etd - p_at))
     limit 1;
    if found and t.arrived_at is not null and t.bay_id = p_bay then
      v_kind := 'arrived';
      v_book := t.booking_id;
      v_trip := t.trip_number; v_route := t.route;
      v_why  := concat_ws(' ', coalesce(t.trip_number, 'Trip'), norm, 'reached', b.name);
      v_disp := format('%s · %s', upper(coalesce(t.route, '')), to_char(t.etd at time zone 'Asia/Manila', 'HH24:MI'));
      update tos.trip_state set at_bay_at = p_at, at_bay_id = p_bay, left_bay_at = null, updated_at = now()
       where booking_id = t.booking_id;
    elsif found and t.arrived_at is not null then
      v_kind := 'wrong_bay';
      v_sugg := t.booking_id;
      v_trip := t.trip_number; v_route := t.route;
      v_why  := format('%s (%s) is in %s but its trip is booked at %s', norm,
                       concat_ws(' ', coalesce(t.trip_number, 'trip'), t.route), b.name, coalesce(t.bay_name, 'another bay'));
      v_disp := 'WRONG BAY · SEE MARSHAL';
      update tos.trip_state set at_bay_at = p_at, at_bay_id = p_bay, left_bay_at = null, updated_at = now()
       where booking_id = t.booking_id;
    elsif found then
      v_kind := 'not_cleared';
      v_sugg := t.booking_id;
      v_trip := t.trip_number; v_route := t.route;
      v_why  := format('%s (%s, booked at %s) is in %s but was never cleared at the entry gate', norm,
                       concat_ws(' ', coalesce(t.trip_number, 'trip'), t.route), coalesce(t.bay_name, 'a bay'), b.name);
      v_disp := 'NOT CLEARED · SEE MARSHAL';
    else
      v_kind := 'unexpected';
      v_why  := format('%s is in %s but has no trip today', norm, b.name);
      v_disp := 'BAY RESERVED · SEE MARSHAL';
    end if;
  end if;

  insert into tos.bay_sensor_state (bay_id, is_test, occupied, changed_at, booking_id, plate, confidence)
  values (p_bay, p_test, v_occ, p_at, case when v_occ then coalesce(v_book, v_sugg) end, norm, p_confidence)
  on conflict (bay_id, is_test) do update
     set occupied = excluded.occupied, changed_at = excluded.changed_at, booking_id = excluded.booking_id,
         plate = excluded.plate, confidence = excluded.confidence;

  insert into tos.bay_events (bay_id, occupied, kind, booking_id, suggested_id, trip_number, route, plate, confidence,
                              reason, is_test, source, device_key_id, device_read_id, created_at)
  values (p_bay, v_occ, v_kind, v_book, v_sugg, v_trip, v_route, norm, p_confidence,
          v_why, p_test, p_source, p_key_id, p_read_id, p_at)
  returning * into ev;

  return jsonb_build_object('event_id', ev.id, 'bay', b.name, 'bay_id', b.id, 'plate', norm, 'occupied', v_occ,
                            'kind', v_kind, 'booking_id', coalesce(v_book, v_sugg), 'trip_number', ev.trip_number,
                            'reason', v_why, 'display', v_disp, 'duplicate', false);
end $function$;
revoke all on function tos.bay_plate_core(bigint, text, numeric, timestamptz, boolean, text, uuid, text) from public, anon, authenticated;

-- Device call: replaces the occupied/free sensor call.
drop function if exists public.tos_device_bay(text, text, boolean, timestamptz, text, boolean);
create or replace function public.tos_device_bay(p_key text, p_bay text, p_plate text default null, p_confidence numeric default null,
                                                 p_read_at timestamptz default null, p_read_id text default null, p_test boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $function$
declare
  k   tos.device_keys := tos.device_auth(p_key);
  at  timestamptz := coalesce(p_read_at, now());
  bid bigint;
  ev  tos.bay_events;
  r   jsonb;
begin
  if k.gate_id is not null then
    raise exception 'DEVICE_GATE: this key is for gate %; bay cameras need a terminal-wide key', k.gate_id;
  end if;
  if at > now() + interval '5 minutes' then raise exception 'read_at is in the future'; end if;
  if at < now() - interval '3 days' then raise exception 'read_at is more than 3 days old'; end if;

  perform tos.ensure_bay_sensors();
  bid := tos.bay_from_text(p_bay);
  if bid is null then raise exception 'BAY_UNKNOWN: no bay "%"', p_bay; end if;

  if p_read_id is not null then
    select * into ev from tos.bay_events where device_key_id = k.id and device_read_id = p_read_id;
    if found then
      return jsonb_build_object('event_id', ev.id, 'bay_id', ev.bay_id, 'plate', ev.plate, 'occupied', ev.occupied,
                                'kind', ev.kind, 'booking_id', coalesce(ev.booking_id, ev.suggested_id),
                                'trip_number', ev.trip_number, 'reason', ev.reason, 'duplicate', true);
    end if;
  end if;

  update tos.devices set status = 'online', last_heartbeat = now() where id = 'SNS-' || bid;

  r := tos.bay_plate_core(bid, p_plate, p_confidence, at, coalesce(p_test, false), 'device', k.id, p_read_id);
  return r || jsonb_build_object('server_time', now());
end $function$;
-- Same as the other device calls: only the device edge function (service role) may call it.
revoke all on function public.tos_device_bay(text, text, text, numeric, timestamptz, text, boolean) from public, anon, authenticated;

-- Staff test read (Testing tools): a plate in a bay, or an empty bay.
drop function if exists public.tos_bay_sensor_test(bigint, boolean);
create or replace function public.tos_bay_camera_test(p_bay bigint, p_plate text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, tos
as $function$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can send test bay camera reads'; end if;
  perform tos.ensure_bay_sensors();
  return tos.bay_plate_core(p_bay, p_plate, 0.97, now(), true, 'staff', null, null);
end $function$;
revoke all on function public.tos_bay_camera_test(bigint, text) from public, anon;
grant execute on function public.tos_bay_camera_test(bigint, text) to authenticated;

-- The old occupied/free core is no longer called.
drop function if exists tos.bay_sensor_core(bigint, boolean, timestamptz, boolean, text, uuid, text);

insert into public._schema_migrations (filename, applied_at)
select '202612141700_terminal-operating-system_bay_plate_cameras.sql', now()
where not exists (select 1 from public._schema_migrations where filename = '202612141700_terminal-operating-system_bay_plate_cameras.sql');
