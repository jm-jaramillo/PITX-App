# Terminal Operating System (TOS)

Owner: @Jcbllanto16 · Issue #1 · Build history: [CHANGELOG](CHANGELOG.md)

TOS decides what happens to a bus at the terminal gates. Each plate read is
checked against the bus's approved trip in Trip Scheduling and the approved
vehicle masterfile. TOS then opens the barrier, sends the bus to staging, asks
staff to decide, or keeps it out. It also shows the bays and the concourse
departure board from what the gates have recorded.

Staff accounts can open it from the module picker after signing in.

## Pages

The menu has six items. Items that cover several pages show them as tabs at
the top (built by `renderNav` in `assets/tos.js`):

- **Operations** (the admin's control screen, two options, both with the "Needs you" approvals): Terminal & roads (`gates.html`, start page), Gates & bays (`bay-display.html`). Provincial bays show the booked trips (cleared at the ANPR gate); commuter bays show their routes and, from the bay plate camera, which bus is in (for utilization). On the ground floor Bay 1 and Gate 1 are on the right, as buses come in from the right
- **Passenger displays** (screens passengers see): Passenger board (`board.html`), Commuter board (`commuter-board.html`)
- **Bay timeline** (`bays.html`)
- **Dashboard**: On-time performance (`overview.html`), Utilization & reports (`analytics.html`)
- **Commuter dispatch** (`commuter.html`)
- **Devices & rules**: Devices & rules (`rules.html`), Trip feed (`feed.html`)

| Page | What it shows |
| --- | --- |
| `gates.html` | Terminal & roads (Operations option 1, start page), the admin view: a status strip; the terminal drawn as on the ground-floor hardware layout (Macapagal Boulevard, access road, top, east and west roads, bay lane, CAVITEX-side road, each named and with its lane lines; the ramps to the other floor), with the TOS entrance barrier and departure exit cameras (the terminal fee cameras and the commuter lane are not drawn), each gate as a band over its bays with a service strip (Arrival, Provincial, Commuter, Jeepney) and, inside each bay, the plate of the bus in it or the time the next one is due, and every bus where the cameras last saw it: on the way in (bay window within the next hour), held or late, in its bay, leaving, or gone (last 15 min), each with its plate; a floor switch (`?floor=GF|2F`) shows the 2nd floor's bays in the same row; clicking a bus opens its trip, clicking a gate or bay opens Gates & bays at that gate; **Show sample data** / `?sample=1` puts made-up buses on the drawing only; a **Find a plate** search (`?plate=`), and a "Needs you" panel beside it (buses held at the gate, bay problems, buses that will be stopped); then the gate log, hardware status and testing tools |
| `overview.html` | On-time and late arrivals and departures for Today (refreshes every 20 s), any Day or any Month (`tos_overview_range`), with per-hour or per-day charts; `?day=YYYY-MM-DD` / `?month=YYYY-MM` / `&tests=1` |

**Expected at the gates** lists approved trips whose bay window opens within
2 hours, plus overdue ones up to 20 minutes past ETD. Each trip is checked
before its bus arrives: no plate assigned, plate not in the masterfile, or
expired documents means the gate camera cannot let it in, so staff can fix
it in Trip Scheduling first.
| `bays.html` | Bay timeline for any day, with trip detail, documents, gate history and bay camera reads; a dot by each bay shows its camera (filled = a bus is in); 30 min / Hour / Day scale, filters (floor, bay type, status, only bays with trips) and sample data |
| `bay-display.html` | Gates & bays (Operations option 2), the admin's control screen: a whole-floor strip on top (each gate as a band over exactly the bays it serves, the bays, the bus road behind; click a gate for its close-up, again for the whole floor), then the drawing with a "Needs you" panel beside it (buses held at the gate with let in / keep closed / substitute / late-bus bay move, bay problems, buses that will be stopped); tapping a bay also shows the actions waiting on it. With `?here=` (a screen at a gate or ramp) it shows the drawing only. Commuter bays show their route's commuter board information (units waiting, next unit, expected wait). One floor drawn as on the redevelopment drawings (platform and gates, angled bays, road), each bay green (free), amber (bus due within 15 min / coming in), red (bus in bay) or grey (not booked, no camera reading), with a time under each bay and a "Free now" list; each gate drawn as on the plan, gates stacked one under another (the gate as a band along the platform in front of its bays, angled bays left to right, the bus road behind), each bay showing its bus from Trip Scheduling inside it (destination, trip, plate, leaves/arrives time); tapping a bay shows its next bookings; tapping a card shows trip, plate, operator and its next bookings; **Show sample data** / `?sample=1` fills the bays with made-up buses for demos (nothing saved). **All bays / Provincial / Commuter** chips show one service's bays only (from each bay's service on Devices & rules; only provincial buses go through the TOS barriers). URL options: `?service=provincial|commuter`, `&floor=GF|2F`, `&gate=Gate 1` (only that gate's bays, larger), `&here=Gate 1` ("You are here"); Full screen button |
| `board.html` | Concourse departures board in PITX blue and red: departure time and status, with All / Provincial / Commuter tabs and a status filter |
| `map.html` | Old Map view link: sends to `gates.html` (Terminal & roads), keeping `?plate=` |
| `feed.html` | What TOS receives from Trip Scheduling: approved trips for a day, the vehicle masterfile, and vehicles with expired documents |
| `analytics.html` | Four sheets for a date range of up to 62 days, each exportable to CSV: bay utilization from booked trips, late arrivals, early arrivals (staging), and unregistered plates |
| `commuter.html` | Commuter dispatch, ANPR-only (no rules, no barrier). **Live**: units waiting, dispatched vs needed and shortage per route this hour, with on-page / sound / desktop alerts. **Dispatch history**: dispatches per route by day or month, plates with no route (tag once), test reads, CSV. **Demand plan**: paste the demand sheet; PITX queue formulas |
| `commuter-board.html` | Concourse display for commuter routes: units waiting, next unit, expected wait, remark |
| `rules.html` | Gate rules (saved to the database), bays in service, gates (give any range of bays to a gate, add, rename, remove; drives both Operations tabs), devices, device keys, clearing test reads, and which destinations are commuter or provincial |

**Commuter or provincial:** Trip Scheduling stores no service type, so TOS
keeps its own destination list (`tos.route_service`), which staff edit on
Devices & rules. Any destination not marked commuter counts as provincial.
The first commuter list was ALABANG, PACITA COMPLEX, BIÑAN, LAGUNA and
STA. ROSA, LAGUNA.

`assets/tos.js` holds the module's helpers (snapshot model, trip status,
live refresh, sidebar) and re-exports `../../shared/platform.js`.

**When you change `assets/tos.js` or `assets/tos.css`, bump the `?v=`
version on every page's import and stylesheet link** (all pages use the same
value, e.g. `./assets/tos.js?v=20261029-1`). GitHub Pages lets browsers cache
files for 10 minutes. Without a new version, a browser can load a new page
together with an old cached `tos.js`. The page script then fails on a missing
export and the page stays blank (no sidebar).

## How a gate read is decided

A trip's ETD is its Trip Scheduling slot start. Its **bay window** opens 30
minutes before ETD, and the gate rules are measured from that moment:

1. Plate read below the minimum confidence: ask staff.
2. Plate not in the approved masterfile: the "Unregistered plate" rule
   (default: ask staff).
3. CPC or OR/CR expired: the "Expired CPC or OR/CR" rule.
4. No approved trip today for the plate: if the operator has a trip to the
   same destination due now, the "Substitute bus" rule (default: ask staff);
   otherwise the "No trip today" rule.
5. Earlier than the early entry window: staging; released automatically when the window opens.
6. Later than the grace period: the "Late beyond grace" rule.
7. Otherwise the barrier opens.

The exit gate marks the trip departed.

## How TOS knows a bus is at its bay (bay cameras)

Every bay has one plate-recognition (ANPR) camera (device `SNS-<bay id>`) that
reports the plate of the bus in the bay, or that the bay is empty, through
`POST /bay` (DEVICE-API.md §2.7). What happens depends on the bay's service
(Devices & rules › Bays):

**Provincial bays** (booked, cleared at the entry gate): the plate is matched to
its trip today. This is the internal control: anything that doesn't match goes
to Gate monitor › Bays for staff to act on and clear with *Handled, clear*.

- The bus cleared the gate and is in its own bay: the trip is **At bay**, and
  the passenger board can show BUS AT BAY, then BOARDING.
- In another bay: **Wrong bay** (naming its booked bay).
- Has a trip today but never cleared at the gate: **Not cleared at gate**.
- No trip today: **No trip today**.
- Plate read below the minimum match: **Unclear plate**.
- Bay empty again (or another bus in): the trip has **left the bay**. It
  departs at the exit camera.
- A bus that entered but isn't seen at its bay within *Bus not at its bay*
  minutes (Devices & rules, default 10) is flagged **Not at bay**.

**Commuter, arrival and jeepney bays** (not booked, not cleared): bus in / bus
out with its plate, for bay utilization only. Operations shows the plate in the
bay. No alerts.

Until a bay's camera has reported once, TOS estimates "at bay" from the
entry-gate time as before (commuter bays fall back to the Commuter board), so
cameras can be fitted one bay at a time.

### Unregistered and unclear reads: staff record the plate

An unregistered plate, or a read below the minimum confidence, waits for
staff. The review card has a plate box with **Let in** and **Keep closed**,
and staff must type the plate on the bus for either choice. The typed plate
is stored in `gate_events.confirmed_plate`, and the event reason says what it
is, e.g. "Staff entered NKC1637: registered to CERES-GOLDSTAR, trip CEB1600 at
16:00 (camera read CDF2443)". If the typed plate is a registered bus with a
trip due today, letting it in records the arrival on that trip. Keeping it
out never cancels a trip.

### Substitute buses (different plate from the booking)

Operators sometimes send a different bus than the one booked. The trip does
not need to be booked again. A registered bus with valid documents that is
not on any trip today is held for staff when its operator has a trip to the
same destination whose entry window is open (or that is overdue). The review
card offers **Swap onto <trip>** for each such trip, plus **Keep closed**.

Choosing a trip opens a form where staff **must type the plate number on the
bus**. The camera read is shown for reference but is not used, so a misread
plate can be corrected here. The typed plate must be in the approved vehicle
masterfile with a valid CPC and OR/CR. Then Trip Scheduling's own
`staff_set_booking_plate()` applies its checks: same operator, registered for
that destination, and not booked in the adjacent slot. If any check fails, the
message is shown and the barrier stays closed. Otherwise the booking's plate
changes in Trip Scheduling to the typed plate and the bus is let in on that
trip. The gate event records the camera read (`plate`), the typed plate
(`swapped_to`) and the plate the trip had before (`swapped_from`).

For test reads, the swap runs those checks and then rolls the change back,
so a test never changes a real booking.

Trips with no plate assigned in Trip Scheduling cannot be matched by a camera.
The bay timeline and trip feed flag them so they can be fixed before the bus
arrives.

## Database

Migrations:

- `supabase/migrations/202610281830_trip-scheduling_tos_feed.sql` (owned by
  Trip Scheduling): `tos_trip_feed(date)`, `tos_vehicle_masterfile()` and
  `tos_vehicle_lookup(plate)`. These are staff-only, read-only views of
  approved trips and vehicles. TOS never reads `bookings` or `vehicles`
  directly.
- `supabase/migrations/202610281831_terminal-operating-system_init.sql`: the
  `tos` schema (`rules`, `gates`, `devices`, `gate_events`, `trip_state`) with
  RLS, and the API functions:

| Function | Used by |
| --- | --- |
| `tos_snapshot(date)` | every page: rules, gates, devices, bays, the day's trips with their gate state, gate events, and the vehicles involved |
| `tos_gate_read(gate, plate, confidence, booking, test)` | test reads from Gate monitor (decision logic in `tos.gate_read_core`) |
| `tos_create_device_key` / `tos_revoke_device_key` / `tos_device_keys` | Devices & rules → Device keys |
| `tos_late_bay_options(event)` / `tos_move_late_trip(event, bay, slot)` | Late bus on Gate monitor / Bay timeline: vacant bays in order (same bay later, same gate, same floor), then move the trip and open the barrier (`202611111300_…_late_bay_finder.sql`) |
| `tos_set_bay_gates(bays[], gate)` | Devices & rules › Bays: which gate one or more bays belong to (`public.bays.gate`). Both Operations tabs draw each gate over its bays, and Trip Scheduling's gate balancing reads it (`202612141500_…_bay_gate.sql`) |
| `tos.is_bookable_bay(bay)` | True for a bay in service that is Provincial and a boarding bay. Trip Scheduling's bay pick (`pick_balanced_bay`), `staff_move_booking`, the late-bus bay finder and gate capacity use only these bays (`202612141600_terminal-operating-system_provincial_bays_only.sql`) |
| `tos_set_bay_floor(bay, floor)` | Devices & rules › Bays: floor per bay, used by the late-bus search |
| `tos_commuter_dispatch(from, to, include_tests)` / `tos_tag_commuter_plate(plate, route, operator)` / `tos_commuter_test_read(gate, plate)` / `tos_clear_commuter_tests()` | Commuter dispatch page. Commuter gates (`tos.gates.mode = 'commuter'`) only log reads in `tos.commuter_reads`; device reads for them are answered "open" (`202611191000_…_commuter_tracking.sql`) |
| `tos_commuter_live(include_tests)` / `tos_commuter_demand()` / `tos_commuter_set_demand(rows, replace)` / `tos_commuter_set_options(sqm_per_pax, round_lambda)` | Commuter Live tab, display board and Demand plan tab (`202612031000_…_commuter_demand.sql`) |
| `tos_set_bay_service(bay, service, route_label)` | Devices & rules › Bays: provincial or commuter, and a free-text route label; the late-bus search stays within the same service (`202611121000_…_bay_service.sql`) |
| `tos_bays()` / `tos_set_bay_active(bay, active, note)` | Devices & rules → Bays in service. TOS is the only place bays are switched on or off; a trigger on `public.bays` blocks direct changes (`202611111000_…_bay_activation.sql`). Since the redevelopment layout (`202612091000_…_redevelopment_bays.sql`), each bay also has a floor (2F/GF), a position along the floor and a kind (boarding/arrival/jeepney); `tos_snapshot` returns them so the Gate monitor draws 2F above GF |
| `tos_device_read` / `_event` / `_heartbeat` / `_bundle` / `_bay` | the `tos-device` Edge Function only (service role) |
| `tos_bay_camera_test(bay, plate)` / `tos_ack_bay_event(event)` | Gate monitor › Bays: test a bay camera read (a plate, or null for an empty bay; matches test buses only), clear a bay alert (`202612141700_…_bay_plate_cameras.sql`) |
| `tos_resolve_review(event, allow)` | Open barrier / Keep closed |
| `tos_analytics(from, to, include_tests)` | Analytics sheets: bay utilization (a booked trip holds its bay for its 30-minute window; utilization is booked time over 24 h per day), late, early and unregistered reads, and daily totals (`202610301000_…_analytics.sql`) |
| `tos_confirm_plate(event, plate, allow)` | Unregistered or unclear read: record the typed plate, then let in or keep out (`202610291800_…_confirm_plate.sql`) |
| `tos_swap_plate(event, booking, plate)` | Swap a substitute bus onto a trip using the plate staff typed (`202610291400_…_plate_swap.sql`, plate entry added in `202610291600_…_swap_plate_entry.sql`) |
| `tos_set_rules(jsonb)` | Devices & rules |
| `tos_simulate(kind)` / `tos_clear_tests()` | test reads until the hardware is connected |
| `tos_route_services()` / `tos_set_route_service(route, service)` | the commuter / provincial list (added in `202610291100_terminal-operating-system_route_service.sql`) |

Staff functions check `public.is_staff()`; device functions check a device key
and can only be called by the service role. The `tos` schema is not exposed
through the REST API, so pages can only reach it through these functions.

Pages poll `tos_snapshot` every 20 seconds while visible, and right after
every action.

## Gate hardware

Cameras and barriers connect through the `tos-device` Edge Function
(`supabase/functions/tos-device/`, deployed with `verify_jwt = false`, auth is
the `x-device-key` header). The contract for IT and the vendor is
[DEVICE-API.md](DEVICE-API.md); `tools/device-simulator.ps1` plays the gate
controller for testing. Since `202611031000_…_tos_feed_service_role.sql`, the
Trip Scheduling feed functions also answer the service role.

## Not done yet

- Gate hardware: the endpoint is ready, but no device is connected. Devices are
  listed as "planned" until a gate controller sends heartbeats.
- Bay cameras: the endpoint and screens are ready; camera placement and wiring
  are open questions for the vendor (DEVICE-API.md §7, question 10).
- Entry gates are not tied to destinations yet. Test reads use Entry Gate 1.
