# Project log

Build history of the Terminal Operating System (TOS) module of PITX App.
Owner: @Jcbllanto16 · Issue [#1](https://github.com/jm-jaramillo/PITX-App/issues/1)
Repo: <https://github.com/jm-jaramillo/PITX-App>
Live: <https://jm-jaramillo.github.io/PITX-App/modules/terminal-operating-system/gates.html> (staff sign-in)

Dates and times are Manila time. Commits are on `main`, and migrations are
listed with the entry that added them. Every migration was applied to the
Supabase project at the time and recorded in `public._schema_migrations`.

---

## Decisions as agreed

| Decision | Choice |
|---|---|
| Who uses TOS | Existing `staff` accounts. Staff now get the module picker after login (Trip Scheduling and TOS) |
| Source of trips and vehicles | Real Trip Scheduling data: approved bookings and the approved vehicle masterfile, read only through Trip Scheduling feed functions, never its tables |
| Trip times | A trip's ETD is its Trip Scheduling slot. The bay window opens 30 min before ETD, and gate rules are measured from it |
| Test traffic | No automatic simulation on live data. Staff send marked test reads by hand and can clear them |
| Commuter vs provincial | Trip Scheduling has no such field, so TOS keeps its own destination list, edited by staff |
| Different plate from the booking | No rebooking. Staff swap the plate on the existing trip through Trip Scheduling's own staff function |
| Unregistered / unclear plates | Held for staff, who must type the plate on the bus before letting it in or keeping it out |
| Database | jm-jaramillo's Supabase project (the one in `docs/shared/config.js`). Changes are additive: a `tos` schema plus `public.tos_*` functions |

---

## Before the repo: prototype (28 Oct, afternoon)

- A stand-alone prototype, "PITX Terminal Ops", was built as a single page
  with simulated gates, bookings and devices.
- It was then backed by its own Supabase project ("PITX TOS") with a schema,
  demo seed, gate decision function and staff-only access.
- That project and page were superseded by this module. Nothing from them is
  used by PITX App.

---

## 1 · Module created (28 Oct, 18:48–18:51)

Commits `1f0f405`, `ff1a493`, `789e576`, `75cb2d8`, `1b0007e`

- **New module** `docs/modules/terminal-operating-system/` on the shared
  platform (login, sidebar, styles). It has six pages:
  - **Gate monitor** (landing): barrier state per gate, every plate read today, vehicles waiting for staff, and test reads.
  - **Overview**: today's totals, entries per hour, why buses were stopped.
  - **Bay timeline**: trips on their bays for any day, plus trip detail with documents and gate history.
  - **Passenger board**: concourse departures.
  - **Trip feed**: the day's approved trips, the vehicle masterfile, and expired documents.
  - **Devices & rules**: gate rules saved to the database, devices, and clearing test reads.
- **Gate decision** for every plate read, in order:
  1. Unclear read: ask staff.
  2. Unregistered plate: the "Unregistered plate" rule.
  3. Expired CPC or OR/CR: the "Expired" rule.
  4. No trip today: the "No trip today" rule.
  5. Too early: sent to staging, released automatically when the window opens.
  6. Too late: the "Late" rule.
  7. Otherwise the barrier opens.

  The exit gate marks the trip departed.
- **Migrations**
  - `202610281830_trip-scheduling_tos_feed.sql` (Trip Scheduling-owned):
    `tos_trip_feed(date)`, `tos_vehicle_masterfile()` and
    `tos_vehicle_lookup(plate)`. These are staff-only and read-only.
  - `202610281831_terminal-operating-system_init.sql`: the `tos` schema
    (`rules`, `gates`, `devices`, `gate_events`, `trip_state`) with RLS on
    `is_staff()`. Also `tos_snapshot`, `tos_gate_read`, `tos_resolve_review`,
    `tos_set_rules`, `tos_simulate` and `tos_clear_tests`.
- **`docs/shared/modules.js`**: the "Coming soon" TOS card became the live
  module for `staff`.
- **Root README**: module status row.
- Summary posted on issue #1 for @jm-jaramillo.

## 2 · Trip Scheduling links to TOS (28 Oct, 19:21)

Commit `fc4edd6` (edits Trip Scheduling's `schedule.html`)

- On the staff Schedule board, an approved trip's **Trip No.** links to the
  TOS Bay timeline for that day with the trip selected. Cancelled rows stay
  plain.

## 3 · Expected at the gates (29 Oct, 10:20)

Commits `97daf12`, `5b6d97d`

- **Gate monitor and Overview** list approved trips whose bay window opens in
  the next 2 hours, plus overdue ones up to 20 min past ETD.
- **Gate check per trip**: *Ready*, *No plate assigned*, *Plate not in
  masterfile* or *Documents expired*, so staff can fix it in Trip Scheduling
  before the bus arrives.
- **Overview** gets an "Expected next 2 hours" tile.

## 4 · Passenger board: PITX blue and red, commuter / provincial (29 Oct, 13:42–13:43)

Commits `3d5e199`, `dcbdbcf`, `e8963b8`

- **New look:** the board drops the dark concourse style for the app palette.
  - A PITX-blue header band with a red rule beneath it, and white rows.
  - Remarks in blue while on track; solid blue for *Bus at bay* and *Boarding*.
  - Red for *Final call* (blinking), *Delayed* and *Cancelled*.
- **Tabs:** *All departures / Provincial / Commuter*, with counts. The tab is
  kept in the link (`board.html?tab=commuter`) so a screen can show one group.
- **Devices & rules → Commuter and provincial routes:** every destination from
  the vehicle masterfile, with a Commuter / Provincial choice that saves
  immediately. Destinations not marked count as provincial. The seeded
  commuter list is ALABANG, PACITA COMPLEX, BIÑAN, LAGUNA and
  STA. ROSA, LAGUNA.
- **Migration** `202610291100_terminal-operating-system_route_service.sql`:
  `tos.route_service`, `tos_route_services()` and `tos_set_route_service()`.
  `tos_snapshot` adds `service` to each trip.

## 5 · Trip numbers on the passenger board (29 Oct, 13:46)

Commits `4ee3eaa`, `9ba8999`

- New **Trip** column (e.g. `TAB0800`) between ETD and Destination, from Trip
  Scheduling.

## 6 · Substitute buses: swap the plate at the gate (29 Oct, 14:06–14:07)

Commits `604e4ef`, `07e3da3`, `0f36f10`

- **The problem:** an operator sends a different bus than the one booked, and
  the gate refused it as "No trip today".
- **Now:** a registered bus with valid documents that isn't on any trip,
  while its operator has a trip to the same destination due now, is **held
  for staff**. This is the new rule *Substitute bus*, default *Ask staff*.
- **Swap onto <trip>** on Gate monitor and on the trip's Bay timeline detail
  changes the booking's plate through Trip Scheduling's
  `staff_set_booking_plate()`. Its checks apply: same operator, registered for
  that destination, valid CPC, and not booked in the adjacent slot. The bus is
  then let in on that trip.
- **Opening the barrier without a swap** doesn't mark any trip arrived. Test
  reads run the swap checks and roll the booking change back.
- New **Substitute bus** test button.
- **Migration** `202610291400_terminal-operating-system_plate_swap.sql`:
  `tos_swap_plate()`, `on_substitute` rule, `gate_events.swapped_from`.

## 7 · Staff type the plate when swapping (29 Oct, 14:31–14:32)

Commits `c78f2a3`, `d2de9bd`, `59406a4`

- **Swap onto <trip>** opens a form, and staff must type the plate on the bus.
  The camera read is only shown for reference, so a misread can be corrected.
- **The typed plate is checked:** it must be in the approved masterfile with a
  valid OR/CR and CPC, and not already on that trip. Trip Scheduling's checks
  then apply as before.
- **The event records** the camera read, the typed plate (`swapped_to`) and
  the trip's previous plate (`swapped_from`).
- **The page doesn't redraw** while staff are typing.
- **Migration** `202610291600_terminal-operating-system_swap_plate_entry.sql`:
  `tos_swap_plate(event, booking, plate)` replaces the two-argument version.

## 8 · Fix: blank Gate monitor after an update (29 Oct, 14:39)

Commit `50790ac`

- **Cause:** GitHub Pages lets browsers cache files for 10 minutes. A browser
  loaded the new `gates.html` with an old cached `tos.js`, the page script
  failed on a missing export, and the page stayed blank with no sidebar.
- **Fix:** every page now loads `assets/tos.js?v=…` and `assets/tos.css?v=…`.
  **Bump the version on every page whenever either file changes** (see
  README).

## 9 · Unregistered and unclear reads: staff record the plate (29 Oct, 14:53)

Commits `cc8b40c`, `7dd16ea`, `e6b2986`

- **The "Unregistered plate" rule now defaults to *Ask staff*.** The live rule
  was switched from *Keep barrier closed*.
- **Plate box on the card:** an unregistered or unclear read shows
  **Let in / Keep closed** with a plate box. Staff must type the plate on the
  bus for either choice, for tracking.
- **The event says what the typed plate is**, e.g. "Staff entered NKC1637:
  registered to CERES-GOLDSTAR, trip CEB1600 at 16:00 (camera read CDF2443)".
- **Misreads:** if the typed plate is a registered bus with a trip due today,
  letting it in records the arrival on that trip. Keeping it out never cancels
  a trip.
- **Migration** `202610291800_terminal-operating-system_confirm_plate.sql`:
  `tos_confirm_plate()`, `gate_events.confirmed_plate`, `on_unregistered`
  default *REVIEW*.
- Pages bumped to `?v=20261029-2`.

## 10 · Analytics (30 Oct)

- **New Analytics page** (`analytics.html`, sidebar link *Analytics*). Pick a
  date range of up to 62 days; by default it shows the last 7 days. Test reads
  are left out unless *Include test reads* is ticked.
- **Totals:** trips booked, average bay utilization, late arrivals, early
  arrivals and unregistered plates.
- **Four sheets**, each with **Export CSV**:
  - **Bay utilization**: per bay, the approved trips booked on it, hours
    booked (30 min per trip), days used, busiest 15-minute slot, and
    utilization as booked time over 24 h per day.
  - **Late arrivals**: gate reads more than the grace period after the bay
    window opened, with trip, operator, plate, minutes late and outcome.
  - **Early arrivals**: buses sent to staging, with minutes early and when
    they were released.
  - **Unregistered**: camera read, read confidence, the plate staff entered,
    and the outcome.
- **Migration** `202610301000_terminal-operating-system_analytics.sql`:
  `tos_analytics(from, to, include_tests)`.
- Pages bumped to `?v=20261030-1`.

## 11 · Device API for gate hardware (3 Nov)

- **Why:** IT asked for the code that sits between the camera/barrier SDK and
  the app. TOS now has a device endpoint and a written contract, so the vendor
  or IT only writes the small gate controller (SDK → endpoint → barrier).
- **[DEVICE-API.md](DEVICE-API.md):** the interface agreement for IT and the
  vendor. Covers endpoints, JSON, the barrier actions (`open`, `keep_closed`,
  `staging`, `wait_for_staff`), safe retries, offline mode and replay, errors,
  testing, and questions for the vendor.
- **Edge Function `tos-device`** (`supabase/functions/tos-device/index.ts`):
  `/read`, `/reads` (batch after an outage), `/event` (wait for staff),
  `/heartbeat`, `/bundle` (rules, trips and masterfile for offline use) and
  `/ping`. It authenticates with a per-device key, not a staff login.
- **Devices & rules → Device keys:** staff create a key per camera or
  controller (limited to one gate or any gate). The key is shown once and
  stored only as a hash. Staff can revoke keys and see when each was last used.
- **Same gate rules for every read:** the decision logic moved into
  `tos.gate_read_core()`. Staff test reads and device reads both use it.
  Device reads are judged at the camera's own read time, so reads queued
  offline still count as on time or late correctly.
- **`tools/device-simulator.ps1`:** acts as a gate controller from any Windows
  PC. It covers a demo run, single reads, waiting for staff, an offline queue
  with retry, heartbeats and the bundle. It sends test reads unless `-Live` is
  passed.
- **Tested live** with a temporary key and test reads:
  - registered bus, unknown plate and unclear read
  - staff decision reaching the waiting device
  - offline queue, where the retry came back as duplicates
  - wrong-gate and revoked-key errors
  - the bundle

  The key was then revoked and the test reads cleared.
- **Migrations**
  - `202611031000_trip-scheduling_tos_feed_service_role.sql`
    (**Trip Scheduling-owned, for @jm-jaramillo to review**):
    `tos_trip_feed` and `tos_vehicle_masterfile` also answer the service role
    used by the endpoint. They are still read-only, approved rows only, and
    give nothing to anon or operators.
  - `202611031001_terminal-operating-system_device_api.sql`:
    - `tos.device_keys`
    - `gate_events.source` / `device_key_id` / `device_read_id`
    - `tos.gate_read_core`
    - `tos_device_read` / `_event` / `_heartbeat` / `_bundle`, which only the
      service role can call
    - `tos_create_device_key`, `tos_revoke_device_key` and `tos_device_keys`
      for staff

## 12 · Bays are switched on and off in TOS only (11 Nov)

> Applied on 11 Nov after @Jcbllanto16 approved it. The trigger is on Trip
> Scheduling's `public.bays`: logged as Trip Scheduling entry 121 for
> @jm-jaramillo to review.

- **Devices & rules → Bays in service** is now the only place staff put a bay
  in or out of service. For each bay, grouped by gate, it shows:
  - the approved trips on it in the next 14 days, and the next one
  - who last changed it, and when
- **Taking a bay out of service** asks for a second click. If trips are
  already booked on that bay, it says how many: they keep the bay, and staff
  move them in Trip Scheduling if needed. The last bay in service can't be
  switched off.
- **Trip Scheduling → Bays** keeps *Add bay* and *Rename*. Its
  *Activate/Deactivate* button is gone, and the page links to TOS instead.
  Trip Scheduling still uses the setting exactly as before: bay picking and
  trips per slot.
- **The rule is enforced in the database.** A guard on `public.bays` refuses
  any change to `is_active` made straight from a page. Only TOS's function
  can change it.
- **Bay timeline** still shows a bay that is out of service when trips are
  already booked on it that day, marked "·off".
- **Migration** `202611111000_terminal-operating-system_bay_activation.sql`:
  - `tos.bay_changes` (log)
  - `tos_bays()`
  - `tos_set_bay_active(bay, active, note)`
  - the `tos_guard_bay_activation` trigger on `public.bays`
    (**Trip Scheduling's table, for @jm-jaramillo to review**)
  - `tos_snapshot` now returns every bay, each with an `active` flag

## 13 · Driver directions at the gate: "Proceed to Bay X" (11 Nov)

- **Every device answer now includes `bay` and `display`.** That covers
  reads, batch reads and staff decisions picked up by polling. `display` is
  ready-made text for the gate's LED board:
  - *PROCEED TO BAY 20 / NA20400 NAGA, CAMARINES NORTE 04:00* (green)
  - *PROCEED TO STAGING / ENTRY FROM 03:00* (amber)
  - *PLEASE WAIT / STAFF ARE CHECKING* (amber)
  - *ENTRY NOT ALLOWED / PLEASE SEE TERMINAL OFFICE* (red)
  - *THANK YOU / SAFE TRIP* at the exit (green)
- **When staff let a waiting bus in,** the gate's next poll turns *PLEASE WAIT*
  into *PROCEED TO BAY nn*.
- **[DEVICE-API.md](DEVICE-API.md) v1.1** documents this in §2.1a, and asks the
  vendor about the gate board (question 9). The simulator prints the board
  text in colour.
- **Tested** against the live endpoint with a temporary key and test reads. A
  late bus was shown *PLEASE WAIT*; after staff let it in, the sign changed to
  *PROCEED TO BAY 36*. The key was then revoked and the reads deleted.
- **Fixed while testing:** a read with no trip (an unknown plate) briefly made
  the answer fail. It was fixed live within minutes, and no hardware was
  connected at the time.
- **Migration** `202611111100_terminal-operating-system_device_bay_directions.sql`:
  `tos.device_answer`.

## 14 · Overview for any day or month (11 Nov)

- **Overview has a period picker: *Today / Day / Month*.**
  - **Today** is the live view, unchanged.
  - **Day** shows any date, with ‹ › to step one day.
  - **Month** shows any month, with ‹ › to step one month.
  - The choice is kept in the link, e.g. `overview.html?month=2026-11` or
    `?day=2026-11-03`, so a view can be bookmarked or shared.
- **Day and Month show:**
  - Totals: trips booked (and how many have no plate), buses let in, on-time
    arrivals, turned away (and unregistered), and no-shows
  - Gate entries, per hour for a day or per day for a month. Click a day's
    bars to open that day.
  - "Why buses were stopped" for the period
- **Test reads** are left out unless *Include test reads* is ticked. When a
  period has trips but no gate reads, a note explains that every past trip
  counts as a no-show until the cameras are connected.
- **Migration** `202611111200_terminal-operating-system_overview_range.sql`:
  `tos_overview_range(from, to, include_tests)`, up to 62 days. It uses the
  same definitions as the live Overview.

## 15 · Late bus: TOS finds a vacant bay. Devices & rules in tabs (11 Nov)

- **When a bus arrives past the grace period** (a *Late* read waiting for
  staff), Gate monitor and the Bay timeline trip detail now list where it can
  go, searched in this order:
  1. **Same bay:** at its own time if there is still room, otherwise the next
     free 15-minute slots on that bay.
  2. **Same gate:** another bay in service at that gate.
  3. **Same floor:** another bay on the same floor.

  Within a step, the earliest departure wins. The best option is the main
  button, e.g. *Bay 20 · departs 04:30 (same bay)*, with up to two
  alternatives beside it. If nothing is free, staff can still *Open barrier
  anyway* or *Keep closed*.
- **What counts as free for a departure slot:**
  - the bay is in service;
  - no other pending or approved trip that hasn't left yet is booked on it
    from now through that slot;
  - the bus gets at least 15 minutes to board;
  - the same vehicle isn't booked in an adjacent slot (Trip Scheduling's
    rule).

  The search looks 2 hours ahead, on the same day.
- **One click moves the trip and opens the barrier.** The trip's bay and
  departure slot change in Trip Scheduling, and its own checks (one approved
  trip per bay and slot, pending proposals re-picked) still apply. The move is
  logged in `tos.trip_moves`, the gate log says where the bus went, and the
  gate sign shows *PROCEED TO BAY nn* with the new time. A test read runs the
  move and rolls it back.
- **Floors:** Trip Scheduling has no floors, so each bay now has a **Floor**
  box on Devices & rules › Bays. It suggests floor names already used. Bays
  with no floor count as one floor.
- **Devices & rules is split into tabs:** *Gate rules* (with test reads),
  *Bays*, *Devices & keys* (connection overview, devices, device keys) and
  *Routes*. The tab is kept in the link: `rules.html#bays`, which is also
  where Trip Scheduling's Bays page now points.
- **Tested** in a rolled-back transaction on live data. A bus booked on Bay 20
  at 04:00 arrives at 04:05:
  - normally, it gets **Bay 20 at 04:30** (same bay);
  - with Bay 20 out of service, **Bay 18 at 04:30** (same gate);
  - with all of Gate 4 out of service, **Bay 1 at 04:30** (same floor);
  - with Gate 4 on its own floor and all of it off, **no bay**, so staff decide.

  The pages were checked locally with fake data.
- **Migration** `202611111300_terminal-operating-system_late_bay_finder.sql`:
  - `tos.bay_floor`, `tos.trip_moves`
  - `tos_set_bay_floor`, `tos_late_bay_options`, `tos_move_late_trip`
  - `tos_bays` now returns the floor

  The move writes `public.bookings` (bay and slot), so it is logged as Trip
  Scheduling entry 122 for @jm-jaramillo.
- Pages bumped to `?v=20261111-1`.

---

## Migrations (in order)

| File | Entry |
|---|---|
| `202610281830_trip-scheduling_tos_feed.sql` | 1 |
| `202610281831_terminal-operating-system_init.sql` | 1 |
| `202610291100_terminal-operating-system_route_service.sql` | 4 |
| `202610291400_terminal-operating-system_plate_swap.sql` | 6 |
| `202610291600_terminal-operating-system_swap_plate_entry.sql` | 7 |
| `202610291800_terminal-operating-system_confirm_plate.sql` | 9 |
| `202610301000_terminal-operating-system_analytics.sql` | 10 |
| `202611031000_trip-scheduling_tos_feed_service_role.sql` | 11 |
| `202611031001_terminal-operating-system_device_api.sql` | 11 |
| `202611111000_terminal-operating-system_bay_activation.sql` | 12 |
| `202611111100_terminal-operating-system_device_bay_directions.sql` | 13 |
| `202611111200_terminal-operating-system_overview_range.sql` | 14 |
| `202611111300_terminal-operating-system_late_bay_finder.sql` | 15 |
| `202611121100_terminal-operating-system_bay_add_rename.sql` | 16 |
| `202611121000_terminal-operating-system_bay_service.sql` | 17 |
| `202611121200_terminal-operating-system_overview_punctuality.sql` | 18 |
| `202611191000_terminal-operating-system_commuter_tracking.sql` | 19 |
| `202612031000_terminal-operating-system_commuter_demand.sql` | 20 |
| `202612041000_terminal-operating-system_bay_sensors.sql` | 21 |

## Open items

- **Gate hardware:** the device endpoint is ready ([DEVICE-API.md](DEVICE-API.md)).
  Still needed:
  - the vendor's answers to the questions in DEVICE-API.md §7
  - the gate controller program from IT or the vendor
  - a device key for each gate
  - acceptance tests on the real hardware

  Until then, devices are listed as *planned*.
- **Trip data quality:**
  - Many approved trips have no plate assigned, so the camera can't match them.
  - About half of the approved vehicles show expired OR/CR or CPC dates. Worth
    checking against real documents before relying on the "Expired" rule.
- **Entry gates aren't tied to destinations yet.** Test reads use Entry Gate 1.
- **Commuter list:** review it on Devices & rules. Only four destinations are
  marked commuter.

## 16 · Add and rename bays here (12 Nov)

> Logged as Trip Scheduling entry 128. Requested by @jm-jaramillo; edits
> `rules.html` and adds migration `202611121100_terminal-operating-system_bay_add_rename.sql`.
> **@Jcbllanto16: please review.**

- **Devices & rules → Bays** now also has **Add bay** and a **Rename** link per
  bay (`tos_add_bay`, `tos_rename_bay`, staff only, names must be unique). Together
  with in/out of service and floors, the whole bay list is managed here.
- Trip Scheduling's Bays page is now a redirect to this tab.

---

## 17 · Bays labelled commuter or provincial, with their routes (12 Nov)

- **Devices & rules › Bays** has a *Service & routes* cell for each bay:
  - **Provincial / Commuter.** Provincial bays are booked through Trip
    Scheduling. Blank counts as provincial.
  - **Routes:** free text for what the bay serves, e.g. "Alabang, Pacita P2P".

  Both save as soon as they change. Each gate heading shows its provincial and
  commuter counts.
- **Late-bus search:** it only offers bays of the same service as the trip's
  own bay, so a provincial bus is never sent to a commuter bay.
- **Not changed:** Trip Scheduling's bay picking still uses every bay in
  service. Whether it should skip commuter bays is for @jm-jaramillo to decide.
- **Tested** in a rolled-back transaction. With a Gate 4 bus's own bay out of
  service, the search offered Bays 18, 19, 21, 22 and 23. With Bays 18 and 19
  marked commuter, it offered only 21, 22 and 23. Clearing a bay's labels
  removes its settings row, and an unknown service is refused. The page was
  checked locally with fake data.
- **Migration** `202611121000_terminal-operating-system_bay_service.sql`:
  - `tos.bay_floor` gains `service` and `route_label`, and `floor` becomes
    optional
  - new `tos_set_bay_service`
  - `tos_bays` returns the service and route label
  - `tos_set_bay_floor` keeps the other settings when the floor is cleared
  - `tos.late_bay_options` matches the service

---

## 18 · Overview shows punctuality only (12 Nov)

- **Overview is down to four measures**, for Today, any Day or any Month:
  - **On-time arrivals:** in by bay-window open (ETD - 30 min) plus the grace
    period
  - **Late arrivals:** in after that
  - **On-time departures:** left by the exit gate by ETD plus the grace period
  - **Late departures:** left after that

  Each tile also shows its share of all arrivals or departures. Below the
  tiles are two charts, *Arrivals* and *Departures* (on time vs late), per
  hour for a day or per day for a month. Clicking a day in the month view
  opens that day.
- **Removed from Overview:** buses let in, turned away, no-shows, trips without
  a plate, waiting for staff, "Expected at the gates" and "Why buses were
  stopped". They are still on Gate monitor and Analytics.
- **Today** now uses the same database function as Day and Month and refreshes
  every 20 seconds. *Include test reads* works for Today too.
- **Grace** is the *Late grace period* rule on Devices & rules (now 5 min), for
  both arrivals and departures. The gate log still says "Left on time" up to
  2 min after ETD.
- **Tested:**
  - In a rolled-back transaction on live data: the one arrival recorded so
    far, a late test read on 29 Oct, counts as 1 late arrival with test reads
    included and 0 without.
  - Locally with fake data: the four tiles and both charts render for Today,
    Day and Month.
- **Migration** `202611121200_terminal-operating-system_overview_punctuality.sql`:
  `tos_overview_range` returns these counts per period, day and hour. The
  signature is unchanged.

---

## 19 · Commuter dispatch: ANPR tracking only (19 Nov)

- **Commuter is separate from provincial.** Everything before this entry is
  for provincial operations: booked trips, gate rules, barriers and staff
  decisions. Commuter buses don't go through any of that. The same ANPR
  cameras only log their plates, to count dispatches per commuter route.
- **Commuter lanes:** gates now have a *mode*. Two commuter lanes were added,
  **CE1 Commuter entry** and **CX1 Commuter exit**, each with an LPR camera
  (shown under Devices & keys). They don't appear on Gate monitor, because
  there is no barrier to control.
- **Device endpoint:** a read sent for a commuter gate is logged in
  `tos.commuter_reads`.
  - The answer is always `action: "open"`, decision `TRACKED`, and the route
    shows on the gate board.
  - Retries with the same `read_id` count once, as before.
  - Provincial gates are unchanged. See [DEVICE-API.md](DEVICE-API.md) §2.6
    (v1.2).
- **New page, Commuter dispatch** (sidebar), for Today, any Day or any Month:
  - Totals: dispatches (commuter exit reads), entries, buses seen, and plates
    with no route.
  - **Dispatches per route:** entries, buses, busiest hour, and first and last
    dispatch. Export CSV.
  - Dispatches per hour, or per day for a month. Click a day to open it.
  - **Plates with no route:** staff tag a plate to a route once (and its
    operator, optionally), and its earlier reads move to that route too.
    Plates in Trip Scheduling's vehicle masterfile use their route from there.
  - Latest reads, *Test a commuter read*, and *Clear commuter test reads*.
- **Counting rule:** the same plate at the same camera within 10 minutes
  counts once, so a bus idling in view is not counted twice.
- **Tested** in a rolled-back transaction on live data:
  - masterfile plate AWD434 at CX1 → logged as ALABANG, barrier open, board
    shows ALABANG / SAFE TRIP;
  - the same read sent twice → one record;
  - read again 5 min later → still 1 dispatch; 28 min later → 2;
  - unknown plate → "no route yet", then tagged to PACITA COMPLEX and its read
    moved there;
  - a provincial read at G1 → still goes through the gate rules;
  - a commuter test read sent to G1 → refused.

  The page was checked locally with fake data.
- **Migration** `202611191000_terminal-operating-system_commuter_tracking.sql`:
  - `tos.gates.mode`, plus the CE1 / CX1 gates and their cameras
  - `tos.commuter_reads`, `tos.commuter_plates`, `tos.commuter_read_core`
  - `tos_device_read` routes commuter gates to the log
  - `tos_device_bundle` gates include `mode`
  - `tos_commuter_dispatch`, `tos_tag_commuter_plate`,
    `tos_commuter_test_read`, `tos_clear_commuter_tests`
- Pages bumped to `?v=20261119-1`.

---

## 20 · Commuter demand plan, live supply, shortage alerts and display board (3 Dec)

Steps 1-4 of the City PUV journey (supply, demand, matching, passenger info),
on top of commuter tracking (entry 19). Step 5, demand-based loading, is not
built yet.

- **Commuter dispatch now has three tabs:**
  - **Live:** one card per route for this hour.
  - **Dispatch history:** the entry-19 page, unchanged.
  - **Demand plan:** the uploaded plan and its settings.
- **1 Supply, live:** *units waiting* per route are the plates whose latest
  read is at a commuter entry camera (within 8 hours). The card also shows the
  next unit to load (the oldest one waiting).
- **2 Demand:** there are no people counters yet, so staff upload the demand
  sheet. They paste it from Excel or choose a CSV, with the columns Route,
  Time (e.g. "7-8 PM"), Pax/Hr, Headway, Capacity, and Day (optional).
  - TOS checks each row; bad rows show in red, and saving is blocked until
    they are fixed.
  - The plan can be replaced or added to.
  - TOS works out the rest with PITX's formulas:
    - arrival rate λ = pax/hr ÷ 60
    - queue = λ × headway
    - queue space = queue × 0.45 sqm per pax
    - leftover = max(0, queue − capacity)
    - extra space = leftover × 0.45
    - wait = headway/2 + (leftover ÷ capacity) × headway
- **Settings on the Demand plan tab:**
  - **space per passenger** (default 0.45 sqm)
  - **"Round the arrival rate up"**: the February demand sheet rounds λ up for
    some routes (Naic, Tanza, MOA) but not others. Off (exact) matches Dasma,
    Cavite City, Lancaster, Trece and GMA; on matches Naic, Tanza and MOA.
- **3 Matching:** each route this hour is compared with the cameras' last 60
  minutes.
  - Inputs: units needed (pax/hr ÷ capacity, rounded up), units dispatched,
    units waiting, and the actual headway (60 ÷ dispatches).
  - The queue, leftover and wait are recalculated with the actual headway.
  - Status: **Short of units** (dispatched + waiting < needed), **Units
    waiting, dispatch pace low**, **On plan**, or **No plan for this hour**.
- **Shortage alerts:** a route that turns short appears at the top of the Live
  tab. With **Turn on shortage alerts**, it also beeps and shows a desktop
  notification to anyone on that page. Alerts by SMS or Viber are not built.
- **4 Passenger info:** the new **Commuter board** (`commuter-board.html`,
  opened from the Commuter dispatch page) is a concourse display. It shows,
  per route, units waiting, the next unit, the expected wait, and a remark
  (LOADING / WAITING FOR UNITS / FEW UNITS · LONGER WAIT). It refreshes every
  20 seconds.
- **Route names in the plan must match the route names the cameras resolve
  to,** from the vehicle masterfile or staff tags (e.g. "DASMA" in both).
  Routes are stored in capitals.
- **Tested:**
  - In rolled-back transactions on live data, with simulated camera reads for
    the current hour:
    - Dasma 5 dispatched of 5 needed → On plan
    - Naic 10 dispatched + 3 waiting of 24 needed → Short of 11
    - MOA 2 + 3 waiting of 5 → Units waiting
    - routes with no units seen → Short
  - With rounding on, the February table's Naic, Tanza and MOA rows came out
    exactly (Tanza: queue 60, leftover 32, wait 49).
  - Locally with fake data: the Live, Demand plan (paste, row check, save) and
    Commuter board pages.
- **Migration** `202612031000_terminal-operating-system_commuter_demand.sql`:
  - `tos.commuter_demand`
  - rules `commuter_sqm_per_pax` and `commuter_round_lambda`
  - `tos_commuter_demand`, `tos_commuter_set_demand`,
    `tos_commuter_set_options`, `tos_commuter_live`

---

## 21 · Bay sensors: TOS confirms the bus is at its bay (4 Dec)

There is no ANPR camera at the bays, because one per bay costs too much.
**Every bay gets one cheap presence sensor** instead (loop, radar or
ultrasonic) that only says occupied or free. The entry-gate camera has already
identified the bus and sent it to its bay, so TOS joins the two signals.

- **Matching, when a bay turns occupied:**
  - A bus that entered the gate is due at this bay → the trip is **At bay**.
    This confirms boarding can start.
  - Nobody is due here, but a bus that entered hasn't reached its bay →
    **Wrong bay** alert naming the likely bus and its right bay.
  - No bus entered for it → **Unexpected vehicle** alert.
  - When the bay turns free, the trip is marked as having **left the bay**.
    It still departs at the exit camera.
- **Bus not at its bay:** a bus that entered but whose bay sensor hasn't seen
  it within N minutes is flagged. The rule is on Devices & rules ›
  *Bus not at its bay*, default 10.
- **Statuses:** Entered gate → **Going to bay** → **At bay** → Boarding →
  **Left bay** → Departed, plus **Not at bay**. A bay whose sensor has never
  reported keeps the old estimate from the entry-gate time, so bays can be
  fitted one at a time.
- **Gate monitor:** new **Bays** panel:
  - open bay alerts, with **Handled, clear**
  - how many bays are occupied and how many sensors are live
  - **Test a bay sensor**: pick a bay, then Bus in or Bus out
- **Bay timeline:**
  - a dot by each bay name for today: filled = occupied, dashed = not reporting
  - a green tick in a trip's block when its bus was seen at the bay
  - trip detail has a *Bay sensor* line, and the history now lists gate and
    bay events together
- **Passenger board:** BUS AT BAY only once the sensor has seen the bus;
  before that, BUS ARRIVING. When the bus leaves the bay, DEPARTING.
- **Devices & rules:**
  - the 27 bay sensors show as one row, with a chip per bay
  - the flow diagram now includes the bay sensors
  - the new rule *Bus not at its bay*
- **Device API v1.3:**
  - `POST /bay` with `{ bay, occupied, read_at, read_id, test }`, single or a
    batch of up to 100
  - the error code `unknown_bay`
  - sensor device ids `SNS-<bay id>`, which `/heartbeat` accepts
  - sensors need a key set to any gate
  - `tools/device-simulator.ps1 -Action bay`
- **Test data never touches real trips:** test sensor events match only test
  buses, keep their own sensor state, and are removed by **Clear test reads**.
- **Tested:**
  - In a rolled-back transaction on live data, with the 3 Dec trip LEG2000 at
    Bay 23 as a test arrival:
    - occupied → arrived; the sign text read "LEGAZPI CITY · 20:00"
    - the same state again → repeat, nothing recorded
    - another bay occupied → unexpected
    - a real (non-test) event on Bay 23 → unexpected, so the test trip was
      not touched
    - free → left
    - a bus still to reach its bay while Bay 7 filled → wrong bay, "Probably
      LEG2000, due at Bay 23"
    - device call with "Bay 33" and then "33" → the second came back as a
      duplicate; the sensor showed online
    - the snapshot carried the sensor data; **Clear test reads** removed it
  - Locally with fake data: the pages listed under Gate monitor, Bay timeline,
    Passenger board and Devices & rules above.
- **Migration** `202612041000_terminal-operating-system_bay_sensors.sql`:
  - `tos.bay_sensor_state`, `tos.bay_events`
  - `trip_state.at_bay_at`, `at_bay_id`, `left_bay_at`
  - `devices.bay_id`, one `SNS-<bay id>` row per bay, kept in step with the
    bays by `tos.ensure_bay_sensors()`, so a bay added later gets a sensor too
  - rule `bay_missing_min`
  - `tos_device_bay` (service role only), `tos_bay_sensor_test`,
    `tos_ack_bay_event`
  - updated `tos_snapshot`, `tos_set_rules`, `tos_clear_tests`
  - No change to Trip Scheduling tables.
- **Edge Function** `tos-device`: new route `/bay`, redeployed.

---

## 22 · Gate monitor: live terminal map (9 Dec)

Gate monitor now opens on a live, moving map of the terminal for admins,
instead of tables. It shows every bus between the road in and the road out,
and the hardware at each point.

- **Counters at the top:**
  - coming in in the next hour
  - inside the terminal
  - boarding now
  - due out in the next 30 min
  - **need attention** (staff decisions + bay alerts + buses due within the
    hour that the gate camera can't match); turns amber when it isn't zero
- **Road in:** each bus due in the next 60 min is a plate token, placed by
  minutes until its bay window. Tokens creep toward the entrance gate every
  5 seconds.
  - Overdue buses and buses held at the gate wait at the gate (amber;
    pulsing when held for staff).
  - Buses the camera can't match (no plate, not registered, expired
    papers) have a red dashed outline.
  - The **Entrance gate** box shows each entry barrier (closed / open /
    holding) and one light per device (camera, barrier).
- **Bays:** all bays are shown as tiles, grouped by area (Gate 2, Gate 4,
  Gate 5, other bays), each with its sensor dot. When the entry camera lets
  a bus in, its token **slides into its bay tile**.
  - The token shows the plate and ETD. A dashed blue token means the bus
    is heading to its bay; solid green means it is at the bay; filled green
    with a progress bar means it is boarding ("Boarding · 9 min left").
  - An amber tile means the sensor hasn't seen the bus yet ("Not seen at
    bay").
  - A bus that a sensor finds in another bay sits in that bay, outlined in
    red.
  - A bay with a wrong-bay or unknown-vehicle alert pulses red.
  - An empty bay whose next bus is due within the hour shows "Next 15:14 ·
    DAET".
- **Road out:**
  - a bus that has left its bay waits at the **Exit barrier** box;
  - when the exit camera reads it, it slides out and fades over 15 minutes.
- Clicking any bus opens its trip on the Bay timeline.
- A legend sits under the map.
- **Below the map:**
  - a hardware row (each gate's barrier, last read, counts and devices,
    plus the bay sensors summary);
  - the gate event log;
  - Waiting for staff;
  - Bay alerts;
  - **Fix before they arrive** (buses the camera can't match);
  - a collapsible **Testing tools** card.
- Respects the system's "reduce motion" setting: no sliding or pulsing.
- `tos.js`:
  - new `terminalMap(root)` and `barrierState()`;
  - `bayAlerts` items now carry `bayId`;
  - the bay panel is split into `sensorSummary`, `bayAlertsHtml` and
    `bayTestHtml`.
  - Asset version `20261209-1`.
- No database change.
- **Tested** locally with fake data. On the map:
  - buses on the road in, including an overdue bus, a bus with no plate and
    a bus with its window open;
  - buses in bays with every status, and a wrong-bay alert;
  - a bus waiting at the exit;
  - a departed bus fading out.

  Then:
  - "On-time bus" moved a token from the road into its bay;
  - "Bus leaves" moved one onto the road out;
  - checked at desktop and tablet widths.

---

## 23 · Gate monitor: simpler, friendlier layout (9 Dec)

Follow-up to 22. The first version of the map was hard to read: 27 large
"Free" tiles filled the screen, the road was a big empty grey box, problems
were at the bottom of the page and the wording was jargon.

- **Status strip** instead of five large cards. It reads as plain sentences:
  "4 buses arriving in the next hour · 7 in the terminal · 1 boarding ·
  3 leaving in 30 min · 3 need you" (or a green **✓ all clear**).
- **"Needs you" panel** next to the map. It stays in view while scrolling, and
  on tablets it comes first. It has one list in three parts, shown only when
  they have something in them:
  - **Bus waiting at the gate**, with the allow / deny / swap actions;
  - **Problem at a bay**;
  - **Will be stopped at the gate**, for buses with no plate, an unregistered
    plate or expired papers.

  When nothing needs a person, it shows "All clear".
- **Map:**
  - **Roads:** "Arriving · next hour" (ticks *in 60 min … now*) and
    "Departed · last 15 min". A road is only as tall as the buses on it
    need, and shows "No buses due in the next hour" when empty.
  - **Bus tags** say what matters: "in 24 min · Bay 14", "late 25 min ·
    Bay 2", "held at gate", "leaves 15:49", "at exit · Bay 11".
  - **Bay tiles** are smaller, with a big bay number and the sensor dot.
    An empty bay is plain grey with no text; a bay with a bus due within
    the hour shows "Next bus 14:49".
  - **Tile text** is plain: "Boarding · 9 min", "Boards in 34 min", "On the
    way", "Not seen yet", "Wrong bay".
  - **The legend** is shorter: At bay, Boarding, On the way to bay, Late,
    Will be stopped at gate, Problem at bay.
- **Below the map:**
  - the **Gate log** (was "Gate events");
  - **Hardware status** (each gate's barrier and devices, and the bay
    sensors) and **Testing tools**, side by side and both folded away.
- Asset version `20261209-2`.
- **Tested** locally with fake data at 1440 px and tablet width: tags sit
  in their bays, long alert text wraps, and the panel stays in view.

---

## 24 · Bays follow the redevelopment drawings, 2F and GF (9 Dec)

Source: facilities drawings **PTX.FM.OPS 109** (Redevelopment Ground Floor v2)
and **PTX.FM.OPS 110** (Redevelopment Second Floor), both dated 3 Sep 2026.

**Decisions (TOS owner):** the drawings are the real bays; they are named
"2F 1 … 2F 23" and "GF 1 … GF 37"; GF 31–37 are arrival bays; the switch
happens now and keeps existing bookings; Trip Scheduling books only the
long-haul bays.

- **Database** (migration `202612091000_terminal-operating-system_redevelopment_bays.sql`):
  - Adds 60 bays to `public.bays` with gates as drawn:
    - 2F 1–11: 2F Gate 3
    - 2F 12–23: 2F Gate 4
    - GF 1–13: GF Gate 1
    - GF 14–30: GF Gate 2
    - GF 31–37: GF Gate 3
  - `tos.bay_floor` gains `pos` (order along the floor on the drawing) and
    `kind` (boarding / arrival / jeepney). Each new bay gets its floor, route
    label from the drawing, kind and service (commuter for the jeepney,
    city and P2P bays).
  - **Only the 16 long-haul bays are switched on:** GF 1–7 and 2F 15–23.
    The others are on the map with a sensor but are never booked.
  - **The 27 old bays (Bay 1–23, 33–36) are switched off.** Their 125
    future trips keep their bay. Each switch-off is logged in Bay changes.
  - Bay sensors cover only bays on the floor plan or in service; the unused
    "planned" sensors of the old bays are removed.
  - `tos_snapshot` and `tos_bays` return floor, pos, kind, service and route
    label, sorted floor by floor.
- **Gate monitor map:** the 2nd floor is drawn above the ground floor. Bays
  appear in drawing order, split by gate, with the route painted on the
  drawing on each empty tile. Arrival bays are hatched and jeepney bays are
  blue. An **Old bays** strip appears only while trips booked before the
  switch still use them.
- **Cross-module (Trip Scheduling, @jm-jaramillo please review):**
  - approval capacity follows the active bay count, so it drops from 27 to 16;
  - `route_gate()` still returns Gate 2/4/5, which no new bay uses, so bay
    suggestions just balance over the long-haul bays.
- **Tested:** the migration was dry-run on production and rolled back:
  - 16 active bays, 60 new, 60 sensors, 0 old bays active, 27 switch-offs logged;
  - new bookings go to 2F/GF long-haul bays only.

  The map was tested locally with fake data at 1440 px.
- **Fix (same day):** a gate group's label lists every kind of bay in it, so 2F Gate 4 reads
  "arrivals & boarding" (2F 12–14 are arrival bays) and GF Gate 2 reads "jeepneys & boarding".
  Asset version `20261209-3`.
- **Bay timeline follows the layout too (same day):**
  - rows are grouped 2nd floor then Ground floor, gate by gate in drawing order, and all 60 bays are listed;
  - each row shows its route label, with arrival bays shaded and jeepney bays marked;
  - old bays appear at the bottom only while they still have trips.

  The label column is 150 px wide. Asset version `20261209-4`.

---

## 25 · Bay display: the floor plan with live bays (9 Dec)

Asked for a screen like the bay signs at Japanese bus terminals: a picture of the
floor with each bay coloured by whether a bus can use it.

- **New page `bay-display.html`** ("Bay display" in the sidebar, after Bay timeline).
- **Floor plans from the drawings** (PTX.FM.OPS 109 / 110):
  - each floor is drawn as on paper: the passenger platform with its gates on top, the row of angled bays, and the bus road below;
  - bays sit at their place along the floor, including the gap on 2F between bays 4 and 5 and the smaller jeepney bays GF 14–22;
  - the road shows the direction of travel: GF entry on the right and exit on the left, 2F ramp on the right and turnaround on the left.
- **Bay colours:**
  - **green**: free;
  - **amber**: a bus is coming in, or one is due within 15 min;
  - **red**: a bus is in the bay. This comes from the bay sensor once it reports, and from the gate readings until then;
  - **grey**: a bay Trip Scheduling does not book (arrival, jeepney, city routes) that has no sensor reporting yet.

  Under each bay is a word and a time: when the bus in it leaves, or when the next one is due. Hovering over a bay shows its route and trip.
- **Top bar:**
  - the floor's name;
  - **Free now**: bookable bays that are free with no bus due for 30 minutes, up to 6;
  - the time.
- **For screens at a gate:**
  - `?floor=GF&gate=Gate 1` shows only that gate's bays, larger;
  - `&here=Gate 1` adds a "You are here" marker;
  - **Full screen** fills the TV with the display.
- Asset version `20261209-5`.
- **Tested** locally with fake trips at 1600 px: both floors, the whole floor and the single-gate views, and the colours against the trips.
- **Sample data (same day):** a **Show sample data** button, or `?sample=1` in the link, fills the new bays with made-up buses for showing the display.
  - About a third of the bays have a bus in them, a third have one due and a third are free. Arrival and jeepney bays show a sample sensor.
  - Times count from when the button is pressed, so bays change by themselves, and the pattern restarts every 30 minutes.
  - A yellow **Sample data · not real buses** tag stays in the top bar.
  - Nothing is saved and real trips are not touched. **Show live data** switches back.

  Asset version `20261209-6`.
- **Booked trip details (same day):**
  - **Incoming buses:** a list under the plan of the trips booked in Trip Scheduling on that floor (or gate) that are on their way and arrive in the next 90 minutes, or are late, up to 10. Each row has the arrival window, bay, trip number, destination (provincial or commuter), operator and body number, plate, departure time and status (*In 6 min*, *Due now*, *Late 12 min*, *Held at gate*, *Arriving at bay*, *Not seen at bay*, *No plate yet*). Buses already in a bay show on the plan.
  - **Bay details:** clicking a bay, or a row, opens a panel with that bay's route, gate and state, and its next four bookings today.
  - While trips are still on the old bays, a line says how many there are.
  - Works with sample data too. Asset version `20261209-7`.
- **Bus details in the layout (same day):** the trip details now sit in the bays themselves rather than in a separate list (the *Incoming buses* list is gone).
  - The drawing stays at the top as a small map.
  - Below it, the floor is laid out gate by gate, left to right as on the drawing (platform bar with gate name, use and *N of M free*, plus *You are here*).
  - Every bay is a card coloured by its state. It shows the bus in it now, or the next one booked in Trip Scheduling: destination, trip number, plate, operator, arrive and depart times, and status. Underneath is the booking after that.
  - Jeepney bays are small cards. Arrival bays say *Drop-off only*, or *Dropping off passengers* when a bus is in.
  - Clicking a card still opens the bay panel with its next four bookings.
  - Trips still on the old bays are counted in the footer. Asset version `20261209-8`.
- **Simpler bay cards (same day):** each card now shows only the bay number, its state, the destination and one time: when the bus leaves if it is in the bay, otherwise when the next one arrives (*Late* when overdue).
  - Trip, plate and operator are in the panel that opens on a tap.
  - Every gate fits in one row, and the small map shows colour only.
  - Cards work with the keyboard (Enter or Space), and text is bigger in full screen.
  - Asset version `20261209-9`.
- **Upright gate layouts (same day):** the floor is no longer one horizontal row.
  - Each gate is drawn on its own, turned upright, with gates side by side: passenger platform on the left, the gate's bays top to bottom in drawing order (lowest number at the exit or turnaround end), and the bus road on the right with the entry or ramp at the bottom.
  - Beside each angled bay slot (number and state) sits its bus from Trip Scheduling: destination, *Leaves* or *Arrives* time, trip, plate, operator and status.
  - Jeepney bays are thin rows and arrival bays say *Drop-off only* or *Dropping off*.
  - The horizontal SVG map and the bay cards are gone; the gate buttons show one gate on its own.
  - Asset version `20261209-10`.
- **Upright gate layouts reverted (same day):** back to the drawn floor layout with the simple bay cards under it. `bay-display.html` and `assets/tos.css` are restored from commit `9a09143`, and the asset version is `20261209-11`.
- **Upright gate drawings (same day):** each gate is now its own floor drawing, turned upright, and the gates sit side by side.
  - Each drawing has the passenger platform on the left, the gate's bays as angled slots top to bottom in drawing order (lowest number at the exit or turnaround end), and the road on the right. The road has up-arrows, the entry or ramp at the bottom and the exit or turnaround at the top.
  - Inside each bay, filled with its state colour: number and state, the destination, trip and plate from Trip Scheduling, and the time with *leaves*, *arrives* or *late*.
  - Jeepney bays are thin slots and arrival bays say *Drop-off only* or *Dropping off*. Tapping a bay still opens its panel.
  - This replaces both the horizontal map and the bay cards. Asset version `20261209-12`.
  - Fix: gate columns are a little narrower so all three ground-floor gates fit side by side next to the menu. Asset version `20261209-13`.
- **Gate drawings now horizontal and stacked (same day):** each gate is drawn as on the plan, and the gates sit one under another so a whole floor fits one screen.
  - Each drawing has the passenger platform along the top (gate name, *You are here*), the gate's bays as tall angled slots left to right, and the road along the bottom (entry or ramp on the right, exit or turnaround on the left).
  - Inside each bay: number and state, destination, trip, plate, and a large time marked *leaves*, *arrives* or *late*.
  - Drawings keep their size and shrink only on narrow screens.
  - This replaces the upright side-by-side drawings. Asset version `20261209-14`.

## Board: schedule status filter and Map view (9 Dec 2026)

- **Passenger board status filter:** a second row of chips under All / Provincial / Commuter filters departures by status, with a count on each chip.
  - The statuses are *On time*, *Bus arriving*, *At bay / boarding*, *Delayed*, *Departed* and *Cancelled*. They group the remarks in the last column.
  - The choice is kept in the link (`board.html?status=delayed`), so a screen can be set to one view.
- **New Map view page** (`map.html`, in the menu after Passenger board): the live terminal map on its own.
  - Every bus shows its plate number on top, drawn as a plate: on the road in, at its bay, and leaving.
  - *Find a plate* highlights the matching bus, and part of a plate is enough. It is kept in the link (`map.html?plate=ABC1234`).
  - If the bus is not on the map yet, the page says where it is booked instead.
- Gate and bay monitoring stays on Gate monitor and Bay display. Asset version `20261209-15`.
- **Map view, long plate numbers (same day):** a bus with a long number in place of a plate (such as a 12–15 digit MV file number) gets its type stepped down just enough for the whole number to show in its bus, instead of being cut off. Asset version `20261209-16`.

## Bay display: Provincial and Commuter bays (10 Dec 2026)

Only provincial buses are ticketed and scheduled, so only they pass the TOS
entrance barrier, their bay (for boarding) and the exit barrier. The floor plan
still has every bay, so the display can now show one service at a time.

- **New chips on Bay display:** *All bays*, *Provincial* and *Commuter*, each with
  its number of bays. The polish pass below puts them in the display's top bar.
  - The choice uses each bay's service from Devices & rules › Bays. Arrival bays
    count as provincial; modern jeepney bays and city bus bays count as commuter.
  - Gates and floors with no bays of that service are hidden (for example, Commuter
    on the 2nd floor shows only Gate 3, bays 8–11). *Free now*, the gate counts and
    the footer count only the bays shown.
  - The choice is kept in the link (`bay-display.html?service=provincial`), so a
    screen can be set to one service. With no `service`, all bays show as before.
- Gate headings now say *Commuter* for commuter boarding bays (they said *Long haul*).
- Page script only; `tos.js` is unchanged.
- **Tested** locally with the real bay list and sample buses: all three choices on
  both floors, single-gate view, and the link.

## Polish pass: Bay display and TOS look (10 Dec 2026)

Asked for a slicker look, starting with the new Provincial / Commuter choice.

- **Bay display, service switch in the top bar:** *All bays / Provincial / Commuter*
  is now a switch in the blue bar beside the floor name, so the service shown is
  clear at a glance. The title no longer repeats it.
- **Bay display, controls:** *Floor* and *Gate* are switches in a slim bar under the
  top bar, with a shorter legend beside them (*Free*, *Due in 15 min*, *Bus in bay*,
  *Not booked*, *Tap a bay for details*). *Show sample data* and *Full screen* moved
  up next to the live indicator. The crowded row of buttons under the display is gone.
- **Bay display, full screen:** the floor and gate switches are hidden, and the
  service switch shows only the chosen service, as a label.
- **Bay display, gates:** each gate has a light header (gate name, its use, and
  *N of M free* in green, grey when none is free) instead of a second blue bar.
  The gate tag on the platform shows only the gate name, and *Arrival · Arrival*
  is no longer repeated. The *Sample data* tag is shorter.
- **Bay display, phones:** switches stay on one line, and each gate drawing keeps a
  readable size and scrolls sideways inside its card instead of shrinking.
- **All TOS pages, live indicator:** the *Live · updated* badge shared a class
  name with Gate monitor's two-column layout, which bent it out of shape. The
  layout now uses its own class (`tos-split`), so the badge is a neat single line
  everywhere.
- **Passenger board chips:** hover and keyboard focus styles.
- Element ids and data attributes the page script uses are unchanged
  (`#services`, `#floors`, `#parts`, `#sample`, `#full`, `data-svc/floor/part`).
- **Tested** locally with sample buses at 1600 x 900 and phone width (375 px): all
  three services, both floors, single-gate view and the bay panel, with no
  sideways page scroll; Gate monitor layout at both sizes.
- Released together with the Provincial / Commuter switch above. Asset version `20261209-17`.

## Menu: five items with page tabs (14 Dec 2026)

The menu had ten items. It now has five, and no page or feature was removed:

| Menu item | Tabs at the top of the page |
| --- | --- |
| **Layout** | *Live map* (was Gate monitor, still the start page) · *Bay display* · *Passenger board* · *Commuter board* |
| **Bay timeline** | none |
| **Dashboard** | *On-time performance* (was Overview) · *Utilization & reports* (was Analytics) |
| **Commuter dispatch** | none |
| **Devices & rules** | *Devices & rules* · *Trip feed* |

- **How it works:** `renderNav` in `tos.js` builds the menu from the five groups. It keeps
  the group's menu item highlighted on every page in it, and adds the group's tabs above
  the page title. Every page keeps its own file and link, so bookmarks and TV screens
  still work.
- **Map view merged into Live map:** *Find a plate* and the plate numbers on the buses
  are now on Live map. `map.html` sends old links there, keeping the plate search
  (`map.html?plate=ABC1234` opens `gates.html?plate=ABC1234`).
- Page titles follow the tabs: *Live map*, *On-time performance*, *Utilization &
  reports*. Help text that named Gate monitor now says Live map.
- New minimal style for the tabs at the end of `tos.css` (marked block, `.tos-pagetabs`).
- **Tested** locally with mock data: all ten pages show the right menu item and tabs,
  the old Map view link redirects with its plate search, and the search finds a bus on
  Live map.
- Asset version `20261209-18`.

## Layout opens on the terminal drawing, with commuter information (14 Dec 2026)

- **Layout now opens on *Terminal layout*** (`bay-display.html`, was *Bay display*): the
  terminal drawn as on the floor plans, gate by gate. Its tabs are now *Terminal layout* ·
  *Live map* · *Passenger board* · *Commuter board*. The module's start page
  (`index.html`) goes there too. Live map, with the gate tasks, is the second tab.
- **Commuter public information on the drawing:** each commuter boarding bay shows what
  the commuter board shows for its route (`tos_commuter_live`): units waiting, next unit,
  expected wait, and *SHORT* when the route lacks units. A bay with a unit loading is
  drawn as in use. Tapping the bay shows the same line as the commuter board, with its
  remark. A route belongs to a bay when its name matches the bay's route label
  (Devices & rules › Bays), so route `ALABANG` shows on the bay labelled
  "Alabang / NNSOC". Refreshes every 20 seconds.
- Commuter bays with no matching route (no commuter camera reads or demand plan for it
  yet) still show as before. *Show sample data* now also fills commuter bays with
  made-up commuter information.
- **Tested** locally with mock data: the start page opens Terminal layout, commuter bays
  show their route's units and wait, the bay details match the commuter board, and
  provincial bays are unchanged.
- Asset version `20261209-19`.

## Layout is the control screen; Passenger displays get their own menu item (14 Dec 2026)

- **Layout is for running the terminal:** *Terminal layout* now has the "Needs you"
  panel beside the drawing, the same as Live map: buses held at the gate (let in, keep
  closed, substitute bus, late-bus bay move), bay problems (clear), and buses that will
  be stopped (open the trip). Tapping a bay also shows the actions waiting on that bay.
  Actions always use real data, even while the drawing shows sample data. A screen set
  up at a gate (`?here=Gate 1`) shows the drawing only, with no admin panel.
- **New menu item *Passenger displays*:** *Passenger board* and *Commuter board* moved
  out of Layout. Layout keeps *Terminal layout* and *Live map*. The menu now has six items.
- The airport-style look for the two boards is being done by the UI session (separate entry).
- **Tested** locally with mock data: a held bus shows in the panel and on its bay, *Open
  barrier* runs from the bay, the gate-screen link hides the panel, and the board pages
  highlight *Passenger displays*.
- Asset version `20261209-20`.

## Passenger and Commuter board: airport-style display (14 Dec 2026)

- **Looks like an airport departures screen:** near-black board, amber and white capital
  letters in a fixed-width face (JetBrains Mono), alternating row bands, a large amber clock
  and a bus icon next to the title. Made to be read on a TV across the concourse.
- **Passenger board columns** are now *Time · Destination · Trip · Bay · Remarks*, each with
  a Filipino sub-heading (Oras, Destinasyon, Biyahe, Puwesto, Katayuan). The operator (and the
  service, when showing all departures) sits small under the destination.
- **Commuter board columns** get the same sub-headings (Ruta, Nakapila, Susunod, Hintay,
  Katayuan); the next unit's plate shows in cyan.
- **Remarks are coloured text**, as on airport screens: on time in white, bus arrived or
  arriving in amber, boarding and final call in green (final call still blinks), delays,
  shortages and cancellations in red, departed greyed out.
- A short bilingual note runs along the bottom of each board. The service and status filters
  stay for staff, in a darker style.
- The new look is scoped to `.tos-fids`, so remark chips elsewhere (bay details on Terminal
  layout) are unchanged. Ids `#rows`, `#clock`, `#live`, `#message` and the `r-*` remark
  classes are kept.
- **Tested** locally at 1600×900 and on mobile (the table scrolls inside the board; the page
  does not scroll sideways).

## Passenger board: sample data, 30-minute note (14 Dec 2026)

- **Show sample data** button (or `board.html?sample=1`): fills the board with 15 made-up
  departures, one for every remark (departed, final call, boarding, bus at bay, bus
  arriving, bus arrived, bus not yet arrived, delayed, cancelled, on time), each on its own
  bay, two of them commuter. Times follow the clock, so every remark always shows. A note
  above the board says it is sample data; nothing is saved. *Show live data* switches back.
- The note under the board now says **be at your bay 30 minutes before departure** (was 15),
  matching the 30-minute bay window.
- **Tested** locally with mock data: all ten remarks show, the 15 buses are on 15 different
  bays, the filters work on sample data, and switching back shows the live trips.
- Asset version `20261209-21` (released with the look change below).

## Passenger board back on the PITX blue look (14 Dec 2026)

- **Passenger board** returns to the look it had before the airport-style change: blue
  header with the red rule, white table, coloured remark chips, and the columns *ETD · Trip ·
  Destination · Operator · Bay · Remarks*. The sample-data button and the 30-minute note stay.
- The 30-minute note sits in a light blue strip along the bottom of the board, in English
  and Filipino (new `.tos-board-foot`).
- **Commuter board** stays on the airport style.
- **Tested** locally with sample data at 1600×900 and on mobile (the page does not scroll
  sideways; the table scrolls inside the board).
## Layout: two options, Terminal & roads and Gates & bays (14 Dec 2026)

- **Layout** now has two tabs, one for each layout option. **Terminal & roads** (`gates.html`,
  was Live map) is first and is the TOS start page. **Gates & bays** (`bay-display.html`, was
  Terminal layout) is second. Both keep the "Needs you" panel.
- **Terminal & roads** (option 1) draws the terminal as on the ground-floor hardware layout:
  Macapagal Boulevard, the access road, the top, east and west roads, the bay lane and the
  CAVITEX-side road, with their driving directions. It shows the three fee cameras (billing
  only, not linked to TOS), the TOS entrance barrier at the east end of the bay lane and the
  departure exit at the west end. Each gate is a band over its bays. Each bus shows where the
  cameras last saw it: on the way in (bay window within the hour), late, held or will be
  stopped, in its bay, leaving, or gone (last 15 minutes), with its plate. A **floor switch**
  shows the 2nd floor's bays in the same row and says how many buses are on the other
  floor. Click a bus for its trip, or a gate or bay for Gates & bays at that gate.
  **Show sample data** (`?sample=1`) puts made-up buses on the drawing only. **Find a plate**
  now highlights the bus on the road or its bay. It replaces the previous abstract map; the
  gate log, hardware status and testing tools stay below.
- **Gates & bays** (option 2) has a new **whole-floor strip** on top. Each gate is a band
  over exactly the bays it serves (from Devices & rules › Bays), with the bays and the bus
  road behind. Click a gate for its close-up, or click it again for the whole floor. In each
  close-up, the gate is now a band along the platform in front of all its bays, and the bus
  road is darker. The floor switch (ground / 2nd floor) works as before.
- Renamed in the help texts: Live map → Terminal & roads (Bay timeline, Devices & rules, old
  `map.html` link). `index.html` now opens Terminal & roads.
- New CSS block at the end of `tos.css` ("Layout options"), marked for the UI session.
- **Tested** locally with sample data: on the ground floor and the 2nd floor, buses appear on
  the road in, at the barrier, held and late, in bays, leaving and gone. Clicking a gate opens
  Gates & bays at that floor and gate, and the whole-floor strip highlights the picked gate.
  No new console errors.
- Asset version `20261209-22`.

## Gates set from Devices & rules (14 Dec 2026)

- **Devices & rules › Bays** now decides which bays each gate serves, and both Layout tabs
  follow it. A new **Gates on the floor plan** panel lists each floor's gates in bay order
  with their bays and bay count. Change a gate's **last bay** (for example GF Gate 1 ends at
  bay 8 instead of 13) and, after a confirmation, the bays at the boundary move to the next
  gate (GF 9–13 go to GF Gate 2), or back the other way. Each gate keeps at least one bay.
- Each bay in the list also has a **Gate** box, to move a single bay. If that splits a gate
  into two runs, the panel says so and the layout draws each run as its own band.
- Terminal & roads and Gates & bays redraw from the same gate, and Trip Scheduling's gate
  balancing (`pick_balanced_bay`, `utilization_by_gate`) uses it too.
- New function `tos_set_bay_gates(bays[], gate)` (staff only) in
  `202612141500_terminal-operating-system_bay_gate.sql`.
- **Tested** locally: GF Gate 1 set to 8 bays showed 8 bays under Gate 1 and 22 under Gate 2
  on both Layout tabs; setting it back to 13 restored them; a number past the next gate is
  refused with a message; moving one 2nd-floor bay showed the split note.
- No asset change; pages stay on asset version `20261209-22`.

## Gates: save with a button, not on every arrow click (14 Dec 2026)

- In **Gates on the floor plan**, the up/down arrows on "Last bay of this gate" asked to
  save on every click. Now typing or the arrows only preview the move ("GF 9 – GF 13 (5 bays)
  move from GF Gate 1 to GF Gate 2"), and nothing is saved until **Save** (or Enter).
  **Cancel** puts the number back. A number past the next gate shows the allowed range.
- **Tested** locally: five arrow steps from 13 to 8 showed the preview each time with no
  pop-up, one Save moved GF 9–13, and Cancel restored the number.

## Gates: add, rename and remove (14 Dec 2026)

- **Gates on the floor plan** (Devices & rules › Bays) can now add, rename and remove gates,
  not only move bays between them. A gate is the name on its bays, so no database change.
  - **Add a gate** (one per floor): a name (a new number is suggested; the floor is added in
    front, so "Gate 4" becomes "GF Gate 4") and the bay it starts at. It takes that bay and
    the rest of the gate it is in, with a preview before **Add gate**. It can't start at a
    gate's first bay (use Rename) or reuse a gate name.
  - **Rename**: a new name for all of that gate's bays on the floor. A name already in use
    is refused (to join two gates, use Remove).
  - **Remove**: gives the gate's bays to the gate before or after it, chosen with a button.
    The only gate on a floor can't be removed.
- Both Layout tabs draw the new gates in floor-plan order (gates without a set description
  show their bays' kinds instead).
- **Tested** locally: added GF Gate 5 from bay 25 (GF 25–30 left Gate 2), renamed it to
  "Gate 4" (saved as GF Gate 4), renaming to GF Gate 1 was refused, removing it gave the
  bays back to Gate 2; an added gate showed on Terminal & roads and Gates & bays.

## Gates: give any range of bays to any gate (14 Dec 2026)

- **Gates on the floor plan** is now built around ranges, because a new gate always took
  "from this bay to the end of its gate", so bays could not be placed freely.
  - Each floor shows its bays as a **strip coloured by gate**. Click the first and the last
    bay (or type them), choose a gate or type a new name, and press **Save**. Only those
    bays change; every other bay keeps its gate. A new name adds a gate. The preview says
    which gates the bays come from, and which gate would be left with no bays.
  - The gate list shows each gate's bays (for example "Bays 1–9, 16–37"), with **Rename**
    and **Remove**. Remove now offers every other gate on the floor.
  - The "last bay of this gate" boxes and the "Add a gate … starting at bay" line are
    replaced by this.
- **Tested** locally: all 37 ground-floor bays to GF Gate 1 (Gates 2 and 3 disappeared),
  then 10–15 to a new GF Gate 4 and 20–25 to a new GF Gate 5, with the other bays left on
  Gate 1; removing Gate 4 gave its bays to Gate 1. Terminal & roads drew Gate 1, Gate 5,
  Gate 1 in floor order.

## Provincial and commuter bays (14 Dec 2026)

- **The service on Devices & rules › Bays now decides what a bay is for.**
  - **Provincial** boarding bays are the only bays Trip Scheduling books, so only they
    carry trips that the ANPR entry gate clears (on time, early, late, no booking). This
    covers the automatic bay pick, staff moving a trip by hand, and the vacant bays offered
    to a late bus. Gate capacity on Analytics counts only these bays. Trips already booked
    are not moved. (Migration `202612141600_terminal-operating-system_provincial_bays_only.sql`.)
  - **Commuter** bays are not booked and not checked at the ANPR gate. Both Layout tabs
    now show them from the **bay sensor**: bus in (with the time since) or free, or
    "Sensor not reporting" until the sensor sends readings. Each commuter bay shows the
    routes set for it; tapping it on Gates & bays lists all its routes, the sensor state,
    and the Commuter board figures for its route when there are any.
  - Commuter bays have a dashed purple outline on both Layout tabs, and Terminal & roads
    has it in its legend. Sample data gives commuter bays made-up sensor readings and no
    longer puts provincial sample buses on them.
  - Switching a bay with booked trips to Commuter asks first: those trips stay, but the
    bay takes no new ones.
- Small CSS block added at the end of `tos.css` (marked "Commuter bays"). Assets `?v=20261209-23`.

## Old bays taken out of service (14 Dec 2026)

- The 27 old "Bay N" records with no floor (Bay 1–23 and 33–36) were taken out of
  service in the database, each logged in the bay history with the note "Old bay, replaced
  by the floor-plan bays". Bay 22 was an old commuter record with no trips. Trip
  Scheduling now books only the 29 provincial boarding bays on the floor plan.
- The 7 future trips that were on old bays (Balanga, Bataan, 13:15, 15–22 Dec, all still
  pending) were moved to floor-plan provincial bays with the same rule Trip Scheduling uses,
  and each operator got the usual "trip moved" notice. Today's 13:15 trip had already
  passed without arriving and was left on its old bay. The old bays can be put back in
  service on Devices & rules › Bays if needed.

## Bay plate cameras replace bay sensors; ground floor drawn right to left (14 Dec 2026)

- **Every bay is covered by a plate-recognition (ANPR) camera** instead of a presence sensor.
  The camera says which plate is in the bay, or that it is empty. Device ids stay `SNS-<bay id>`,
  now listed as "Bay camera". (Migration `202612141700_terminal-operating-system_bay_plate_cameras.sql`;
  the `tos-device` endpoint's `POST /bay` now takes `plate` and optional `confidence` instead of `occupied`.)
- **Provincial bays: internal control.** The plate is matched to its trip today. A bus in its own
  bay after clearing the gate is At bay. Otherwise Gate monitor › Bays shows an alert for staff to act
  on and clear: **No trip today**, **Wrong bay**, **Not cleared at gate** (has a trip but never
  passed the entry gate) or **Unclear plate** (read below the gate rules' minimum match).
- **Commuter, arrival and jeepney bays: utilization only.** The read is logged as bus in / bus out
  with its plate. No alerts. Both Layout tabs show the plate in the bay; until a camera reports, a
  commuter bay shows the Commuter board figures for its route.
- The dashed purple outline on commuter bays (from the previous entry) is removed: commuter bays use
  the same colours as the other bays.
- **Ground floor runs right to left**: Bay 1 and Gate 1 are on the right, where buses come in, on
  Terminal & roads, Gates & bays and the gate editor on Devices & rules. The 2nd floor is unchanged.
  On Gates & bays the gate close-ups still stack Gate 1 first.
- Testing tools: *Test a bay camera* takes a plate (Bus in) or Bay empty.
- DEVICE-API.md §2.7 rewritten for bay cameras (version 1.4); `tools/device-simulator.ps1 -Action bay`
  takes `-Plate` (leave it out for an empty bay).
- Assets `?v=20261209-24`.

## Terminal & roads: lanes and details on the drawing (14 Dec 2026)

- **Lane lines:** a dashed line between the two lanes of every road (Macapagal, access road, top,
  east and west roads, road to CAVITEX) and a solid kerb line on the bay side of the bay lane.
- **Commuter lane:** a purple lane under the bay lane, marked "no barrier", with the commuter entry
  (CE) and exit (CX) plate cameras at its ends. Hovering a camera names its gate (CE1 / CX1) and says
  it only logs plates. Its position is drawn, not surveyed: move it if the real lane is elsewhere.
- **Service strip over the bays:** Arrival, Provincial, Commuter and Jeepney, from each bay's service
  on Devices & rules. Hovering shows the bay numbers and the routes.
- **Bay details:** inside each bay, written upwards, the plate of the bus in it, or the time the next
  bus is due.
- **Names:** every road is named, and the ramps to the other floor are drawn at both ends of the
  building.
- gates.html only (styles for the new parts are inside the drawing); no asset change, still
  `?v=20261209-24`.

## Terminal & roads: legend for commuter cameras and the bay strip (14 Dec 2026)

- New legend item **Commuter lane camera (logs only)**, a purple dot matching the CE and CX
  cameras on the drawing.
- New legend row **Strip over the bays**, with the four colours of the strip above the bays:
  Arrival, Provincial, Commuter and Jeepney.
- **Tested** locally at 1600×900 and on mobile (no sideways scroll).
- Assets `?v=20261209-25`.
## Terminal & roads: full-width map, "Needs you" below (15 Dec 2026)

- The road map now uses the **whole width of the page**, so the whole terminal shows,
  including the Commuter strip and bays 1–7 that were cut off on the right.
- **Needs you** moved **below the map** (was beside it). Its cards sit in columns across
  the page, so more of them fit without scrolling.
- Only *Terminal & roads* changes (`.tos-split.is-stacked`); Gates & bays and other pages
  that use the side panel are unchanged.
- The map **never scrolls sideways** any more: it shrinks to fit the page width, and its height
  is capped to the screen so the whole drawing shows without scrolling down.
- **Tested** locally at 1600×900 (map 1219×597), 1366×768 (1040×510, fits on screen) and on
  mobile (the whole map shows, small; no sideways scroll).
- Asset version `20261209-26`.

## Layout renamed Operations; fee cameras and commuter lane off the map (15 Dec 2026)

- The menu item **Layout** is now **Operations** (same two tabs: Terminal & roads, Gates & bays). The
  page eyebrows and the help text that pointed to Layout say Operations.
- Terminal & roads no longer draws the three **terminal fee cameras** (F1-F3) or the purple
  **commuter lane** with its CE / CX cameras; both are gone from the colour key too. The road to CAVITEX
  moves back up under the bay lane. Commuter plate logging on Commuter dispatch is unchanged.
- Assets `?v=20261209-27`.

## Commuter jeepney bays shown as commuter (15 Dec 2026)

- Bug: bays set on Devices & rules as **Commuter** with bay type **Modern jeepney** (GF 14-22, Gates 7
  and 8) were drawn like provincial bays (green Free, waiting for bookings), because only commuter
  *boarding* bays were treated as commuter. Now every commuter bay except arrival bays is utilization
  only on both Operations tabs: the bay camera's plate when it reports, otherwise the Commuter board
  figures (Gates & bays) or grey until the camera reports (Terminal & roads).
- The strip over those bays reads **Jeepney (commuter)**.
- `gates.html` and `bay-display.html` only; no asset change, still `?v=20261209-27`.

## Gate 5 bays are provincial departures (15 Dec 2026)

- GF 31-37 (Gate 5) were still bay kind **arrival** from the redevelopment drawings (then an Arrival
  gate), so the Operations tabs labelled them Arrival and the bay cameras would only log bus in / out there.
  PITX uses Gate 5 for provincial departures only, so they are now **boarding** bays like GF 29-30: drawn
  as Provincial, and the bay cameras run the provincial checks (trip matched, wrong bay, not cleared, no
  trip today). Service stays provincial; 2F 12-14 stay arrival bays.
- Migration `202612151600_terminal-operating-system_gf_gate5_boarding.sql` (applied).
- Bay kind can't be changed on Devices & rules; a data change like this one is needed.

## Passenger board: "Pag-alis" removed (15 Dec 2026)

- `board.html`: the subtitle under **Departures** is now just "Parañaque Integrated Terminal Exchange"
  (the Filipino word "Pag-alis" is removed). No asset change, still `?v=20261209-27`.

## Terminal & roads sample data: moving bus demo (15 Dec 2026)

- `gates.html`: with **Show sample data** on, the roads show a made-up bus driving in from Macapagal,
  past the IN camera, into a free provincial bay, then out past the OUT camera. It plays two cases in
  turn, with a caption top left: **the right bus** (bay camera plate matches the booked trip: green tick)
  and **a different bus** (plate does not match the bus booked for the bay: red cross, flagged). While
  sample data is on, the static sample buses on the roads are not drawn; the bays still show their
  sample states. Drawing only: nothing is saved and no alert is really raised. No asset change.

## Moving bus demo: road traffic and a refused wrong plate (15 Dec 2026)

- `gates.html` (sample data only): commuter buses (purple, labelled in the caption) now keep moving on the
  roads around the terminal; they don't go through the TOS barrier
  (Macapagal, access and top roads, east road, road to CAVITEX, west road). The entrance barrier is drawn
  across the bay lane: red when closed, green when it lifts. Case 2 is now **a wrong plate**: the IN camera
  does not find the plate on today's trips, the barrier stays closed, and the bus is turned back out by the
  road to CAVITEX (flagged in Needs you). Case 1 (the right bus) is unchanged apart from the barrier opening
  for it. Drawing only; nothing is saved. No asset change.

## Moving bus demo: buses turn with the road (15 Dec 2026)

- `gates.html` (sample data only): the moving buses are now turned to the way they are heading, so they run
  upright on the east and west roads and swing round the corners, instead of always lying flat. Plates stay
  readable. Drawing only. No asset change.

## Bay timeline: 30 min / Hour / Day scale (21 Dec 2026)

- `bays.html`: a **30 min / Hour / Day** switch on the timeline panel changes how much time the bay rows show.
  **30 min** is the usual view (a grid line every 30 minutes, the most detail); **Hour** shows twice the time on
  screen with hourly lines; **Day** fits the whole terminal day (04:00-24:00) in the panel with lines every 2 hours.
  The choice is kept in the address (`?scale=60` or `?scale=day`). No asset change.

## Bay timeline: sample data and filters (21 Dec 2026)

- `bays.html`: **Show sample data** fills the provincial bays with made-up trips through the day in every state
  (booked, no plate, overdue, at bay, boarding, departed, no-show), for checking the timeline. Nothing is saved.
- Filters above the timeline: **floor** (all / 2nd / ground), **bay type** (provincial, commuter, jeepney, arrival),
  **trip status**, and **Only bays with trips**; **Clear filters** resets them. The panel header shows how many trips
  the filters leave. Filters, the time scale and sample data are kept in the address (`?floor=GF&type=prov&status=Boarding&busy=1&sample=1`).

## Bay timeline: cleaner layout (21 Dec 2026)

- `bays.html`: the filters, status buttons and sample-data switch moved into one **Filters** button next to the time scale;
  it shows how many filters are on. The colour key moved under the timeline. The trip detail panel only opens when a
  trip is selected (with a close button), so the timeline uses the full width otherwise. A small **Sample data** tag
  replaces the long notice. Toolbar styles are a marked `<style>` block in the page (can move to tos.css).

## 30-minute bay rule (21 Dec 2026)

- `bays.html`: sample departures are now on 15-minute times, and the next departure on the same bay is at least 30
  minutes later (e.g. 11:15 then 11:45), so a bay never has more than 2 departures an hour. Before, times like 11:08
  and 11:47 could appear.
- Migration `202612211200_terminal-operating-system_bay_30min_gap.sql` (applied with the user's OK): Trip Scheduling's
  bay picker no longer proposes a bay with another trip within 15 minutes; approving a trip re-picks pending proposals
  on that bay within 15 minutes; a new trigger stops an approved trip being put within 30 minutes of another on the
  same bay (staff moves, late-bus moves, approvals); the late-bus bay finder follows the same rule. Existing bookings
  are unchanged.
- The migration file was uploaded in its own commit (244a00f) after the page and logs, and recorded in
  `public._schema_migrations`.