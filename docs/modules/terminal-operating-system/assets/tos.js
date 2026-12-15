// Terminal Operating System module helpers: the day snapshot, gate status
// rules, live refresh, formatting and the module's sidebar. Everything that is
// not specific to TOS lives in ../../../shared/platform.js and is re-exported
// here so pages keep a single import.
//
// Data comes only from the public.tos_* functions (see
// supabase/migrations/*_terminal-operating-system_init.sql). Trips and
// vehicles reach TOS through Trip Scheduling's feed functions; this module
// never queries Trip Scheduling's tables.

import { renderNav as renderShell, ICONS, supabase, escapeHtml } from "../../../shared/platform.js";
export * from "../../../shared/platform.js";

/* -------------------------------------------------------------------- nav */

// Six menu items. An item that covers several pages shows them as tabs at the
// top of each of those pages; the menu item stays highlighted on all of them.
// The first page of an item is where its menu link goes. Operations is the admin's
// control screen; the screens passengers see are under Passenger displays.
const SCREEN_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M7 8h6M7 11.5h10M9 20h6M12 16v4"/></svg>';
const GROUPS = [
  { label: "Operations", icon: ICONS.bus, pages: [
    ["gates.html", "Terminal & roads"],
    ["bay-display.html", "Gates & bays"],
  ] },
  { label: "Passenger displays", icon: SCREEN_ICON, pages: [
    ["board.html", "Passenger board"],
    ["commuter-board.html", "Commuter board"],
  ] },
  { label: "Bay timeline", icon: ICONS.bays, pages: [["bays.html", "Bay timeline"]] },
  { label: "Dashboard", icon: ICONS.chart, pages: [
    ["overview.html", "On-time performance"],
    ["analytics.html", "Utilization & reports"],
  ] },
  { label: "Commuter dispatch", icon: ICONS.users, pages: [["commuter.html", "Commuter dispatch"]] },
  { label: "Devices & rules", icon: ICONS.building, pages: [
    ["rules.html", "Devices & rules"],
    ["feed.html", "Trip feed"],
  ] },
];

/** Sidebar for TOS pages (staff only), plus the tabs of the current menu item. */
export function renderNav(profile) {
  renderShell(profile, {
    brand: "Terminal<br />Operations",
    links: GROUPS.map((g) => ({ href: g.pages[0][0], label: g.label, icon: g.icon })),
  });
  const here = location.pathname.split("/").pop() || "bay-display.html";
  const group = GROUPS.find((g) => g.pages.some(([href]) => href === here));
  if (!group) return;
  // The shell highlights only an exact link; highlight the item for every page in it.
  const link = document.querySelector(`#nav .sidebar-links a[href="${group.pages[0][0]}"]`);
  link?.setAttribute("aria-current", "page");
  if (group.pages.length < 2) return;
  const head = document.querySelector("main .page-head");
  if (!head || document.getElementById("tos-pagetabs")) return;
  const tabs = document.createElement("nav");
  tabs.id = "tos-pagetabs";
  tabs.className = "tos-seg tos-pagetabs";
  tabs.setAttribute("aria-label", group.label);
  tabs.innerHTML = group.pages
    .map(([href, label]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`)
    .join("");
  head.before(tabs);
}

/* ------------------------------------------------------------------- time */

// A trip's ETD is its Trip Scheduling slot start. Its bay window opens this
// many minutes earlier; the gate rules are measured from the window start.
export const BAY_WINDOW = 30;
// Boarding is announced this many minutes before ETD.
export const BOARDING = 15;

const pad = (n) => String(n).padStart(2, "0");

/** Minutes since the terminal day's midnight as "HH:MM" (24-hour, as on the gate screens). */
export function fmt(m) {
  if (m == null || Number.isNaN(m)) return "--:--";
  m = Math.floor(m);
  m = ((m % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** A stored timestamp in terminal (Manila) time, e.g. "Oct 28, 2026, 6:16 PM". */
export function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-PH", {
    timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}

/** Today's terminal (Manila) date as YYYY-MM-DD. */
export function manilaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

/* ---------------------------------------------------------------- snapshot */

/**
 * Turns a tos_snapshot() result into the model every page renders from.
 * Times become minutes since the day's Manila midnight; `now()` follows the
 * server clock.
 */
export function buildModel(s) {
  const dayStartMs = Date.parse(s.day_start);
  const offsetMs = Date.parse(s.now) - Date.now();
  const toMin = (t) => (t ? (Date.parse(t) - dayStartMs) / 60000 : null);
  const r = s.rules || {};

  const vehicles = {};
  (s.vehicles || []).forEach((v) => (vehicles[v.plate_no] = v));

  const trips = (s.trips || []).map((t) => ({
    id: t.booking_id,
    route: t.route,
    operatorId: t.operator_id,
    operator: t.operator_name,
    trade: t.trade_name,
    trip: t.trip_number,
    plate: t.plate_no,
    bay: t.bay_name || "—",
    bayId: t.bay_id,
    bayGate: t.bay_gate,
    dep: toMin(t.etd),
    slot: toMin(t.etd) - BAY_WINDOW,
    arrivedAt: toMin(t.arrived_at),
    departedAt: toMin(t.departed_at),
    // Bay camera: when the bus's plate was seen in a bay, which bay, and when it left it.
    atBayAt: toMin(t.at_bay_at),
    atBayId: t.at_bay_id ?? null,
    leftBayAt: toMin(t.left_bay_at),
    held: !!t.held,
    denied: !!t.denied,
    isTest: !!t.is_test,
    // "commuter" or "provincial", from the TOS route list (Devices & rules).
    service: t.service === "commuter" ? "commuter" : "provincial",
  }));
  const byId = {};
  trips.forEach((t) => (byId[t.id] = t));

  const events = (s.events || []).map((e) => ({
    id: e.id,
    at: toMin(e.created_at),
    gate: e.gate_id,
    plate: e.plate,
    conf: Number(e.confidence),
    decision: e.decision,
    cat: e.category || "",
    reason: e.reason || "",
    bid: e.booking_id,
    trip: e.trip_number,
    route: e.route,
    pending: !!e.pending,
    resolution: e.resolution,
    resolvedAt: toMin(e.resolved_at),
    by: e.resolved_by_name,
    opened: !!e.barrier_opened,
    isTest: !!e.is_test,
    // Plate that was on the trip before staff swapped this bus onto it ("none" if it had none).
    swappedFrom: e.swapped_from,
    // Plate staff typed for the bus when swapping (may differ from the camera read).
    swappedTo: e.swapped_to,
    // Plate staff typed when deciding an unregistered or unclear read.
    confirmedPlate: e.confirmed_plate,
  }));

  const gates = {};
  (s.gates || []).forEach((g) => (gates[g.id] = { ...g, devices: [] }));
  const devices = (s.devices || []).map((d) => ({ ...d, hb: toMin(d.last_heartbeat) }));
  devices.forEach((d) => d.gate_id && gates[d.gate_id]?.devices.push(d));

  // One plate camera per bay (device SNS-<bay id>): which plate is in the bay,
  // or empty. A camera counts as live once it has reported (status no longer
  // "planned"); until then the pages fall back to timing from the entry gate.
  const sensors = {};
  devices.filter((d) => d.bay_id != null).forEach((d) => (sensors[d.bay_id] = { device: d, real: null, test: null }));
  (s.bay_sensors || []).forEach((x) => {
    const e = sensors[x.bay_id] || (sensors[x.bay_id] = { device: null, real: null, test: null });
    e[x.is_test ? "test" : "real"] = { occupied: !!x.occupied, plate: x.plate ?? null, since: toMin(x.changed_at), bid: x.booking_id };
  });
  const sensorLive = (bayId) => {
    const d = sensors[bayId]?.device;
    return !!d && d.status !== "planned" && d.status !== "not installed";
  };
  const bayEvents = (s.bay_events || []).map((e) => ({
    id: e.id,
    at: toMin(e.created_at),
    bayId: e.bay_id,
    occupied: !!e.occupied,
    kind: e.kind,
    bid: e.booking_id,
    suggested: e.suggested_id,
    trip: e.trip_number,
    route: e.route,
    plate: e.plate,
    reason: e.reason || "",
    isTest: !!e.is_test,
    acked: !!e.acknowledged_at,
  }));

  const date = s.date;
  return {
    date,
    isToday: date === manilaToday(),
    dayLabel: new Date(`${date}T12:00:00+08:00`).toLocaleDateString("en-PH", {
      timeZone: "Asia/Manila", weekday: "short", day: "numeric", month: "short", year: "numeric",
    }),
    rules: {
      early: r.early_min, grace: r.grace_min, late: r.on_late, docs: r.on_expired,
      nobook: r.on_no_booking, unreg: r.on_unregistered, conf: r.min_confidence,
      bayMissing: r.bay_missing_min ?? 10,
    },
    trips, byId, events, vehicles, gates, devices,
    sensors, sensorLive, bayEvents,
    bays: s.bays || [],
    now: () => (Date.now() + offsetMs - dayStartMs) / 60000,
    pending: () => events.filter((e) => e.pending),
  };
}

/* ------------------------------------------------------------- statuses */

export const STATUS_CLASS = {
  Booked: "s-sched",
  "No plate": "s-muted",
  Overdue: "s-warn",
  "In staging": "s-hold",
  "At gate · review": "s-hold",
  "Entered gate": "s-ok",
  "Going to bay": "s-sched",
  "Not at bay": "s-warn",
  "At bay": "s-ok",
  "Left bay": "s-done",
  Boarding: "s-board",
  Departed: "s-done",
  "Denied entry": "s-bad",
  "No-show": "s-bad",
};

/**
 * Where a trip stands, from what the gate and bay cameras have recorded.
 * With a live camera on its bay, a bus is "At bay" (and can board) only once
 * the camera has read its plate there; before that it is "Going to bay", and "Not at
 * bay" after rules.bayMissing minutes. Without a live camera, the old timing
 * from the entry gate applies.
 */
export function tripStatus(M, t, now = M.now()) {
  if (t.denied) return "Denied entry";
  if (t.departedAt != null) return "Departed";
  if (t.arrivedAt != null) {
    const sensed = t.atBayAt != null;
    if (sensed && t.leftBayAt != null) return "Left bay";
    const live = M.sensorLive?.(t.bayId);
    if (sensed || !live) {
      if (now >= t.dep - BOARDING) return "Boarding";
      if (sensed) return "At bay";
      return now - t.arrivedAt < 3 ? "Entered gate" : "At bay";
    }
    return now - t.arrivedAt > M.rules.bayMissing ? "Not at bay" : "Going to bay";
  }
  if (t.held) return "In staging";
  if (M.events.some((e) => e.pending && e.bid === t.id)) return "At gate · review";
  if (now > t.dep + 20) return "No-show";
  if (now > t.slot + M.rules.grace) return "Overdue";
  if (!t.plate) return "No plate";
  return "Booked";
}

export const pill = (text, cls) => `<span class="tos-pill ${cls}">${escapeHtml(text)}</span>`;
export const tripPill = (M, t) => {
  const s = tripStatus(M, t);
  return pill(s, STATUS_CLASS[s]);
};

/* ------------------------------------------------------------ bay cameras */

const bayName = (M, id) => M.bays.find((b) => b.id === id)?.name ?? `Bay ${id}`;
const ALERT_KINDS = ["unexpected", "wrong_bay", "not_cleared", "unclear"];

/**
 * Open bay alerts on provincial bays, for an admin to act on (still there,
 * not cleared by staff): a plate with no trip today, a bus in the wrong bay,
 * a bus that never cleared at the entry gate, or a plate the camera could not
 * read clearly. Also a bus that entered the gate but its bay's camera has not
 * seen it within rules.bayMissing minutes.
 */
export function bayAlerts(M, now = M.now()) {
  const out = [];
  M.bayEvents
    .filter((e) => !e.acked && ALERT_KINDS.includes(e.kind))
    .forEach((e) => {
      const st = M.sensors[e.bayId]?.[e.isTest ? "test" : "real"];
      if (!st || !st.occupied || Math.abs(st.since - e.at) > 0.05) return; // bay freed since
      out.push({ type: e.kind, at: e.at, bayId: e.bayId, bay: bayName(M, e.bayId), reason: e.reason, eventId: e.id, isTest: e.isTest, bid: e.suggested });
    });
  M.trips
    .filter((t) => tripStatus(M, t, now) === "Not at bay")
    .forEach((t) =>
      out.push({
        type: "missing", at: t.arrivedAt, bayId: t.bayId, bay: t.bay, bid: t.id, isTest: t.isTest,
        reason: `${t.trip ?? "Trip"} ${t.plate ?? ""} entered at ${fmt(t.arrivedAt)} but ${t.bay}'s camera has not seen it (${Math.round(now - t.arrivedAt)} min)`,
      })
    );
  return out.sort((a, b) => b.at - a.at);
}

const BAY_ALERT = {
  unexpected: ["No trip today", "s-bad"],
  wrong_bay: ["Wrong bay", "s-warn"],
  not_cleared: ["Not cleared at gate", "s-bad"],
  unclear: ["Unclear plate", "s-warn"],
  missing: ["Not at bay", "s-warn"],
};

/** Bay cameras at a glance: "3 occupied · 6 of 27 cameras live". */
export function sensorSummary(M) {
  const ids = Object.keys(M.sensors).map(Number);
  const live = ids.filter((id) => M.sensorLive(id)).length;
  const occupied = ids.filter((id) => M.sensors[id].real?.occupied).length;
  return { total: ids.length, live, occupied, text: live ? `${occupied} occupied · ${live} of ${ids.length} bay cameras live` : `${ids.length} bay cameras planned, none reporting yet` };
}

/** Bay alert cards (no trip, wrong bay, not cleared, unclear, not at bay), or "" when there are none. */
export function bayAlertsHtml(M, busy = false, alerts = bayAlerts(M)) {
  if (!alerts.length) return "";
  return `<ul class="tos-queue">${alerts
        .map((a) => {
          const [label, cls] = BAY_ALERT[a.type];
          return `<li><span class="stripe"></span><div>
            <div class="t">${pill(label, cls)} ${escapeHtml(a.bay)}${a.isTest ? ' <span class="tos-pill s-muted">Test</span>' : ""}</div>
            <div style="margin-top:4px">${escapeHtml(a.reason)}</div>
            <div class="d">since ${fmt(a.at)}</div>
            <div class="a">${a.eventId ? `<button type="button" class="btn-outline" data-act="bayack" data-id="${a.eventId}"${busy ? " disabled" : ""}>Handled, clear</button>` : ""}${a.bid ? `<button type="button" class="btn-outline" data-act="trip" data-id="${escapeHtml(a.bid)}">Open trip</button>` : ""}</div>
          </div></li>`;
        })
        .join("")}</ul>`;
}

/** Test bay camera: pick a bay, type a plate (Bus in) or Bay empty (test reads only match test buses). */
export function bayTestHtml(M, busy = false) {
  const opts = M.bays.filter((b) => b.floor || b.active !== false).map((b) => {
    const st = M.sensors[b.id]?.test;
    return `<option value="${b.id}">${escapeHtml(b.name)}${b.service === "commuter" ? " · commuter" : ""}${st?.occupied ? ` · test: ${escapeHtml(st.plate ?? "in")}` : ""}</option>`;
  }).join("");
  return `<p class="subtle" style="margin: 0 0 8px">Test a bay camera: a plate in a bay, or the bay empty. Only test buses (from the gate tests) are matched.</p>
      <div class="toolbar"><select id="baytest-bay" aria-label="Bay">${opts}</select>
      <input id="baytest-plate" placeholder="Plate, e.g. ABC1234" maxlength="12" aria-label="Plate the bay camera reads" style="max-width:150px" />
      <button type="button" class="btn-outline" data-act="baytest" data-v="1"${busy ? " disabled" : ""}>Bus in</button>
      <button type="button" class="btn-outline" data-act="baytest" data-v="0"${busy ? " disabled" : ""}>Bay empty</button></div>`;
}

/** Bays panel: alerts, camera summary and the test-camera tool. */
export function bayPanelHtml(M, busy = false) {
  const alerts = bayAlerts(M);
  return `<div class="tos-panel-head"><h3>Bays<span class="tos-count${alerts.length ? "" : " is-zero"}">${alerts.length}</span></h3>
    <span class="subtle">${sensorSummary(M).text}</span></div>` +
    (bayAlertsHtml(M, busy, alerts) || `<p class="tos-none">No bay alerts. A plate in a provincial bay with no trip today, in the wrong bay, or not cleared at the gate, or a bus that doesn't reach its bay within ${M.rules.bayMissing} min of entering, shows here.</p>`) +
    `<div style="padding: 12px 16px; border-top: 1px solid var(--divider)">${bayTestHtml(M, busy)}</div>`;
}

const DECISION = {
  ALLOW: ["Allowed", "s-ok"],
  DENY: ["Denied", "s-bad"],
  HOLD: ["Held in staging", "s-hold"],
  REVIEW: ["Needs decision", "s-sched"],
  EXIT: ["Exited", "s-done"],
};

export function decisionLabel(e) {
  if (e.resolution === "ALLOWED" && e.swappedFrom) return `Plate swapped by ${e.by || "staff"}`;
  if (e.resolution) return `${e.resolution === "ALLOWED" ? "Allowed" : "Denied"} by ${e.by || "staff"}`;
  if (e.decision === "ALLOW" && e.cat === "Early") return "Released";
  return (DECISION[e.decision] || [e.decision])[0];
}

export function decisionPill(e) {
  const cls = e.resolution
    ? e.resolution === "ALLOWED" ? "s-ok" : "s-bad"
    : (DECISION[e.decision] || [null, "s-done"])[1];
  return pill(decisionLabel(e), cls) + (e.isTest ? ` ${pill("Test", "s-muted")}` : "");
}

export const plateChip = (M, plate) =>
  plate
    ? `<span class="tos-plate${M.vehicles[plate] ? "" : " is-unknown"}">${escapeHtml(plate)}</span>`
    : `<span class="tos-plate is-missing">No plate</span>`;

export function docsExpired(v, date) {
  return !!v && ((v.cpc_validity && v.cpc_validity < date) || (v.orcr_validity && v.orcr_validity < date));
}

/* ------------------------------------------------- substitute buses */

/**
 * Trips a bus held as "Substitute bus" could be swapped onto: same operator
 * and destination as the vehicle, not yet in, entry window open or overdue.
 * Mirrors tos.substitute_trips() in the database, which re-checks on swap.
 */
export function substituteTrips(M, e, now = M.now()) {
  const v = M.vehicles[e.plate];
  if (!v) return [];
  return M.trips
    .filter((t) => t.operatorId === v.operator_id && t.route === v.route && t.plate !== e.plate)
    .filter((t) => t.arrivedAt == null && !t.denied && t.dep >= now - 60 && t.slot - M.rules.early <= now)
    .sort((a, b) => Math.abs(a.slot - now) - Math.abs(b.slot - now));
}

/**
 * The swap form staff have open, kept here so a page refresh redraws it with
 * what they typed. Only one is open at a time.
 */
export const swapDraft = { event: null, trip: null, plate: "" };

/** True while staff are typing a plate, so pages hold off redrawing that card. */
export function swapFormActive() {
  return swapDraft.event != null && !!document.activeElement?.closest?.("[data-swap-form]");
}

/* ------------------------------------------------- late bus: find a bay */

// Where a late bus can go, per read (tos_late_bay_options): own bay at a later
// slot, then the same gate, then the same floor. Fetched once per read.
const lateOptions = {};
let lateRerender = () => {};
const LATE_STEP = { 1: "same bay", 2: "same gate", 3: "same floor" };

function loadLateOptions(id) {
  if (lateOptions[id]) return lateOptions[id];
  lateOptions[id] = { loading: true };
  supabase.rpc("tos_late_bay_options", { p_event: id }).then(({ data, error }) => {
    lateOptions[id] = error ? { error: error.message } : data;
    lateRerender();
  });
  return lateOptions[id];
}

function lateActionsHtml(e, keep, off) {
  const o = loadLateOptions(e.id);
  const open = `<button type="button" class="btn-outline" data-act="allow" data-id="${e.id}" data-plate="${escapeHtml(e.plate)}"${off}>Open barrier anyway</button>`;
  if (o.loading) return `<span class="subtle" style="align-self:center">Finding a vacant bay…</span>${keep}`;
  if (o.error) return `<span class="subtle" style="align-self:center">Could not search bays: ${escapeHtml(o.error)}</span>${open}${keep}`;
  if (!o.options.length) {
    return `<span class="subtle" style="align-self:center">No vacant bay on this floor in the next 2 hours.</span>${open}${keep}`;
  }
  const t = (iso) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" });
  const label = (x) =>
    x.keeps_time && x.bay_id === o.original.bay_id
      ? `Let in · ${escapeHtml(x.bay)} as booked`
      : `${escapeHtml(x.bay)} · departs ${t(x.etd)}`;
  const btn = (x, primary) =>
    `<button type="button" class="${primary ? "btn-primary" : "btn-outline"}" data-act="late-move" data-id="${e.id}"
      data-bay="${x.bay_id}" data-slot="${x.slot}" data-label="${escapeHtml(x.bay)} at ${t(x.etd)}"${off}>${label(x)} <span style="opacity:.75;font-weight:500">(${LATE_STEP[x.step]})</span></button>`;
  const [best, ...rest] = o.options;
  return `${btn(best, true)}${rest.slice(0, 2).map((x) => btn(x, false)).join("")}${keep}`;
}

/**
 * Wires the late-bus buttons on a page: moves the trip to the chosen bay and
 * time in Trip Scheduling and opens the barrier. `after()` reloads the page data.
 */
export function handleLateMoves({ rerender, after }) {
  lateRerender = rerender;
  let moving = false;
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest('[data-act="late-move"]');
    if (!b || b.disabled || moving) return;
    moving = true;
    b.disabled = true;
    const id = Number(b.dataset.id);
    const done = await act(
      "tos_move_late_trip",
      { p_event: id, p_bay: Number(b.dataset.bay), p_slot: Number(b.dataset.slot) },
      (r) => (r.moved ? `${r.plate}: barrier opened. Trip moved to ${b.dataset.label}.` : `${r.plate}: barrier opened, ${r.bay} as booked.`)
    );
    moving = false;
    delete lateOptions[id]; // refetch if it is still waiting (e.g. the bay was just taken)
    if (done) await after();
    else rerender();
  });
}

/**
 * Buttons for a read waiting on staff. A late bus gets the vacant bays TOS
 * found (own bay later, same gate, same floor). A substitute bus gets one "Swap onto"
 * button per candidate trip; choosing one asks for the plate number on the
 * bus before anything changes (Trip Scheduling's staff_set_booking_plate then
 * checks the swap). Anything else gets Open barrier.
 */
export function reviewActionsHtml(M, e, busy = false) {
  const off = busy ? " disabled" : "";
  const keep = `<button type="button" class="btn-danger-outline" data-act="deny" data-id="${e.id}" data-plate="${escapeHtml(e.plate)}"${off}>Keep closed</button>`;
  if (e.cat === "Unregistered vehicle" || e.cat === "Unclear plate read") {
    // Either way staff decide, they record the plate actually on the bus.
    const inputId = `confirm-plate-${e.id}`;
    const value = swapDraft.event === e.id && swapDraft.trip == null ? swapDraft.plate : "";
    return `<form class="tos-swap" data-swap-form data-mode="confirm" data-id="${e.id}">
        <label for="${inputId}">Plate number on the bus</label>
        <div class="tos-swap-row">
          <input id="${inputId}" name="plate" required autocomplete="off" spellcheck="false" maxlength="12"
            placeholder="Type the plate, e.g. ${escapeHtml(e.plate)}" value="${escapeHtml(value)}"${off} />
          <button type="submit" name="decision" value="allow" class="btn-primary"${off}>Let in</button>
          <button type="submit" name="decision" value="deny" class="btn-danger-outline"${off}>Keep closed</button>
        </div>
        <p class="subtle">Camera read <b>${escapeHtml(e.plate)}</b>. Required for the gate record either way. If the plate is a registered bus with a trip today, letting it in records the arrival on that trip.</p>
      </form>`;
  }
  if (e.cat === "Late" && e.bid) return lateActionsHtml(e, keep, off);
  if (e.cat !== "Substitute bus") {
    return `<button type="button" class="btn-primary" data-act="allow" data-id="${e.id}" data-plate="${escapeHtml(e.plate)}"${off}>Open barrier</button>${keep}`;
  }
  const trips = substituteTrips(M, e);
  if (!trips.length) {
    return `<span class="subtle" style="align-self:center">No trip of this operator is due any more.</span>${keep}`;
  }
  const label = (t) => `${t.trip || t.route} · ${fmt(t.dep)}`;
  const open = trips.find((t) => swapDraft.event === e.id && swapDraft.trip === t.id);
  if (open) {
    const inputId = `swap-plate-${e.id}`;
    return `<form class="tos-swap" data-swap-form data-id="${e.id}" data-trip="${escapeHtml(open.id)}" data-label="${escapeHtml(open.trip || open.route)}">
        <label for="${inputId}">Plate number on the bus for ${escapeHtml(label(open))}</label>
        <div class="tos-swap-row">
          <input id="${inputId}" name="plate" required autocomplete="off" spellcheck="false" maxlength="12"
            placeholder="Type the plate, e.g. ${escapeHtml(e.plate)}" value="${escapeHtml(swapDraft.plate)}"${off} />
          <button type="submit" class="btn-primary"${off}>Swap and open barrier</button>
          <button type="button" class="btn-outline" data-act="swap-cancel"${off}>Cancel</button>
        </div>
        <p class="subtle">Camera read <b>${escapeHtml(e.plate)}</b>. ${
          open.plate ? `The trip is booked with ${escapeHtml(open.plate)}.` : "The trip has no plate yet."
        } The plate you type replaces it in Trip Scheduling.</p>
      </form>`;
  }
  return (
    trips
      .map(
        (t) => `<button type="button" class="btn-primary" data-act="swap-open" data-id="${e.id}" data-trip="${escapeHtml(t.id)}"${off}>Swap onto ${escapeHtml(
          label(t)
        )}${t.plate ? ` (was ${escapeHtml(t.plate)})` : " (no plate)"}</button>`
      )
      .join("") + keep
  );
}

/**
 * Wires the plate forms on a page: the substitute-bus swap form (open, type,
 * cancel, submit) and the plate confirmation on unregistered / unclear reads.
 * `onSwap({ event, trip, plate, label })` performs a swap,
 * `onConfirm({ event, plate, allow })` a confirmation; both resolve truthy on
 * success. `rerender()` redraws the page.
 */
export function handleSwapForms({ onSwap, onConfirm, rerender }) {
  let swapping = false;
  document.addEventListener("click", (e) => {
    const open = e.target.closest('[data-act="swap-open"]');
    if (open && !open.disabled) {
      Object.assign(swapDraft, { event: Number(open.dataset.id), trip: open.dataset.trip, plate: "" });
      rerender();
      document.querySelector("[data-swap-form] input")?.focus();
    } else if (e.target.closest('[data-act="swap-cancel"]')) {
      Object.assign(swapDraft, { event: null, trip: null, plate: "" });
      rerender();
    }
  });
  document.addEventListener("input", (e) => {
    const form = e.target.closest("[data-swap-form]");
    if (!form) return;
    if (form.dataset.mode === "confirm") Object.assign(swapDraft, { event: Number(form.dataset.id), trip: null });
    swapDraft.plate = e.target.value.toUpperCase();
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-swap-form]");
    if (!form) return;
    e.preventDefault();
    if (swapping) return;
    const typed = form.querySelector("input")?.value ?? swapDraft.plate;
    const plate = typed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (plate.length < 2) {
      toast("Type the plate number shown on the bus.");
      form.querySelector("input")?.focus();
      return;
    }
    swapping = true;
    const done = await (form.dataset.mode === "confirm"
      ? onConfirm({ event: Number(form.dataset.id), plate, allow: e.submitter?.value === "allow" })
      : onSwap({ event: Number(form.dataset.id), trip: form.dataset.trip, plate, label: form.dataset.label })
    ).finally(() => (swapping = false));
    if (done) Object.assign(swapDraft, { event: null, trip: null, plate: "" });
    rerender();
  });
}

/* --------------------------------------------------- expected at the gates */

/**
 * What the gate will make of a booked trip's bus when it arrives, judged
 * from Trip Scheduling's data before any camera read: [label, class, ready].
 */
export function gateReadiness(M, t) {
  if (!t.plate) return ["No plate assigned", "s-bad", false];
  const v = M.vehicles[t.plate];
  if (!v) return ["Plate not in masterfile", "s-bad", false];
  if (docsExpired(v, M.date)) return ["Documents expired", "s-bad", false];
  return ["Ready", "s-ok", true];
}

/**
 * Approved trips whose bus has not reached the gate yet: overdue ones first
 * (up to 20 minutes past ETD), then those whose bay window opens within
 * `horizon` minutes.
 */
export function expectedTrips(M, horizon = 120, now = M.now()) {
  return M.trips
    .filter((t) => t.arrivedAt == null && t.departedAt == null && !t.denied)
    .filter((t) => t.dep >= now - 20 && t.slot <= now + horizon)
    .sort((a, b) => a.slot - b.slot);
}

/** "Expected at the gates" panel body: a table, or an empty note. */
export function expectedHtml(M, { horizon = 120, limit = 12 } = {}) {
  const now = M.now();
  const rows = expectedTrips(M, horizon, now);
  if (!rows.length) {
    const next = M.trips.find((t) => t.arrivedAt == null && !t.denied && t.slot > now + horizon);
    return `<p class="tos-none">${
      M.trips.length === 0
        ? "No approved trips in Trip Scheduling for today."
        : next
          ? `No buses due in the next ${horizon / 60} hours. Next bay window opens ${fmt(next.slot)}.`
          : "No more buses due today."
    }</p>`;
  }
  const notReady = rows.filter((t) => !gateReadiness(M, t)[2]).length;
  return `
    ${notReady ? `<p class="tos-note" style="margin:12px 16px 0">${notReady} of ${rows.length} cannot be matched by the gate camera yet. Fix them in Trip Scheduling before the bus arrives.</p>` : ""}
    <div style="overflow-x:auto"><table>
      <thead><tr><th>Bay window</th><th>Trip</th><th>Plate</th><th>Bay</th><th>Gate check</th><th>Status</th></tr></thead>
      <tbody>${rows
        .slice(0, limit)
        .map((t) => {
          const [label, cls] = gateReadiness(M, t);
          return `<tr class="row-clickable" data-act="trip" data-id="${escapeHtml(t.id)}">
            <td class="tos-num">${fmt(t.slot)}<span class="cell-sub">ETD ${fmt(t.dep)}</span></td>
            <td><span class="cell-strong">${escapeHtml(t.route)}</span><span class="cell-sub">${escapeHtml(t.trip ?? "")} · ${escapeHtml(t.trade || t.operator || "")}</span></td>
            <td>${plateChip(M, t.plate)}</td>
            <td>${t.bayId ? `<span class="bay-tag">${escapeHtml(t.bay)}</span>${t.bayGate ? `<span class="cell-sub">${escapeHtml(t.bayGate)}</span>` : ""}` : '<span class="muted">No bay</span>'}</td>
            <td>${pill(label, cls)}</td>
            <td>${tripPill(M, t)}</td>
          </tr>`;
        })
        .join("")}</tbody></table></div>
    ${rows.length > limit ? `<p class="tos-none" style="padding-top:8px">and ${rows.length - limit} more. See the Bay timeline.</p>` : ""}`;
}

/* ------------------------------------------------------ live terminal map */

/** Barrier state for one gate from its reads: [class, label]. */
export function barrierState(M, gateId, now = M.now()) {
  const evs = M.events.filter((e) => e.gate === gateId);
  const last = evs[0];
  const holding = M.pending().some((e) => e.gate === gateId);
  const open = !holding && last && last.opened && now - (last.resolvedAt ?? last.at) < 1.2;
  return holding ? ["is-hold", "Holding"] : open ? ["is-open", "Open"] : ["", "Closed"];
}

const MAP_AHEAD = 60; // road in: buses whose bay window opens within this many minutes
const MAP_GONE = 15; // road out: buses that left within this many minutes
const MAP_ROWS = 3; // token rows on each road
const TOKEN_W = 112;
const ROW_H = 40;

/** Where a trip's bus belongs on the map now, or null when it isn't shown. */
function mapPlace(M, t, now) {
  if (t.denied) return null;
  const s = tripStatus(M, t, now);
  if (t.departedAt != null) {
    const ago = now - t.departedAt;
    return ago <= MAP_GONE ? { zone: "out", frac: Math.max(0, ago) / MAP_GONE, k: "k-gone", s } : null;
  }
  if (t.arrivedAt != null) {
    if (s === "Left bay") return { zone: "out", frac: 0, k: "k-left", s };
    const bay = t.atBayId ?? t.bayId;
    const k = { Boarding: "k-board", "At bay": "k-atbay", "Not at bay": "k-missing" }[s] || "k-going";
    if (bay == null) return { zone: "in", frac: 1, k, s };
    return { zone: "bay", bay, k: k + (t.atBayId != null && t.atBayId !== t.bayId ? " k-wrong" : ""), s };
  }
  if (s === "No-show") return null;
  const until = t.slot - now;
  if (until > MAP_AHEAD) return null;
  const k = s === "In staging" || s === "At gate · review" ? "k-gate" : s === "Overdue" ? "k-overdue" : "k-coming";
  return { zone: "in", frac: 1 - Math.max(0, until) / MAP_AHEAD, k: k + (gateReadiness(M, t)[2] ? "" : " k-notready"), s };
}

/**
 * Live terminal map in `root`: a road in (buses by minutes until their bay
 * window), the entry gate, every bay as a tile, the exit barrier and a road
 * out. Bus tokens are kept between updates and slide to their new place.
 * Call update(model) on new data; it also re-runs itself every 5 seconds.
 */
export function terminalMap(root) {
  let M = null;
  let sig = "";
  let first = true;
  const tokens = new Map();
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Bays shown on the map: every bay on the floor plan, plus any other bay that
  // is in service or has a trip that day (old bays until their booked trips run).
  const shownBays = () => M.bays.filter((b) => b.floor || b.active !== false || M.trips.some((t) => t.bayId === b.id));

  function yardHtml() {
    const bays = shownBays();
    const tile = (b) => {
      const num = b.floor && b.pos != null ? String(b.pos) : String(b.name).replace(/^Bay\s*/i, "");
      return `<div class="tmap-bay${b.kind === "arrival" ? " t-arr" : b.kind === "jeepney" ? " t-jeep" : ""}" data-bay="${b.id}" data-route="${escapeHtml(b.route_label ?? "")}">
        <div class="nm"><span>${escapeHtml(num)}</span><i class="tos-sns"></i></div><div class="slot"></div><div class="nx"></div><div class="pg"><i></i></div></div>`;
    };
    // Floors as on the drawings, top floor first; within a floor, gate by gate in drawing order.
    const FLOOR_NAME = { "2F": "2nd floor", GF: "Ground floor" };
    const floors = [...new Set(bays.filter((b) => b.floor).map((b) => b.floor))]
      .sort((a, b) => (a === "GF") - (b === "GF") || b.localeCompare(a, undefined, { numeric: true }));
    const out = floors.map((f) => {
      const list = bays.filter((b) => b.floor === f).sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999) || a.id - b.id);
      const segs = [];
      list.forEach((b) => {
        const g = (b.gate || "").replace(new RegExp(`^${f}\\s+`), "") || "Bays";
        if (!segs.length || segs[segs.length - 1].g !== g) segs.push({ g, list: [] });
        segs[segs.length - 1].list.push(b);
      });
      return `<section class="tmap-floor"><h4>${escapeHtml(FLOOR_NAME[f] ?? f)}<small>${list.length} bays</small></h4>
        <div class="tmap-segs">${segs.map((s) => {
          const kinds = new Set(s.list.map((b) => b.kind));
          const KIND_LABEL = { arrival: "arrivals", jeepney: "jeepneys", boarding: "boarding" };
          const what = [...kinds].map((k) => KIND_LABEL[k] ?? k).join(" & ");
          return `<div class="tmap-area"><p>${escapeHtml(s.g)} <span>· ${what} · ${s.list[0].pos}–${s.list[s.list.length - 1].pos}</span></p><div class="tmap-bays">${s.list.map(tile).join("")}</div></div>`;
        }).join("")}</div></section>`;
    });
    const loose = bays.filter((b) => !b.floor);
    if (loose.length) {
      const old = floors.length > 0;
      out.push(`<section class="tmap-floor${old ? " is-old" : ""}"><h4>${old ? "Old bays" : "Bays"}<small>${old ? "only until the trips already booked on them have run" : `${loose.length} bays`}</small></h4>
        <div class="tmap-segs"><div class="tmap-area"><div class="tmap-bays">${loose.map(tile).join("")}</div></div></div></section>`);
    }
    return out.join("");
  }

  function skeleton() {
    const ticks = (labels) => labels.map(([p, l]) => `<span style="left:${p}%">${l}</span>`).join("");
    const node = (dir, title) => `<div class="tmap-node" data-node="${dir}"><b>${title}</b><div class="tmap-gates"></div></div>`;
    root.innerHTML = `<div class="tmap">
      <div class="tmap-road" data-road="in">
        <div class="tmap-label"><b>Arriving</b><small>next hour</small></div>
        <div class="tmap-track"><div class="tmap-ticks">${ticks([[0, "in 60 min"], [25, "in 45"], [50, "in 30"], [75, "in 15"], [100, "now"]])}</div><p class="tmap-empty">No buses due in the next hour</p></div>
        ${node("entry", "Entrance")}
      </div>
      <div class="tmap-yard">${yardHtml()}</div>
      <div class="tmap-road" data-road="out">
        ${node("exit", "Exit")}
        <div class="tmap-track"><div class="tmap-ticks">${ticks([[0, "now"], [33, "5 min ago"], [66, "10 min ago"], [100, "15 min ago"]])}</div><p class="tmap-empty">No buses left in the last 15 minutes</p></div>
        <div class="tmap-label"><b>Departed</b><small>last 15 min</small></div>
      </div>
      <div class="tmap-layer"></div>
    </div>`;
    tokens.clear();
  }

  function nodes(now) {
    for (const [dir, el] of [["entry", root.querySelector('[data-node="entry"] .tmap-gates')], ["exit", root.querySelector('[data-node="exit"] .tmap-gates')]]) {
      const ids = Object.keys(M.gates).filter((id) => M.gates[id].mode !== "commuter" && (M.gates[id].direction === "exit") === (dir === "exit"));
      el.innerHTML = ids.length
        ? ids.map((id) => {
            const g = M.gates[id];
            const [cls, label] = barrierState(M, id, now);
            const devs = g.devices.map((d) => `<i class="tmap-dev${d.status === "online" ? " is-on" : ""}" title="${escapeHtml(`${d.kind} · ${d.status}`)}"></i>`).join("");
            return `<div class="tmap-gate ${cls}" title="${escapeHtml(g.name)}: barrier ${label.toLowerCase()}"><span class="lt"></span>${escapeHtml(g.name)}<em>${label}</em><span class="dv">${devs}</span></div>`;
          }).join("")
        : '<div class="tmap-gate"><em>No gate set up</em></div>';
    }
  }

  function tiles(now, placed) {
    const alerts = {};
    bayAlerts(M, now).forEach((a) => (alerts[a.bayId] ??= a));
    root.querySelectorAll(".tmap-bay").forEach((el) => {
      const id = Number(el.dataset.bay);
      const here = placed.filter((p) => p.zone === "bay" && p.bay === id);
      const sn = M.sensors[id];
      const dot = el.querySelector(".tos-sns");
      dot.className = `tos-sns${!M.sensorLive(id) ? " is-off" : sn?.real?.occupied ? " is-occ" : ""}`;
      dot.title = !M.sensorLive(id) ? "Bay camera not reporting yet" : sn?.real?.occupied ? `Bay camera: ${sn.real.plate ?? "bus in"}` : "Bay camera: empty";
      const bus = here[0]?.t;
      const next = !bus && M.trips.find((t) => t.bayId === id && t.arrivedAt == null && !t.denied && t.slot - now <= MAP_AHEAD && t.dep >= now - 20);
      const alert = alerts[id];
      let nx = "";
      let pg = 0;
      if (bus) {
        const s = here[0].s;
        const mins = Math.round(bus.dep - now);
        nx = s === "Boarding" ? (mins <= 0 ? "Should have left" : `Boarding · ${mins} min`) : s === "Not at bay" ? "Not seen yet" : s === "At bay" ? `Boards in ${Math.max(0, Math.round(bus.dep - BOARDING - now))} min` : "On the way";
        if (s === "Boarding") pg = Math.min(1, Math.max(0, (now - (bus.dep - BOARDING)) / BOARDING));
      } else if (alert) nx = BAY_ALERT[alert.type]?.[0] ?? "Problem";
      else if (next) nx = `Next bus ${fmt(next.slot)}`;
      else nx = el.dataset.route || "";
      const type = el.classList.contains("t-arr") ? " t-arr" : el.classList.contains("t-jeep") ? " t-jeep" : "";
      el.className = `tmap-bay${type}${bus ? ` is-occ ${here[0].k.split(" ")[0]}` : next ? " is-next" : ""}${alert ? " is-alert" : ""}`;
      el.querySelector(".nx").textContent = nx;
      el.querySelector(".pg i").style.width = `${pg * 100}%`;
      el.title = alert ? alert.reason : next ? `${next.route} · ${next.plate || "no plate"} · arrives from ${fmt(next.slot)}, leaves ${fmt(next.dep)}` : "";
    });
  }

  function update(model) {
    if (model) M = model;
    if (!M || !root.isConnected) return;
    const s = shownBays().map((b) => `${b.id}:${b.name}:${b.gate}:${b.floor}:${b.pos}:${b.kind}:${b.route_label}`).join("|");
    if (s !== sig) {
      sig = s;
      skeleton();
      first = true;
    }
    const now = M.now();
    const placed = M.trips.map((t) => ({ t, ...mapPlace(M, t, now) })).filter((p) => p.zone);
    nodes(now);
    tiles(now, placed);

    // Roads: put tokens in rows so they don't cover each other, then size
    // each road to the rows it needs (one row when quiet).
    const trackEl = { in: root.querySelector('[data-road="in"] .tmap-track'), out: root.querySelector('[data-road="out"] .tmap-track') };
    for (const zone of ["in", "out"]) {
      const w = trackEl[zone].getBoundingClientRect().width;
      const rowLeft = Array(MAP_ROWS).fill(Infinity); // leftmost token x per row, filled from the gate end
      const list = placed.filter((p) => p.zone === zone);
      list
        .map((p) => ((p.rx = p.frac * Math.max(0, w - TOKEN_W)), p))
        .sort((a, b) => b.rx - a.rx)
        .forEach((p) => {
          let row = rowLeft.findIndex((left) => p.rx + TOKEN_W + 4 <= left);
          if (row < 0) row = rowLeft.indexOf(Math.max(...rowLeft)); // all full: overlap the least crowded row
          rowLeft[row] = Math.min(rowLeft[row], p.rx);
          p.row = row;
        });
      const used = rowLeft.filter((l) => l !== Infinity).length;
      trackEl[zone].style.height = `${Math.max(1, used) * ROW_H + 8}px`;
      trackEl[zone].classList.toggle("is-empty", !list.length);
    }

    const map = root.querySelector(".tmap");
    const base = map.getBoundingClientRect();
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    const tracks = { in: rel(trackEl.in), out: rel(trackEl.out) };
    placed.filter((p) => p.zone === "in" || p.zone === "out").forEach((p) => {
      p.x = tracks[p.zone].x + p.rx;
      p.y = tracks[p.zone].y + 4 + p.row * ROW_H;
    });
    const slots = {};
    root.querySelectorAll(".tmap-bay").forEach((el) => (slots[el.dataset.bay] = rel(el.querySelector(".slot"))));
    const perBay = {};
    placed.filter((p) => p.zone === "bay").forEach((p) => {
      const sl = slots[p.bay];
      if (!sl) return (p.zone = null);
      const n = (perBay[p.bay] = (perBay[p.bay] ?? -1) + 1);
      p.x = sl.x + n * 6;
      p.y = sl.y + n * 6;
      p.w = sl.w;
    });

    const layer = root.querySelector(".tmap-layer");
    const seen = new Set();
    placed.filter((p) => p.zone).forEach((p) => {
      const t = p.t;
      seen.add(t.id);
      let el = tokens.get(t.id);
      const fresh = !el;
      if (fresh) {
        el = document.createElement("button");
        el.type = "button";
        el.dataset.act = "trip";
        el.dataset.id = t.id;
        layer.appendChild(el);
        tokens.set(t.id, el);
      }
      const [why, , ready] = gateReadiness(M, t);
      el.className = `tmap-bus ${p.k}`;
      el.title = `${t.trip ?? ""} ${t.route} · ${t.plate || "no plate"} · ${t.bay} · ETD ${fmt(t.dep)} · ${p.s}${!ready && t.arrivedAt == null ? ` · ${why}` : ""}${t.isTest ? " · test" : ""}`;
      const late = Math.round(now - t.slot);
      const sub =
        p.zone === "bay" ? `leaves ${fmt(t.dep)}`
        : p.zone === "out" ? (p.k === "k-left" ? `at exit · ${t.bay}` : t.route)
        : p.k.startsWith("k-gate") ? "held at gate"
        : p.k.startsWith("k-overdue") ? `late ${late} min · ${t.bay}`
        : late >= 0 ? `arriving · ${t.bay}`
        : `in ${-late} min · ${t.bay}`;
      el.innerHTML = `<b>${escapeHtml(t.plate || "No plate")}</b><small>${escapeHtml(sub)}</small>`;
      el.style.width = `${p.w ?? TOKEN_W}px`;
      el.style.opacity = p.k === "k-gone" ? String(1 - 0.65 * p.frac) : "";
      const to = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      if (fresh && !first && motion && p.zone === "in") {
        // A bus joining the road fades in at the far end, then drives up.
        el.style.transition = "none";
        el.style.transform = `translate(${Math.round(tracks.in.x)}px, ${Math.round(p.y)}px)`;
        el.style.opacity = "0";
        requestAnimationFrame(() => requestAnimationFrame(() => {
          el.style.transition = "";
          el.style.opacity = "";
          el.style.transform = to;
        }));
      } else if (fresh || first || !motion) {
        el.style.transition = "none";
        el.style.transform = to;
        requestAnimationFrame(() => (el.style.transition = ""));
      } else el.style.transform = to;
    });
    for (const [id, el] of tokens) {
      if (seen.has(id)) continue;
      tokens.delete(id);
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 900);
    }
    first = false;
  }

  setInterval(() => document.visibilityState === "visible" && update(), 5000);
  new ResizeObserver(() => update()).observe(root);
  return { update };
}

/* ------------------------------------------------------------ live data */

/**
 * Loads the snapshot for `getDate()` now and every 20 seconds while the tab
 * is visible, calling onData(model) / onError(error). Returns { refresh }.
 */
export function startLive({ getDate = () => null, onData, onError, intervalMs = 20000 }) {
  let inflight = null;
  async function refresh() {
    if (inflight) return inflight;
    inflight = (async () => {
      const { data, error } = await supabase.rpc("tos_snapshot", { p_date: getDate() });
      if (error) onError?.(error);
      else onData(buildModel(data), new Date());
    })().finally(() => (inflight = null));
    return inflight;
  }
  setInterval(() => document.visibilityState === "visible" && refresh(), intervalMs);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && refresh());
  refresh();
  return { refresh };
}

/** "Live · updated 18:16:21" next to a page title. */
export function liveText(at, error) {
  const t = at
    ? at.toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    : "";
  if (error) return `<span class="tos-live is-error"><i></i>${at ? `Not updating · last ${t}` : "Could not load"}</span>`;
  return `<span class="tos-live${at ? " is-on" : ""}"><i></i>${at ? `Live · updated ${t}` : "Loading"}</span>`;
}

/** Short-lived message at the bottom of the page. */
export function toast(text) {
  let el = document.getElementById("tos-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "tos-toast";
    el.className = "tos-toast hidden";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add("hidden"), 3200);
}

/** Calls a tos_* function, toasting the outcome. Resolves with data or null. */
export async function act(fn, args, okText) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    toast(error.message || "The change was not saved.");
    return null;
  }
  if (okText) toast(typeof okText === "function" ? okText(data) : okText);
  return data;
}
