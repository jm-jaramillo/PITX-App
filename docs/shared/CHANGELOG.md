# Shared platform and core database log

Changes to `docs/shared/`, `supabase/functions/` and `core` migrations.
Newest first. Owners: @jm-jaramillo @Jcbllanto16 @victoriaronald

## 2026-12-14 - `tos-device`: `/bay` takes the bay camera plate (@Jcbllanto16)
- `supabase/functions/tos-device/index.ts`: `POST /bay` now takes `plate` (text, or `null` when the bay is
  empty) and optional `confidence` instead of `occupied`, because every bay now has a plate camera instead
  of a presence sensor. Deployed as version 3 (`verify_jwt = false` as before). Needs the TOS migration
  `202612141700_terminal-operating-system_bay_plate_cameras.sql` (applied). See the TOS CHANGELOG,
  "Bay plate cameras replace bay sensors".

## 2026-12-11 - Profile completion: Company owner optional (@jm-jaramillo)
- `platform.js`: `isOperatorProfileComplete` no longer requires `company_owner`; `index.html`
  banner text updated. See Trip Scheduling CHANGELOG 145.

## 2026-12-11 - Hold-to-show password on the sign-in page (@jm-jaramillo)
- `docs/login.html`: an eye button inside the Password field shows the password only while it is
  held down (mouse, touch or pen; Space/Enter held on the keyboard). It returns to dots on release,
  pointer cancel, losing focus, switching window or tab, and on submit. The long-press menu and text
  selection are suppressed so touch devices behave. Applies to every role. Page-local styles and script
  only; nothing in `shared/` changed.
- Follow-up (same day): the eye button was 4px too low and stuck out of the bottom edge of the box. It is now
  26px, centred inside the field, with the shared button transform/shadow disabled so it no longer shifts
  on hover or press.

## 2026-12-11 - Operator profile completion gate (@jm-jaramillo)
- `platform.js`: `guardPage(role, { allowIncompleteProfile })` redirects an operator with an
  incomplete company profile to the profile page; new exports `isOperatorProfileComplete` and
  `getOperatorProfileStatus`. `index.html` shows an Operator Profile card and locks module
  cards until the profile is complete. See Trip Scheduling CHANGELOG 144.

## 2026-12-09 - `public.bays`: redevelopment layout, 2F and GF (@Jcbllanto16; @jm-jaramillo please review)
- Migration `202612091000_terminal-operating-system_redevelopment_bays.sql` (applied). It follows
  drawings PTX.FM.OPS 109 and 110.
- Adds 60 bays, "2F 1"–"2F 23" and "GF 1"–"GF 37", with gates "2F Gate 3/4" and "GF Gate 1/2/3".
- Only the long-haul bays are active: GF 1–7 and 2F 15–23 (16 bays).
- The 27 old bays (Bay 1–23, 33–36) are inactive. Their 125 future bookings keep their bay.
- **Trip Scheduling effects:**
  - per-slot approval capacity follows the active bay count, so it goes from 27 to 16;
  - `route_gate()` still returns Gate 2/4/5, which no new bay uses, so `pick_balanced_bay` only
    balances over the 16 long-haul bays.
- Details in the TOS CHANGELOG, entry 24.

## 2026-12-04 - `tos-device`: bay sensor route `/bay` (@Jcbllanto16)
- `supabase/functions/tos-device/index.ts`: new `POST /bay` for the presence sensor at each bay
  (`{ bay, occupied, read_at, read_id, test }`, or `{ events: [...] }` up to 100). It calls
  `tos_device_bay` (service role only), and a new error code is `unknown_bay` (422). Other routes are
  unchanged. Contract: DEVICE-API.md v1.3 §2.7; details in the TOS CHANGELOG, entry 21.

## 2026-12-04 - Sidebar: minimize to an icon rail, smooth slide in and out (@Jcbllanto16)
- **Minimize button:** `platform.js` `renderNav` adds a small icon button («) in the sidebar
  header. It sits at the right of the module-name line under the PITX logo, and shrinks the
  menu to a 76 px icon rail.
  - In the rail, only the button stays at the top, centred, showing », and it expands the
    menu again.
  - The module name now shows on one line (a `<br>` in a module's brand label becomes a
    space).
  - The choice is remembered per browser (`localStorage` key `pitx-sidebar-mini`).
  - Each link has a `title` tooltip, so its name shows on hover in the rail.
  - Link text is now wrapped in `<span class="label">`.
- **Unchanged:** the ☰ button in the top bar still hides the sidebar completely.
- **Motion:** `styles.css` (new block at the end) moves the sidebar width, its margin when
  hidden, the labels and the PITX mark with one easing curve,
  `cubic-bezier(0.22, 1, 0.36, 1)` over 0.34 s, so the page beside it glides along.
  - Nothing animates on page load: `renderNav` adds `.is-ready` after the first frame.
  - Turned off for `prefers-reduced-motion`.
- **Phones (≤ 600 px):** the rail does not apply there. The minimize button is hidden, and
  the overlay sidebar behaves as before. Between 600 and 860 px (e.g. a laptop with
  Windows display scaling), the overlay sidebar can be minimized too.
- **Same-day fixes:**
  - The button was first hidden below 860 px, so it didn't show on scaled laptop screens.
  - The PITX logo was clipped. It now shows in full (206 px).
  - The button first sat at the bottom of the sidebar as a labelled "Minimize" row. It moved
    to the header so the menu stays clean.
- **Affects every module's sidebar** (Trip Scheduling, TOS, Ticketing). No module code changed.
- **Tested** locally with the real `platform.js` and `styles.css` on a TOS page:
  - minimize: 236 → 76 px in about 0.3 s, eased
  - expand back
  - ☰ hide and show
  - the state survives a reload, with no animation on load
  - icons centred in the rail
  - phone width: the minimize button is hidden and ☰ opens the full menu

## 2026-11-19 - Operator photo in the top bar (@jm-jaramillo)
- `platform.js`: for operators, `renderNav` now calls `showHeaderPhoto`, which replaces the
  initials in the account avatar with the operator's approved profile photo
  (`operator_profiles.logo_path`, signed URL from the `operator-docs` bucket). Best-effort:
  with no photo, or on any error, the initials stay. Staff and other roles are unchanged.
  See Trip Scheduling CHANGELOG 139.

## 2026-11-18 - Styles for the Trip Scheduling UX pass (@jm-jaramillo)
- `styles.css`: +61 lines of additive rules (toasts, styled dialogs, request stepper and
  summary strip, busy-slot markers, kiosk mode). No existing selector changed. See Trip
  Scheduling CHANGELOG for the UX pass.

## 2026-11-11 - `onLiveChange` live-update helper (@jm-jaramillo)
- `platform.js`: new export `onLiveChange(tables, refresh)`, built on Supabase Realtime. Bursts
  are merged, a refresh is held back while a dialog is open or someone is typing in a row, and
  the page refreshes when the tab wakes or reconnects. The notification bell now updates live
  through it. Migration `202611121000_trip-scheduling_admin_booking_profile_approval_realtime`
  put the tables in the `supabase_realtime` publication. Only Trip Scheduling pages use it so
  far; TOS and Ticketing can call it the same way. See Trip Scheduling CHANGELOG 127.

## 2026-11-13 - `.badge-duplicate` for the fifth LTFRB status (@jm-jaramillo)
- `styles.css`: new `.badge-duplicate`, added alongside the existing `.badge-no_record`
  rules in both badge blocks so it inherits the same amber. Additive only - no existing
  selector changed, and nothing outside Trip Scheduling renders it today.
- Why amber rather than neutral: `duplicate` and `no_record` both mean LTFRB's record
  needs fixing before a unit can run, as against `inactive`, which is simply out of
  service. See Trip Scheduling CHANGELOG 133 and migration
  `202611131400_trip-scheduling_ltfrb_status_duplicate.sql`.

## 2026-11-11 - `supabase/functions/tos-device` Edge Function (@Jcbllanto16)
- New Edge Function `tos-device` (deployed 3 Nov, `verify_jwt = false`). This is
  the endpoint that gate cameras, barriers and the gate controller call. It
  authenticates with a per-device `x-device-key` created in TOS (Devices & rules
  > Device keys), which is stored hashed. It calls only the `tos_device_*`
  functions, which only the service role can run.
- Routes: `/read`, `/reads`, `/event`, `/heartbeat`, `/bundle`, `/ping`.
  Answers include the barrier action and the gate display text
  ("PROCEED TO BAY nn").
- The contract for IT and the vendor is
  `docs/modules/terminal-operating-system/DEVICE-API.md`. Details are in the
  Terminal Operating System CHANGELOG, entries 11 and 13.
## 2026-11-10 - Ticketing card renamed Ticketing and Boarding (@victoriaronald)
- `modules.js`: the Ticketing card's name is now "Ticketing and Boarding" (was Ticketing and
  Booking). Same id, path and roles (Ticketing CHANGELOG entry 20).

## 2026-11-06 - Operators can open Ticketing and Booking (@victoriaronald)
- `modules.js`: the Ticketing card now also shows for `operator`, which opens as that operator's
  bus company only (Ticketing CHANGELOG entry 12). Operators now land on the module list with two
  modules instead of going straight to Trip Scheduling, and get the "All modules" link.

## 2026-11-06 - Ticketing and Booking card opens (@victoriaronald)
- `modules.js`: removed `comingSoon` from Ticketing and Booking now that
  `docs/modules/ticketing/index.html` exists. It opens the demo (the prototype on sample data in
  the browser) until the Supabase pages are built.
- The card is shown to `staff` and, new, `ticketing` (Ticketing Admin). Ticketing Admins now land
  on the portal with two modules instead of going straight to Trip Scheduling, and get the
  "All modules" link.

## 2026-11-06 - Ticketing build plan approved
- Updated the note in `modules.js` (plan approved). `comingSoon` stays until Ticketing has pages.

## 2026-11-06 - Core shared master-data layer (applied)
- Added and applied `supabase/migrations/202611061000_core_shared_master_data.sql`: `core` schema with
  operators (78), vehicles (1,832), destinations (104) and gates, plus links from `tos.route_service` and the
  ticketing tables. Recorded in `public._schema_migrations`.
- Link report after applying: `tos.route_service` 4/4 and all bookings linked to destinations. Ticketing is
  still unlinked: 5 companies without operator, 20 buses without vehicle, 6 routes without destination
  (demo data does not match real plates or names). The new foreign keys are `NOT VALID` until those are fixed
  (owner: @victoriaronald).
