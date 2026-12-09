-- Terminal Operating System: the redevelopment bay layout (2nd floor and ground floor).
--
-- Source: facilities drawings PTX.FM.OPS 109 (Redevelopment Ground Floor v2) and
-- PTX.FM.OPS 110 (Redevelopment Second Floor), both dated 2026-09-03.
--
-- Decisions (TOS owner, 9 Dec 2026):
--   * The drawings are the real bays. 60 bays are added to public.bays, named by
--     floor so numbers never clash: "2F 1".."2F 23" and "GF 1".."GF 37".
--   * Only the long-haul bays (GF 1-7, 2F 15-23) can be booked by Trip Scheduling,
--     so only they start active. Every other new bay (city / Cavite / P2P routes,
--     modern jeepneys, arrival bays) is added switched off: it is on the TOS map
--     and has a bay sensor, but pick_balanced_bay never books it.
--   * The 27 old bays (Bay 1-23, Bay 33-36) are switched off now. Trips already
--     booked on them keep their bay until they run (same as switching a bay off on
--     Devices & rules); each switch-off is logged in tos.bay_changes.
--
-- Cross-module effect (Trip Scheduling, @jm-jaramillo please review):
--   * Active bays go from 27 to 16, which lowers the per-slot approval capacity.
--   * route_gate() still returns "Gate 2/4/5"; no new bay has those gate names, so
--     pick_balanced_bay simply balances over the 16 long-haul bays.
--
-- Per bay, TOS keeps in tos.bay_floor: floor ('2F'/'GF'), pos (order along the floor
-- on the drawing, left to right), kind ('boarding' / 'arrival' / 'jeepney'), service
-- and the route label painted on the drawing.

alter table tos.bay_floor add column if not exists pos smallint;
alter table tos.bay_floor add column if not exists kind text check (kind in ('boarding', 'arrival', 'jeepney'));
comment on table tos.bay_floor is 'TOS settings per bay: floor, position on the floor, kind (boarding/arrival/jeepney), service (provincial/commuter) and a route label.';

/* ----------------------------------------------------------- the layout */

create temporary table _layout (floor text, n int, gate text, route text, service text, kind text, active boolean) on commit drop;
insert into _layout values
  -- 2nd floor, left to right
  ('2F',  1, '2F Gate 3', 'Ternate (Trece Martires)', 'provincial', 'boarding', false),
  ('2F',  2, '2F Gate 3', 'Ternate (Trece Martires)', 'provincial', 'boarding', false),
  ('2F',  3, '2F Gate 3', 'Dasma',                    'provincial', 'boarding', false),
  ('2F',  4, '2F Gate 3', 'Dasma',                    'provincial', 'boarding', false),
  ('2F',  5, '2F Gate 3', 'GMA',                      'provincial', 'boarding', false),
  ('2F',  6, '2F Gate 3', 'Tagaytay - Mendez',        'provincial', 'boarding', false),
  ('2F',  7, '2F Gate 3', 'Tagaytay - Mendez',        'provincial', 'boarding', false),
  ('2F',  8, '2F Gate 3', 'Fairview',                 'commuter',   'boarding', false),
  ('2F',  9, '2F Gate 3', 'Sapang Palay',             'commuter',   'boarding', false),
  ('2F', 10, '2F Gate 3', 'Balagtas',                 'commuter',   'boarding', false),
  ('2F', 11, '2F Gate 3', 'Balagtas',                 'commuter',   'boarding', false),
  ('2F', 12, '2F Gate 4', 'Long haul arrival',        'provincial', 'arrival',  false),
  ('2F', 13, '2F Gate 4', 'Long haul arrival',        'provincial', 'arrival',  false),
  ('2F', 14, '2F Gate 4', 'Long haul arrival',        'provincial', 'arrival',  false),
  ('2F', 15, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 16, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 17, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 18, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 19, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 20, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 21, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 22, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  ('2F', 23, '2F Gate 4', 'Long haul',                'provincial', 'boarding', true),
  -- ground floor, left to right
  ('GF',  1, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  2, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  3, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  4, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  5, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  6, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  7, 'GF Gate 1', 'Long haul',                'provincial', 'boarding', true),
  ('GF',  8, 'GF Gate 1', 'Naic',                     'provincial', 'boarding', false),
  ('GF',  9, 'GF Gate 1', 'Naic',                     'provincial', 'boarding', false),
  ('GF', 10, 'GF Gate 1', 'Naic',                     'provincial', 'boarding', false),
  ('GF', 11, 'GF Gate 1', 'Ternate',                  'provincial', 'boarding', false),
  ('GF', 12, 'GF Gate 1', 'Cavite City',              'provincial', 'boarding', false),
  ('GF', 13, 'GF Gate 1', 'Lancaster',                'provincial', 'boarding', false),
  ('GF', 14, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 15, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 16, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 17, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 18, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 19, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 20, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 21, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 22, 'GF Gate 2', 'Modern jeepney',           'commuter',   'jeepney',  false),
  ('GF', 23, 'GF Gate 2', 'COD',                      'commuter',   'boarding', false),
  ('GF', 24, 'GF Gate 2', 'Okada',                    'commuter',   'boarding', false),
  ('GF', 25, 'GF Gate 2', 'Solaire',                  'commuter',   'boarding', false),
  ('GF', 26, 'GF Gate 2', 'NAIA Loop',                'commuter',   'boarding', false),
  ('GF', 27, 'GF Gate 2', 'Navotas',                  'commuter',   'boarding', false),
  ('GF', 28, 'GF Gate 2', 'Alabang',                  'commuter',   'boarding', false),
  ('GF', 29, 'GF Gate 2', 'Alabang',                  'commuter',   'boarding', false),
  ('GF', 30, 'GF Gate 2', 'Alabang / NNSOC',          'commuter',   'boarding', false),
  ('GF', 31, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 32, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 33, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 34, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 35, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 36, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false),
  ('GF', 37, 'GF Gate 3', 'Arrival',                  'provincial', 'arrival',  false);

-- New bays (re-running the migration leaves existing ones as they are).
insert into public.bays (name, is_active, gate)
select l.floor || ' ' || l.n, l.active, l.gate
  from _layout l
 where not exists (select 1 from public.bays b where b.name = l.floor || ' ' || l.n);

insert into tos.bay_floor (bay_id, floor, pos, kind, service, route_label, updated_by)
select b.id, l.floor, l.n, l.kind, l.service, l.route, null
  from _layout l
  join public.bays b on b.name = l.floor || ' ' || l.n
on conflict (bay_id) do update
  set floor = excluded.floor, pos = excluded.pos, kind = excluded.kind,
      service = excluded.service, route_label = excluded.route_label, updated_at = now();

/* -------------------------------------------- switch off the old bays */

with old as (
  select b.id
    from public.bays b
   where b.is_active
     and b.name in ('Bay 1', 'Bay 2', 'Bay 3', 'Bay 4', 'Bay 5', 'Bay 6', 'Bay 7', 'Bay 8', 'Bay 9', 'Bay 10',
                    'Bay 11', 'Bay 12', 'Bay 13', 'Bay 14', 'Bay 15', 'Bay 16', 'Bay 17', 'Bay 18', 'Bay 19',
                    'Bay 20', 'Bay 21', 'Bay 22', 'Bay 23', 'Bay 33', 'Bay 34', 'Bay 35', 'Bay 36')
), off as (
  update public.bays b set is_active = false from old where b.id = old.id returning b.id
)
insert into tos.bay_changes (bay_id, is_active, upcoming_trips, note, changed_by)
select off.id, false,
       (select count(*) from public.bookings k
         where k.assigned_bay_id = off.id and k.status in ('pending', 'approved')
           and k.booking_date >= (now() at time zone 'Asia/Manila')::date)::int,
       'Redevelopment layout: replaced by the 2F / GF bays. Trips already booked keep this bay.',
       null
  from off;

/* -------------------------------------------------------- bay sensors */

-- One sensor per bay that is on the floor plan or in service; the old bays'
-- sensors (never installed) are removed.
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
    left join tos.bay_floor bf on bf.bay_id = b.id
   where b.is_active or bf.floor is not null
  on conflict (id) do update set location = excluded.location, bay_id = excluded.bay_id
   where tos.devices.location is distinct from excluded.location
      or tos.devices.bay_id is distinct from excluded.bay_id;
$$;
revoke all on function tos.ensure_bay_sensors() from public, anon, authenticated;

delete from tos.devices d
 using public.bays b
  left join tos.bay_floor bf on bf.bay_id = b.id
 where d.bay_id = b.id and d.status = 'planned' and not b.is_active and bf.floor is null
   and not exists (select 1 from tos.bay_sensor_state s where s.bay_id = b.id)
   and not exists (select 1 from tos.bay_events e where e.bay_id = b.id);

select tos.ensure_bay_sensors();

/* ------------------------------------------------- what the pages read */

create or replace function public.tos_bays()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, tos
as $$
begin
  if not public.is_staff() then raise exception 'Only terminal staff can manage bays'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', b.id, 'name', b.name, 'gate', b.gate, 'active', b.is_active, 'floor', bf.floor,
             'pos', bf.pos, 'kind', coalesce(bf.kind, 'boarding'),
             'service', coalesce(bf.service, 'provincial'), 'route_label', bf.route_label,
             'upcoming', coalesce(u.trips, 0), 'next_etd', u.next_etd, 'next_trip', u.next_trip,
             'changed_at', c.changed_at, 'changed_by', p.username, 'note', c.note)
           order by bf.floor nulls last, bf.pos, b.gate nulls last, b.id), '[]')
      from public.bays b
      left join tos.bay_floor bf on bf.bay_id = b.id
      left join tos.bay_upcoming(14) u on u.bay_id = b.id
      left join lateral (select * from tos.bay_changes x where x.bay_id = b.id order by x.changed_at desc limit 1) c on true
      left join public.profiles p on p.id = c.changed_by
  );
end $$;

-- Snapshot: bays now carry floor, position, kind, service and route label.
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
    'bays',      (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', b.id, 'name', b.name, 'gate', b.gate, 'active', b.is_active,
                     'floor', bf.floor, 'pos', bf.pos, 'kind', coalesce(bf.kind, 'boarding'),
                     'service', coalesce(bf.service, 'provincial'), 'route_label', bf.route_label)
                   order by bf.floor nulls last, bf.pos, b.id), '[]')
                    from public.bays b
                    left join tos.bay_floor bf on bf.bay_id = b.id),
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
