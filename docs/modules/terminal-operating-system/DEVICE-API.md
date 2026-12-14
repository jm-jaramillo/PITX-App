# TOS Device API: interface agreement

This document is the contract between the **PITX Terminal Operating System (TOS)** and the gate hardware
(LPR cameras, RFID readers, boom barriers) and the **gate integration software** that IT or the vendor
writes against the camera/barrier SDK.

The split is simple:

| Side | Owns | Talks to |
| --- | --- | --- |
| **Hardware vendor / IT** | Cameras, barriers, the vendor SDK, and a small **gate controller** program at the gate (PC or edge box) | The SDK on one side, this API on the other |
| **TOS (PITX App)** | The gate rules, trips, vehicle masterfile, staff screens, records | This API |

TOS never talks to the SDK directly, and the gate controller never decides anything on its own while online.
The controller's job is: **camera read → send to TOS → do what TOS says with the barrier.**

```
LPR camera ──SDK──▶ Gate controller ──HTTPS──▶ TOS device endpoint ──▶ gate rules + Trip Scheduling
Boom barrier ◀─SDK── Gate controller ◀──JSON── { "action": "open" | "keep_closed" | "staging" | "wait_for_staff" }
```

---

## 1. Connection

| Item | Value |
| --- | --- |
| Base URL | `https://nuezknlzwfkfxlicrgol.supabase.co/functions/v1/tos-device` |
| Protocol | HTTPS (TLS 1.2+), JSON bodies, UTF-8 |
| Authentication | Header `x-device-key: tos_…` on every call except `/ping` |
| Time | All times ISO 8601 with time zone, e.g. `2026-11-03T06:15:42+08:00` or UTC `…Z` |
| Outbound only | The gate controller calls out to TOS. No inbound ports need to be opened at PITX. |

### Device keys

* Staff create keys in **TOS › Devices & rules › Device keys**. A key is shown **once**; TOS stores only a hash.
* A key can be limited to one gate (e.g. *Entry Gate 1 only*) or allowed for **any gate** (one controller serving several gates).
* Revoking a key stops it immediately (`401`). If a key is lost or leaked: revoke it and create a new one.
* Store the key in the controller's config, not in source code. Do not send it by chat or email.

### Gate and device IDs (current TOS setup)

| Gate ID | Gate | Direction | Device IDs for heartbeats |
| --- | --- | --- | --- |
| `G1` | Entry Gate 1 | entry | `G1-LPR`, `G1-RFID`, `G1-BAR` |
| `G2` | Entry Gate 2 | entry | `G2-LPR`, `G2-BAR` |
| `X1` | Exit Gate | exit | `X1-LPR`, `X1-BAR`, `X1-RFID` |
| `CE1` | Commuter entry | entry, **commuter** | `CE1-LPR` |
| `CX1` | Commuter exit | exit, **commuter** | `CX1-LPR` |

Commuter lanes (`mode: commuter` in `/bundle`) are log-only: see §2.6.

The current list is also in the `gates` part of `GET /bundle`.

---

## 2. Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/ping` | Is TOS reachable? No key needed. Returns server time. |
| `POST` | `/read` | One plate read. Returns the decision and what to do with the barrier. |
| `POST` | `/reads` | Up to 100 queued reads (after an outage), oldest first. |
| `GET` | `/event?id=N` | Current state of a read, used while waiting for staff. |
| `POST` | `/bay` | Bay camera: the plate of the bus in a bay, or empty (one read, or up to 100). See §2.7. |
| `POST` | `/heartbeat` | Device status, every 60 seconds. |
| `GET` | `/bundle` | Rules, gates, today's trips and the vehicle masterfile, for offline fallback. |

### 2.1 `POST /read`

Request:

```json
{
  "gate": "G1",
  "plate": "ABC 1234",
  "confidence": 0.97,
  "read_at": "2026-11-03T06:15:42+08:00",
  "read_id": "G1-20261103-061542-0001",
  "test": false
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `gate` | yes | Gate ID from the table above |
| `plate` | yes | Plate as read. Spaces and dashes are ignored, case does not matter. |
| `confidence` | yes | Camera's read confidence, **0 to 1** (convert from % if the SDK gives 0–100) |
| `read_at` | recommended | When the camera saw the bus. Defaults to the time TOS receives it. Must be within the last 3 days and not in the future. |
| `read_id` | recommended | Unique ID the controller makes for this read. Makes retries safe (see §3). |
| `test` | no | `true` = test read; shown as a test and can be cleared from the Gate monitor. |

Response `200`:

```json
{
  "event_id": 1234,
  "duplicate": false,
  "gate": "G1",
  "plate": "ABC1234",
  "decision": "ALLOW",
  "category": "On time",
  "reason": "On schedule",
  "pending": false,
  "resolution": null,
  "open_barrier": true,
  "action": "open",
  "trip": { "booking_id": "…", "trip_number": "LUC1400", "route": "LUCENA", "etd": "2026-11-03T14:00:00+08:00" },
  "bay": { "id": 12, "name": "Bay 12", "gate": "Gate 2" },
  "display": { "line1": "PROCEED TO BAY 12", "line2": "LUC1400 LUCENA 14:00", "color": "green" },
  "read_at": "2026-11-03T06:15:42+08:00",
  "test": false
}
```

`bay` is the trip's assigned bay from Trip Scheduling (`null` when there is no trip or no bay yet).
`display` is ready-made text for the LED board at the gate (see §2.1a).

**The controller acts on `action` only:**

| `action` | Controller does | When |
| --- | --- | --- |
| `open` | Open the barrier | Booked trip on time, exit gate, or staff let it in |
| `keep_closed` | Keep the barrier closed; show `display` on the gate board if there is one | No trip, expired documents, staff refused, … (per the gate rules) |
| `staging` | Keep closed; direct the bus to staging | Bus is earlier than the early-entry window |
| `wait_for_staff` | Keep closed and poll `GET /event?id=<event_id>` every 2–3 s until `action` changes | Unclear read, unregistered plate, late, substitute bus |

`decision`, `category` and `reason` are for logs and staff screens. Rules can change in TOS without any change at the gate.

#### 2.1a Gate display (driver directions)

If the gate has an LED board or screen, the controller shows `display.line1` and `display.line2` in `display.color`
whenever it gets an answer (from `/read` or from polling `/event`). TOS writes the text, so the controller needs no logic:

| Situation | `line1` | `line2` | `color` |
| --- | --- | --- | --- |
| Booked trip, let in | `PROCEED TO BAY 12` | trip number, destination, ETD | `green` |
| Let in, no bay assigned yet | `PROCEED` | `ASK MARSHAL FOR YOUR BAY` | `green` |
| Too early | `PROCEED TO STAGING` | `ENTRY FROM 13:00` | `amber` |
| Waiting for staff | `PLEASE WAIT` | `STAFF ARE CHECKING` | `amber` |
| Refused | `ENTRY NOT ALLOWED` | `PLEASE SEE TERMINAL OFFICE` | `red` |
| Exit gate | `THANK YOU` | `SAFE TRIP` | `green` |

When staff decide on a waiting bus, the next `/event` poll returns the new text (e.g. `PLEASE WAIT` becomes
`PROCEED TO BAY 12`). Lines are upper case and can be up to about 40 characters (long destination names);
scroll or cut them to fit the board. Keep the text on the board for about 20 seconds or until the next bus is read.

### 2.2 `GET /event?id=1234`

Same response shape as `/read`. While staff are deciding, `pending` is `true` and `action` is `wait_for_staff`.
Once they decide, `action` becomes `open` or `keep_closed`. Stop polling after 10 minutes and keep the barrier closed.

### 2.3 `POST /reads` (batch, after an outage)

```json
{ "reads": [ { "gate": "G1", "plate": "ABC1234", "confidence": 0.96, "read_at": "…", "read_id": "…" }, … ] }
```

Response: `{ "results": [ { "read_id": "…", "status": 200, …same fields as /read… }, … ] }`, in the same order.
A bad item gets its own `status` (`400`/`403`/`422`) without stopping the others. A bad key fails the whole call with `401`.

### 2.4 `POST /heartbeat`

```json
{ "devices": [ { "id": "G1-LPR", "status": "online" }, { "id": "G1-BAR", "status": "fault" } ] }
```

`status` is `online`, `offline` or `fault`. Send every **60 seconds**. TOS shows the status and last heartbeat on
Overview and Devices & rules. Response: `{ "updated": 2, "unknown_or_not_allowed": [], "server_time": "…" }`.

### 2.5 `GET /bundle`

Everything a controller needs to decide on its own if the internet drops:

```json
{
  "generated_at": "…", "date": "2026-11-03", "key_gate": "G1", "bay_window_min": 30,
  "rules": { "early_min": 30, "grace_min": 5, "on_late": "REVIEW", "on_expired": "DENY",
             "on_no_booking": "DENY", "on_unregistered": "REVIEW", "on_substitute": "REVIEW", "min_confidence": 85 },
  "gates": [ { "id": "G1", "name": "Entry Gate 1", "direction": "entry" } ],
  "trips": [ { "trip_number": "LUC1400", "route": "LUCENA", "plate_no": "ABC1234", "etd": "…", "bay": "Bay 5",
               "arrived_at": null, "departed_at": null, "held": false, "denied": false } ],
  "vehicles": [ { "plate_no": "ABC1234", "operator_id": "…", "route": "LUCENA",
                  "cpc_validity": "2027-01-31", "orcr_validity": "2026-12-15" } ]
}
```

Refresh at least **every 5 minutes** and at the start of each day. About 300 KB (most of it the vehicle masterfile).

---

### 2.6 Commuter lanes (ANPR tracking only)

Commuter buses don't go through the gate rules or the barriers. The same ANPR cameras on the commuter lanes
send their reads to the same `POST /read` (or `/reads`) with the commuter gate ID (`CE1`, `CX1`). TOS only
logs the plate. It never holds the bus, and the answer is always:

```json
{ "event_id": 812, "commuter": true, "duplicate": false, "gate": "CX1", "plate": "AWD434",
  "decision": "TRACKED", "category": "Commuter", "reason": "Commuter bus logged · ALABANG",
  "action": "open", "open_barrier": true, "route": "ALABANG",
  "display": { "line1": "ALABANG", "line2": "SAFE TRIP", "color": "green" },
  "read_at": "…", "test": false }
```

* If a commuter lane has a barrier, keep it open (or don't fit one). Never wait for staff on these lanes.
* `read_id`, `read_at`, offline queueing and retries work exactly as in §3–§4.
* A **dispatch** is a read at a commuter **exit** camera. The same plate at the same camera within 10 minutes
  counts once, so a bus idling in view is not counted twice.
* `route` comes from Trip Scheduling's vehicle masterfile, or from staff tagging the plate on the TOS
  *Commuter dispatch* page. It can be `null` for a plate TOS doesn't know yet; the read is still logged.
* `/event` polling is not used for commuter reads.

### 2.7 Bay cameras (`POST /bay`)

**Every bay has one plate-recognition (ANPR) camera** looking at the bus in the bay. It reports the plate it
sees, or that the bay is empty. What TOS does with a read depends on the bay's service (Devices & rules › Bays):

* **Provincial boarding bays** (booked by Trip Scheduling, cleared at the entry gate): the plate is matched to
  its trip today. A bus in its own bay after clearing the gate is **At bay**. Anything else is flagged on
  Gate monitor › Bays for staff to act on (internal control).
* **Commuter, arrival and modern jeepney bays** (not booked, not cleared): the plate is recorded as bus in /
  bus out, for bay utilization only. No alerts.

```
Entry LPR ── "NKC1637, trip CEB1600, go to Bay 12" ──▶ TOS ◀── "Bay 12: NKC1637" ── Bay 12 camera
                                                       └──▶ CEB1600 is AT BAY → boarding can be announced
```

Send a read **only when what the camera sees changes**: a bus came in (its plate), the bay emptied
(`plate: null`), or a different bus is in. Debounce it (same plate for ~10 s, empty for ~20 s) so a bus
passing behind does not count.

```json
POST /bay
{ "bay": "Bay 12", "plate": "NKC1637", "confidence": 0.94, "read_at": "2026-12-04T15:31:05+08:00", "read_id": "B12-000431", "test": false }
{ "bay": "Bay 12", "plate": null, "read_at": "2026-12-04T16:02:40+08:00", "read_id": "B12-000432" }
```

* `bay`: the bay's name as in TOS (`"Bay 12"`), or just its number (`"12"` or `12`).
* `plate`: the plate read, or `null` (or `""`) when the bay is empty. Spaces and dashes are ignored.
* `confidence` (0 to 1) is optional. Below the gate rules' *minimum match* the read is flagged `unclear`.
* Several reads at once (after an outage, oldest first): `{ "events": [ { … }, { … } ] }`, at most 100.
  The answer is `{ "results": [ … ] }`, one per read, in the same order.
* Bay cameras report with a **terminal-wide key** (gate set to *any gate*). A key limited to one gate gets `403 wrong_gate`.
* A `/bay` read also counts as a heartbeat for that bay's camera. Cameras can also be listed in `/heartbeat`
  with device ID `SNS-<bay id>` (shown on Devices & rules, e.g. Bay 33 is `SNS-24`).

Answer:

```json
{ "event_id": 55, "bay": "Bay 12", "bay_id": 12, "plate": "NKC1637", "occupied": true, "kind": "arrived",
  "booking_id": "…", "trip_number": "CEB1600", "reason": "CEB1600 NKC1637 reached Bay 12",
  "display": "CEBU · 16:00", "duplicate": false, "server_time": "…" }
```

| `kind` | Bay | When | What TOS does |
| --- | --- | --- | --- |
| `arrived` | Provincial | The bus cleared the gate and is in its own bay | Trip is **At bay**; the passenger board shows BUS AT BAY, then BOARDING |
| `wrong_bay` | Provincial | The bus cleared the gate but is in another bay | Alert on Gate monitor naming the bus and its right bay |
| `not_cleared` | Provincial | The bus has a trip today but never cleared at the entry gate | Alert on Gate monitor |
| `unexpected` | Provincial | The plate has no trip today | Alert on Gate monitor |
| `unclear` | Any | Plate read below the minimum match | Alert on Gate monitor: check the camera view |
| `bus_in` | Commuter, arrival, jeepney | A bus came in | Recorded with its plate, for utilization |
| `bus_out` | Commuter, arrival, jeepney | The bus left | Recorded, for utilization |
| `left` | Provincial | The bay emptied, or a different bus came in, and a trip was at this bay | Trip marked as left the bay (it departs at the exit camera) |
| `cleared` | Provincial | The bay emptied and no trip was matched there | Recorded only |
| `repeat` | Any | Same as the last read | Nothing new recorded |

* `display` is optional text for a **bay sign** if one is fitted (route and ETD, or `WRONG BAY · SEE MARSHAL`,
  `NOT CLEARED · SEE MARSHAL`, `BAY RESERVED · SEE MARSHAL`).
* Staff clear a bay alert on Gate monitor with **Handled, clear** once they have dealt with it.
* A bus that entered but whose bay camera has not read it within **N minutes** (Devices & rules ›
  *Bus not at its bay*, default 10) is flagged on Gate monitor. TOS works this out itself; the camera sends nothing.
* Until a bay's camera has reported at least once, TOS keeps estimating "at bay" from the entry-gate time,
  so cameras can be fitted one bay at a time.
* `read_id`, `read_at`, retries and offline queueing work as in §3–§4.

## 3. Reliability rules

1. **Timeouts:** wait at most **3 seconds** for `/read`. If no answer, treat TOS as offline (§4).
2. **Retries are safe** when the same `read_id` is sent again: TOS returns the original answer with `"duplicate": true` and records nothing new. Always set `read_id`.
3. **Clock:** keep the controller clock in sync (NTP). `/ping` returns server time for checking.
4. **One bus, one read:** the controller should debounce, so a bus sitting at the barrier sends one read, not one per frame.
5. **Order:** queued reads go oldest first, so they are judged in the order buses arrived.

## 4. When the internet is down

| Step | Controller does |
| --- | --- |
| Detect | `/read` times out or fails to connect |
| Decide locally | Using the last `/bundle`: plate on a trip today within its bay window → open; registered bus too early → staging; anything else → keep closed and call the gate marshal (or the marshal uses the manual override) |
| Record | Queue every read with its `read_at`, `read_id` and what the controller did |
| Recover | When `/ping` works again, send the queue with `POST /reads` (100 at a time), then fetch a new `/bundle` |

TOS judges the queued reads by `read_at`, so arrival times in reports stay correct.
The barrier must also have a **manual override** at the gate that works with no network at all.

## 5. Errors

| HTTP | `error` | Meaning | Controller does |
| --- | --- | --- | --- |
| 400 | `bad_request` | Missing or wrong fields | Fix the integration; do not retry as is |
| 401 | `unauthorized` | Missing, wrong or revoked key | Stop and alert IT |
| 403 | `wrong_gate` | Key is limited to another gate | Fix the gate ID or the key |
| 404 | `not_found` | Unknown event or route | — |
| 422 | `unknown_bay` | `/bay` named a bay TOS doesn't have | Fix the bay name in the camera config |
| 422 | `rejected` | TOS refused the read (unknown gate, bad confidence, `read_at` too old/in future) | Log it; do not retry as is |
| 5xx / timeout | — | TOS or the network is down | Offline mode (§4); retry later with the same `read_id` |

Body: `{ "error": "wrong_gate", "message": "this key is for gate G1, not X1" }`

## 6. Testing without hardware

* Send `"test": true` on reads. They appear on the Gate monitor as tests and are removed with **Clear test reads**.
* `tools/device-simulator.ps1` (in this folder) acts as a gate controller from any Windows PC:

```powershell
.\device-simulator.ps1 -KeyFile key.txt -Action demo -Gate G1
.\device-simulator.ps1 -KeyFile key.txt -Action read -Gate G1 -Plate ABC1234 -Confidence 0.6
.\device-simulator.ps1 -KeyFile key.txt -Action wait -EventId 1234
.\device-simulator.ps1 -KeyFile key.txt -Action offline -Gate G1 -Plate ABC1234,XYZ5678
.\device-simulator.ps1 -KeyFile key.txt -Action bay -Bay "Bay 12" -Plate NKC1637   # leave out -Plate for an empty bay
```

* Bay cameras without hardware: Gate monitor › **Bays** › *Test a bay camera* (type a plate, then Bus in, or Bay empty).
  Test reads only match test buses, and are removed with **Clear test reads**.

* curl:

```bash
curl -s -X POST "https://nuezknlzwfkfxlicrgol.supabase.co/functions/v1/tos-device/read" -H "x-device-key: $TOS_DEVICE_KEY" -H "content-type: application/json" -d '{"gate":"G1","plate":"ABC1234","confidence":0.97,"read_id":"test-1","test":true}'
```

Acceptance before go-live: each scenario in the demo (booked, unknown, unclear, early, late, exit, staff
decision, offline queue and retry) gives the right barrier action on the real hardware.

## 7. Questions for the vendor

1. Which SDK/API does the camera expose (HTTP push, TCP, ONVIF events, vendor DLL)? Can the camera itself call an HTTPS URL, or do we need a controller PC/edge box?
2. Read confidence: what scale, and what is typical for PH plates in rain/at night?
3. Barrier control: relay/IO from the camera, or a separate controller? Open/close commands and their response time?
4. Does the camera buffer reads when the network is down? How many, with timestamps?
5. Can it debounce one bus into one read? Does it send an image we should keep?
6. Manual override at the barrier: how, and is it logged?
7. Time sync (NTP) and the camera's time zone setting.
8. Who maintains the controller program after go-live, and how are updates delivered?
9. Is there an LED board or screen at each gate for driver directions (§2.1a)? How many characters per line, and how is it driven?
10. Bay cameras (§2.7): can one camera cover one bay reliably (angle, front or rear plate, buses parked nose-in)? Can one
    controller collect all bay cameras on a floor and call `/bay`? Debounce settings, and how a camera reports a fault?

## 8. Change control

This contract is versioned with the PITX-App repository. New optional fields may be added to responses at
any time; controllers must ignore fields they don't know. Removing or renaming a field needs a new
version agreed with IT and the vendor.

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-11-03 | First version: read, batch reads, event poll, heartbeat, bundle |
| 1.1 | 2026-11-11 | Answers add `bay`, `trip.etd` and `display` (driver directions for the gate board) |
| 1.2 | 2026-11-19 | Commuter lanes `CE1` / `CX1`: log-only ANPR reads (§2.6); `/bundle` gates carry `mode` |
| 1.3 | 2026-12-04 | Bay sensors: `POST /bay` (§2.7), one presence sensor per bay (`SNS-<bay id>`), error `unknown_bay` |
| 1.4 | 2026-12-14 | Bay cameras replace bay sensors: `POST /bay` sends `plate` (or `null` when empty) and optional `confidence` instead of `occupied`; new kinds `not_cleared`, `unclear`, `bus_in`, `bus_out` |
