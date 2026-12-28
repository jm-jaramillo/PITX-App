"use client";

import { useSyncExternalStore } from "react";
import { withPitxBooths } from "./booths";
import { ASK_FOR_PASSWORDS } from "./sign-in";
import { isOldDemoTicket } from "./demo-sales";
import { todayManila } from "./format";
import { routeGroupOf, type RouteGroup } from "./places";
import { routeName, shiftRemittance } from "./reports";
import { sells, setsUnits } from "./roles";
import { getLayout, parseBlockedSeats } from "./seat-layouts";
import { addDays, OPENING_CHECKS, SAMPLE_DAYS, SAMPLE_RULES, seedDb } from "./seed";
import { FEE_RANGE, GATEWAY_PERCENT_RANGE, TOP_UP_RANGE, VEHICLE_TYPES, feeRules, type VehicleType } from "./terminal-fees";
import { topUpToday, withUserSamples } from "./user-samples";
import type {
  ApprovalRequest,
  AuditEntry,
  Company,
  CounterFare,
  Db,
  FareType,
  PaymentMethod,
  QueueCount,
  Reservation,
  Route,
  SalesClosing,
  SeatMark,
  SeatMarkType,
  Session,
  SystemParams,
  Ticket,
  TicketReprint,
  Trip,
  TripStatus,
  WalletMethod,
  WalletTopUp,
  TellerAccess,
  TellerShift,
  TellerStaff,
  CounterFlag,
  DiscountApplication,
  DiscountType,
} from "./types";
import { WALLET_METHODS } from "./types";

// Prototype data layer: browser localStorage. All reads and writes go through this
// file so it can be swapped for a real backend without touching the screens.
const KEY = "pitx-tms-db-v16"; // v16: 11 Nov a full week of bookable sample trips

let db: Db | null = null;
const listeners = new Set<() => void>();

function load(): Db {
  if (db) return db;
  try {
    const raw = localStorage.getItem(KEY);
    db = withDemoStaff(raw ? withSampleRules(freshSample(withPitxBooths(renamedStatus(JSON.parse(raw) as Db)))) : seedDb());
  } catch {
    db = withDemoStaff(seedDb());
  }
  return db;
}

/** Sample operators saved before a rule was added (e.g. the ticket color, entry 50) get it now. */
function withSampleRules(stored: Db): Db {
  let changed = false;
  const companies = stored.companies.map((c) => {
    const rules = SAMPLE_RULES[c.code];
    if (!rules || Object.keys(rules).every((k) => (c as unknown as Record<string, unknown>)[k] !== undefined)) return c;
    changed = true;
    return { ...rules, ...c, ticketColor: c.ticketColor ?? rules.ticketColor };
  });
  return changed ? { ...stored, companies } : stored;
}

/** Tickets saved before entry 35 say "Reserved", now "Ticketed". */
function renamedStatus(stored: Db): Db {
  const old = (t: Db["tickets"][number]) => (t.status as string) === "Reserved";
  if (!stored.tickets?.some(old)) return stored;
  return { ...stored, tickets: stored.tickets.map((t) => (old(t) ? { ...t, status: "Ticketed" as const } : t)) };
}

/**
 * The sample week is made for the day it's created. On a later day its trips are all in the
 * past, so it's made again for today and the next six days. Kept: who is signed in (with
 * their own samples) and System Parameters. Sales made in the browser on earlier days go.
 * Real PITX data (live.ts) is read again on every page load, so it's left alone.
 */
function freshSample(stored: Db): Db {
  const today = todayManila();
  // Sample tickets from before entry 36 also mean a new sample week, with today's fuller sales.
  const oldSamples = stored.tickets?.some((t) => isOldDemoTicket(t.id));
  // A sample made before entry 43 covers one week, not a month.
  const lastDay = addDays(today, SAMPLE_DAYS - 1);
  const shortSample = !stored.trips?.some((t) => t.date >= lastDay);
  if (stored.source === "pitx" || (stored.seededOn === today && !oldSamples && !shortSample)) return stored;
  const seeded = seedDb();
  const base = { ...seeded, settings: { ...seeded.settings, ...stored.settings } };
  const next = stored.session ? { ...withUserSamples(base, stored.session), session: stored.session } : base;
  saveFailed = !save(next);
  return next;
}

// Entry 60: Chrome keeps about 5 million characters per site, shared with the other PITX
// modules on the same address. The sample month is about 3.5 million. A save over the limit
// used to fail silently: the page kept working from memory and a reload (sign out, sign in)
// lost the newest sales and reservations. Now the save drops audit lines first, and if it
// still can't save, the app shows a warning (storageFull).
let saveFailed = false;

/** Audit lines of the made-up sample sales go first, then all but the newest 500. */
function compacted(next: Db, level: number): Db {
  if (level === 1) return { ...next, audit: next.audit.filter((a) => !a.ticketId?.startsWith("demo-")) };
  return { ...next, audit: next.audit.filter((a) => !a.ticketId?.startsWith("demo-")).slice(-500) };
}

/** Saves to this browser. False when the browser refused even the smaller copy. */
function save(next: Db): boolean {
  for (const level of [0, 1, 2]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(level ? compacted(next, level) : next));
      return true;
    } catch {
      // Storage full (or blocked): try a smaller copy.
    }
  }
  return false;
}

/** True when the last save didn't fit in this browser: new work lasts until the page reloads. */
export function storageFull(): boolean {
  return saveFailed;
}

function commit(next: Db) {
  db = next;
  saveFailed = !save(next);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // A sale in another tab must show here, or this tab could resell the same seat.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    db = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDb(): Db {
  return useSyncExternalStore(subscribe, load, load);
}

const noopSubscribe = () => () => {};

/** False during server render, true once running in the browser. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

export function resetDemoData() {
  commit(withDemoStaff({ ...seedDb(), session: load().session }));
}

/** The current data, outside React (for live.ts). */
export function getDb(): Db {
  return load();
}

// Operator logos from Trip Scheduling's dashboard, by operator or trade name in upper case
// (entry 50). Read once per page load on the site and put on every matching company, the
// sample ones too, so the booking, board and tickets show the real logos.
let operatorLogoMap = new Map<string, string>();

function withLogos(data: Db): Db {
  if (operatorLogoMap.size === 0) return data;
  let changed = false;
  const companies = data.companies.map((c) => {
    const url = operatorLogoMap.get(c.name.trim().toUpperCase()) ?? (c.description ? operatorLogoMap.get(c.description.trim().toUpperCase()) : undefined);
    if (!url || url === c.logo) return c;
    changed = true;
    return { ...c, logo: url };
  });
  return changed ? { ...data, companies } : data;
}

/** Puts the Trip Scheduling logos on the companies (see loadOperatorLogos in live.ts). */
export function applyCompanyLogos(byName: Map<string, string>) {
  operatorLogoMap = byName;
  const current = load();
  const next = withLogos(current);
  if (next !== current) commit(next);
}

/** Swaps in data read from PITX (live.ts), keeping whoever is signed in. */
export function replaceData(next: Db) {
  commit(withLogos({ ...next, session: load().session }));
}

/** Back to the sample week, with the signed-in user's own samples (e.g. a passenger's trips). */
export function restoreSampleData() {
  const session = load().session;
  const base = seedDb();
  commit(withLogos(withDemoStaff({ ...(session ? withUserSamples(base, session) : base), session })));
}

function entry(data: Db, action: string, detail: string, ids: { ticketId?: string; tripId?: string } = {}): AuditEntry {
  const shift = data.session?.role === "Teller" ? openShift(data) : undefined;
  const by = data.session
    ? `${data.session.name}${shift ? ` · ${shift.staffName} (${shift.idNo})` : ""} (${data.session.role})`
    : "System";
  return { id: crypto.randomUUID(), at: new Date().toISOString(), by, action, detail, ...ids };
}

export function signIn(session: Session) {
  const current = withUserSamples(load(), session);
  const next = { ...current, session };
  commit({ ...next, audit: [...current.audit, entry(next, "Sign in", session.role)] });
}

/** On each page load: the signed-in company gets later trips today if all of today's have left (entry 78). Sample data only. */
export function topUpSessionCompany() {
  const current = load();
  const companyId = current.session?.companyId;
  if (!companyId || current.source === "pitx") return;
  const next = topUpToday(current, companyId);
  if (next !== current) commit(next);
}

export function signOut() {
  const current = load();
  commit({ ...current, session: null, audit: [...current.audit, entry(current, "Sign out", "")] });
}

type Collection = "provinces" | "towns" | "companies" | "counters" | "busTypes" | "buses" | "routes";

export function saveRecord(collection: Collection, record: { id?: string } & Record<string, unknown>) {
  const current = load();
  const rows = current[collection] as unknown as { id: string }[];
  const id = record.id || crypto.randomUUID();
  const saved = { ...record, id };
  const next = rows.some((r) => r.id === id)
    ? rows.map((r) => (r.id === id ? saved : r))
    : [...rows, saved];
  commit({ ...current, [collection]: next });
}

export function tripCompanyId(data: Db, trip: Trip): string | undefined {
  return data.routes.find((r) => r.id === trip.routeId)?.companyId;
}

/** Operator staff only reach their own company's trips. PITX staff reach all of them. */
export function canReachTrip(data: Db, trip: Trip | undefined): boolean {
  if (!trip) return false;
  const company = data.session?.companyId;
  return !company || tripCompanyId(data, trip) === company;
}

export function scopedTrips(data: Db): Trip[] {
  return data.trips.filter((t) => canReachTrip(data, t));
}

export function scopedTickets(data: Db): Ticket[] {
  // A passenger only ever sees the tickets they booked.
  if (data.session?.role === "Passenger") return data.tickets.filter((t) => t.bookedBy === data.session?.name);
  const ids = new Set(scopedTrips(data).map((t) => t.id));
  return data.tickets.filter((t) => ids.has(t.tripId));
}

/** Trip dates and times are Philippine time. */
export function departurePassed(trip: Trip): boolean {
  return Date.parse(`${trip.date}T${trip.time}:00+08:00`) <= Date.now();
}

export const AVAILABILITY_STATUSES = ["Available", "Last Few Seats", "Sold Out", "On-Hold"] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

// Assumed cutoff: Last Few Seats once 20% or fewer of the seats are left.
const LAST_FEW_SHARE = 0.2;

/** Ticket availability as named in the OBTS and PIDS specs. */
export function ticketAvailability(data: Db, trip: Trip): { status: AvailabilityStatus; left: number } {
  const capacity = seatCapacity(data, trip);
  // Seats under an unpaid cash reservation (entry 45) aren't open either.
  const reserved = activeHolds(trip).filter((h) => h.holder.startsWith("reservation|")).length;
  const left = Math.max(0, capacity - takenSeats(data, trip.id).size - reserved);
  // No seat selection (entry 115): a trip is on sale as soon as it is confirmed, at the
  // smallest bus size until the plate is set.
  if (trip.stopSelling) return { status: "On-Hold", left };
  if (left === 0) return { status: "Sold Out", left };
  return { status: left <= capacity * LAST_FEW_SHARE ? "Last Few Seats" : "Available", left };
}

// One group per trip, no overlaps (9 Nov review): selling, almost full, full, not
// selling (no unit yet, stopped, or past its time but not yet departed in TOS), gone.
export const TRIP_GROUPS = ["Selling", "Last Few Seats", "Sold Out", "Not Selling", "Departed", "Cancelled"] as const;
export type TripGroup = (typeof TRIP_GROUPS)[number];

export function tripGroup(data: Db, trip: Trip): TripGroup {
  if (trip.status === "Departed") return "Departed";
  if (trip.status === "Cancelled") return "Cancelled";
  if (departurePassed(trip)) return "Not Selling";
  const status = ticketAvailability(data, trip).status;
  return status === "Available" ? "Selling" : status === "On-Hold" ? "Not Selling" : status;
}

/** The Operator Admin sets the vehicle for a trip, which decides its seat map. */
export function assignUnit(tripId: string, busId: string): string | null {
  const current = load();
  if (!setsUnits(current.session?.role)) return "Only the Operator Admin can set the unit.";
  const trip = current.trips.find((t) => t.id === tripId);
  if (!trip || !canReachTrip(current, trip)) return "This trip belongs to another company.";
  if (trip.status === "Departed" || trip.status === "Cancelled") return `This trip is ${trip.status.toLowerCase()}.`;
  const bus = current.buses.find((b) => b.id === busId);
  if (busId && (!bus || bus.companyId !== tripCompanyId(current, trip))) return "That unit belongs to another company.";
  if (bus && bus.status !== "Active") return `${bus.plateNo} is inactive.`;
  const clash = current.trips.find(
    (t) => t.id !== tripId && busId && t.busId === busId && t.date === trip.date && t.time === trip.time && t.status !== "Cancelled",
  );
  if (clash) return `${bus?.plateNo} already runs ${clash.tripNo} at ${trip.time}.`;
  // A bigger bus opens more seats; a smaller one must still fit everyone sold (entry 115).
  const next = { ...trip, busId };
  const sold = current.tickets.filter((t) => t.tripId === tripId && t.status !== "Voided");
  const seats = seatCapacity(current, next);
  if (sold.length > seats) {
    return `${bus?.plateNo ?? "No bus"} has ${seats} seats, but ${sold.length} are already sold. Move ${sold.length - seats} passenger(s) first.`;
  }
  const numbers = renumberToFit(current, next, sold);
  const before = current.buses.find((b) => b.id === trip.busId)?.plateNo ?? "none";
  commit({
    ...current,
    trips: current.trips.map((t) => (t.id === tripId ? { ...t, busId } : t)),
    tickets: current.tickets.map((t) => (numbers.has(t.id) ? { ...t, seatNo: numbers.get(t.id)! } : t)),
    audit: [
      ...current.audit,
      entry(current, "Unit assigned", `${trip.tripNo}: ${before} to ${bus?.plateNo ?? "none"}`, { tripId }),
    ],
  });
  return null;
}

export function tripSeating(data: Db, trip: Trip) {
  const bus = data.buses.find((b) => b.id === trip.busId);
  const busType = data.busTypes.find((t) => t.id === bus?.busTypeId);
  const layout = getLayout(busType?.layoutId);
  const blocked = parseBlockedSeats(busType?.blockedSeats, layout);
  const now = Date.now();
  for (const mark of trip.seatMarks ?? []) {
    const active = !mark.until || Date.parse(mark.until) > now;
    if (!active || !layout || mark.seatNo > layout.seats) continue;
    if (mark.type === "Temporary Release") blocked.delete(mark.seatNo);
    else blocked.add(mark.seatNo);
  }
  return { layout, blocked };
}

export function addSeatMark(tripId: string, seatNos: number[], type: SeatMarkType, minutes: number): string | null {
  const current = load();
  const trip = current.trips.find((t) => t.id === tripId);
  if (!trip) return "Trip not found.";
  const { layout } = tripSeating(current, trip);
  if (!layout) return "Set the unit first.";
  if (seatNos.length === 0 || seatNos.some((n) => !Number.isInteger(n) || n < 1 || n > layout.seats)) {
    return `Enter seat numbers from 1 to ${layout.seats}.`;
  }
  const taken = takenSeats(current, tripId);
  const sold = seatNos.filter((n) => taken.has(n));
  if (type !== "Temporary Release" && sold.length) return `Seat ${sold.join(", ")} is already sold.`;
  if (type !== "Permanent Block" && !(minutes > 0)) return "Enter how many minutes the mark lasts.";
  const until = type === "Permanent Block" ? undefined : new Date(Date.now() + minutes * 60_000).toISOString();
  const marks: SeatMark[] = seatNos.map((seatNo) => ({ id: crypto.randomUUID(), seatNo, type, until }));
  commit({
    ...current,
    trips: current.trips.map((t) => (t.id === tripId ? { ...t, seatMarks: [...(t.seatMarks ?? []), ...marks] } : t)),
    audit: [
      ...current.audit,
      entry(current, "Seat mark added", `${trip.tripNo}: ${type}, seat ${seatNos.join(", ")}`, { tripId }),
    ],
  });
  return null;
}

export function removeSeatMark(tripId: string, markId: string) {
  const current = load();
  const trip = current.trips.find((t) => t.id === tripId);
  const mark = trip?.seatMarks?.find((m) => m.id === markId);
  if (!trip || !mark) return;
  commit({
    ...current,
    trips: current.trips.map((t) =>
      t.id === tripId ? { ...t, seatMarks: t.seatMarks?.filter((m) => m.id !== markId) } : t,
    ),
    audit: [...current.audit, entry(current, "Seat mark removed", `${trip.tripNo}: ${mark.type}, seat ${mark.seatNo}`, { tripId })],
  });
}

/** What a unit change does to sold tickets: all carry over if they fit, the rest staff move. */
export function unitChangeImpact(data: Db, trip: Trip, busId: string): { kept: number; manual: number } {
  const sold = data.tickets.filter((t) => t.tripId === trip.id && t.status === "Ticketed");
  const manual = Math.max(0, sold.length - seatCapacity(data, { ...trip, busId }));
  return { kept: sold.length - manual, manual };
}

/**
 * Until the plate is set a trip sells as the smallest provincial bus (entry 115); a bigger bus
 * opens the extra seats once its plate is set. The counter sells by count; online passengers
 * pick a seat on this 36-seat plan until the bus is set (entry 120).
 */
export const BASE_SEATS = 36;

/** Passenger numbers a trip can use (1 to the bus size), and the ones blocked such as CR seats. */
function seatNumbers(data: Db, trip: Trip): { max: number; blocked: Set<number> } {
  const { layout, blocked } = tripSeating(data, trip);
  return { max: layout?.seats ?? BASE_SEATS, blocked: layout ? blocked : new Set<number>() };
}

/** Sellable seats: the bus's seats minus blocked ones, or 36 while the bus is not set. */
export function seatCapacity(data: Db, trip: Trip): number {
  const { max, blocked } = seatNumbers(data, trip);
  return max - blocked.size;
}

/** The lowest open passenger numbers on a trip, skipping sold, blocked and held ones. */
function freeSeatNos(data: Db, trip: Trip, count: number, skip: Set<number> = new Set()): number[] {
  const { max, blocked } = seatNumbers(data, trip);
  const taken = takenSeats(data, trip.id);
  const held = new Set(activeHolds(trip).map((h) => h.seatNo));
  const out: number[] = [];
  for (let n = 1; n <= max && out.length < count; n++) {
    if (!taken.has(n) && !blocked.has(n) && !held.has(n) && !skip.has(n)) out.push(n);
  }
  return out;
}

/** New passenger numbers for sold tickets that fall outside a smaller bus or on a blocked seat. */
function renumberToFit(data: Db, trip: Trip, sold: Ticket[]): Map<string, number> {
  const { max, blocked } = seatNumbers(data, trip);
  const fits = (n: number) => n <= max && !blocked.has(n);
  const used = new Set(sold.filter((t) => fits(t.seatNo)).map((t) => t.seatNo));
  const out = new Map<string, number>();
  let n = 1;
  for (const t of sold) {
    if (fits(t.seatNo)) continue;
    while (used.has(n) || !fits(n)) n++;
    out.set(t.id, n);
    used.add(n);
  }
  return out;
}

export interface RouteDemand {
  routeId: string;
  route: string; // Destination, without "PITX to"
  group: RouteGroup | null; // Board group (places.ts); null for routes not provincial ticketed
  company: string;
  trips: number;
  seats: number; // Seats available: seats on buses assigned so far
  ticketed: number; // Tickets sold, not voided
  boarded: number;
  vacant: number; // Seats available less tickets sold
}

/**
 * Passenger Demand Report (process map: passenger demand data gathering): passengers
 * served per route against the seats available, for a trip date range. Load factor is
 * boarded over seats available. Optionally only the trips that pass `keep`.
 */
export function routeDemand(data: Db, from: string, to = from, keep: (trip: Trip) => boolean = () => true): RouteDemand[] {
  const rows = new Map<string, RouteDemand>();
  for (const trip of scopedTrips(data).filter((t) => t.date >= from && t.date <= to && t.status !== "Cancelled" && keep(t))) {
    const route = data.routes.find((r) => r.id === trip.routeId);
    const name = routeName(route?.description ?? "-");
    const row = rows.get(trip.routeId) ?? {
      routeId: trip.routeId,
      route: name,
      group: routeGroupOf(name),
      company: data.companies.find((c) => c.id === route?.companyId)?.code ?? "-",
      trips: 0,
      seats: 0,
      ticketed: 0,
      boarded: 0,
      vacant: 0,
    };
    const tickets = data.tickets.filter((t) => t.tripId === trip.id && t.status !== "Voided");
    const seats = seatCapacity(data, trip);
    row.trips++;
    row.seats += seats;
    row.ticketed += tickets.length;
    row.boarded += tickets.filter((t) => t.status === "Boarded").length;
    row.vacant += Math.max(0, seats - tickets.length);
    rows.set(trip.routeId, row);
  }
  return [...rows.values()].sort((a, b) => b.ticketed - a.ticketed);
}

export function takenSeats(data: Db, tripId: string): Set<number> {
  return new Set(
    data.tickets.filter((t) => t.tripId === tripId && t.status !== "Voided").map((t) => t.seatNo),
  );
}

/** Who holds a seat: one key per person and role, so a teller and a passenger never share holds. */
export function holderKey(session: Session | null | undefined): string {
  return session ? `${session.role}|${session.name}|${session.counterId ?? ""}` : "";
}

function activeHolds(trip: Trip, now = Date.now()) {
  return (trip.holds ?? []).filter((h) => Date.parse(h.until) > now);
}

/** Seats someone else picked and hasn't paid for yet. They can't be picked here. */
export function heldByOthers(data: Db, trip: Trip): Set<number> {
  const me = holderKey(data.session);
  return new Set(activeHolds(trip).filter((h) => h.holder !== me).map((h) => h.seatNo));
}

/** My held seats on a trip, with when the hold runs out. */
export function myHolds(data: Db, trip: Trip) {
  const me = holderKey(data.session);
  return activeHolds(trip).filter((h) => h.holder === me);
}

/**
 * Picking a seat holds it (booked without pay) so no other teller, counter or online buyer
 * can pick it, until it is paid (Ticketed) or the hold runs out.
 */
export function holdSeat(tripId: string, seatNo: number): string | null {
  const current = load();
  const trip = current.trips.find((t) => t.id === tripId);
  if (!trip || !current.session) return "Trip not found.";
  const { max, blocked } = seatNumbers(current, trip);
  if (seatNo < 1 || seatNo > max || blocked.has(seatNo)) return `Seat ${seatNo} can't be picked.`;
  if (takenSeats(current, tripId).has(seatNo)) return `Seat ${seatNo} was just sold. Pick another seat.`;
  const me = holderKey(current.session);
  const other = activeHolds(trip).find((h) => h.seatNo === seatNo && h.holder !== me);
  if (other) return `Seat ${seatNo} is being held by ${other.holderName}. Pick another seat.`;
  const until = new Date(Date.now() + current.settings.seatHoldMinutes * 60_000).toISOString();
  // Picking another seat restarts the clock on all of mine for this trip.
  const mine = [
    ...activeHolds(trip).filter((h) => h.holder === me && h.seatNo !== seatNo).map((h) => ({ ...h, until })),
    { seatNo, holder: me, holderName: current.session.name, until },
  ];
  const others = activeHolds(trip).filter((h) => h.holder !== me);
  commit({ ...current, trips: current.trips.map((t) => (t.id === tripId ? { ...t, holds: [...others, ...mine] } : t)) });
  return null;
}

/** Lets go of my held seats on a trip (all of them, or the ones given). */
export function releaseSeats(tripId: string, seatNos?: number[]) {
  const current = load();
  const trip = current.trips.find((t) => t.id === tripId);
  if (!trip?.holds?.length) return;
  const me = holderKey(current.session);
  const holds = activeHolds(trip).filter((h) => h.holder !== me || (seatNos !== undefined && !seatNos.includes(h.seatNo)));
  commit({ ...current, trips: current.trips.map((t) => (t.id === tripId ? { ...t, holds } : t)) });
}

/**
 * Holds exactly `count` seats for me on a trip (entry 115: no seat picking). Keeps the ones I
 * already hold, adds the lowest open numbers, and lets go of extras. Returns the held numbers.
 */
export function holdSeats(tripId: string, count: number): { seatNos?: number[]; error?: string } {
  const current = load();
  const trip = current.trips.find((t) => t.id === tripId);
  if (!trip || !current.session) return { error: "Trip not found." };
  const me = holderKey(current.session);
  const mine = activeHolds(trip).filter((h) => h.holder === me).map((h) => h.seatNo).sort((a, b) => a - b);
  const keep = mine.slice(0, Math.max(0, count));
  const more = freeSeatNos(current, trip, count - keep.length, new Set(mine));
  if (keep.length + more.length < count) {
    const open = mine.length + freeSeatNos(current, trip, 999, new Set(mine)).length;
    return { error: open ? `Only ${open} seat(s) left on this trip.` : "This trip is sold out." };
  }
  const until = new Date(Date.now() + current.settings.seatHoldMinutes * 60_000).toISOString();
  const seatNos = [...keep, ...more].sort((a, b) => a - b);
  const name = current.session.name;
  const others = activeHolds(trip).filter((h) => h.holder !== me);
  const holds = [...others, ...seatNos.map((seatNo) => ({ seatNo, holder: me, holderName: name, until }))];
  commit({ ...current, trips: current.trips.map((t) => (t.id === tripId ? { ...t, holds } : t)) });
  return { seatNos };
}

/** A sale only goes through for seats the seller still holds. */
function holdProblem(data: Db, trip: Trip, seatNos: number[], reservationId?: string): string | null {
  // Seats of the cash reservation being paid count as the teller's own (entry 45).
  const resKey = reservationId ? reservationHolder(reservationId) : "";
  const reserved = new Set(activeHolds(trip).filter((h) => resKey && h.holder === resKey).map((h) => h.seatNo));
  const others = heldByOthers(data, trip);
  const lost = seatNos.filter((n) => others.has(n) && !reserved.has(n));
  if (lost.length) return "Someone else took a seat you had. Set the passenger count again.";
  const mine = new Set([...myHolds(data, trip).map((h) => h.seatNo), ...reserved]);
  const expired = seatNos.filter((n) => !mine.has(n));
  if (expired.length) return "Your seat hold ran out. Set the passenger count again.";
  return null;
}

function withoutMyHolds(data: Db, tripId: string, alsoHolder = ""): Trip[] {
  const me = holderKey(data.session);
  return data.trips.map((t) =>
    t.id === tripId ? { ...t, holds: activeHolds(t).filter((h) => h.holder !== me && h.holder !== alsoHolder) } : t,
  );
}

/** Hold key of a cash reservation's seats. */
function reservationHolder(id: string): string {
  return `reservation|${id}`;
}

export function updateTrip(id: string, changes: { status?: TripStatus; stopSelling?: boolean; remark?: string }) {
  const current = load();
  const trip = current.trips.find((t) => t.id === id);
  if (!trip) return;
  const detail =
    changes.status !== undefined
      ? `${trip.tripNo}: status ${trip.status} to ${changes.status}`
      : changes.remark !== undefined
        ? `${trip.tripNo}: remark set to "${changes.remark}"`
        : `${trip.tripNo}: selling ${changes.stopSelling ? "stopped" : "resumed"}`;
  commit({
    ...current,
    trips: current.trips.map((t) => (t.id === id ? { ...t, ...changes } : t)),
    audit: [...current.audit, entry(current, "Trip updated", detail, { tripId: id })],
  });
}

function isSet(value: number | undefined | null): value is number {
  return value !== undefined && value !== null && String(value) !== "";
}

/** The counter's fare if it has one, then the route's, then 20% off the Adult fare. */
export function computeFare(route: Route, fareType: FareType, counterId?: string): number {
  const own = route.counterFares?.find((f) => f.counterId === counterId);
  const adult = isSet(own?.adult) ? Number(own.adult) : route.price;
  if (fareType === "Adult") return adult;
  const forCounter = { Student: own?.student, Senior: own?.senior, PWD: own?.pwd }[fareType];
  if (isSet(forCounter)) return Number(forCounter);
  const forRoute = { Student: route.studentFare, Senior: route.seniorFare, PWD: route.pwdFare }[fareType];
  if (isSet(forRoute)) return Number(forRoute);
  // No category fare set: 20% off. Confirm against the fare matrix.
  return Math.round(adult * 80) / 100;
}

export function saveCounterFare(routeId: string, fare: CounterFare) {
  const current = load();
  const route = current.routes.find((r) => r.id === routeId);
  if (!route) return;
  const counterCode = current.counters.find((c) => c.id === fare.counterId)?.code;
  const others = (route.counterFares ?? []).filter((f) => f.counterId !== fare.counterId);
  commit({
    ...current,
    routes: current.routes.map((r) => (r.id === routeId ? { ...r, counterFares: [...others, fare] } : r)),
    audit: [
      ...current.audit,
      entry(current, "Counter fares saved", `${route.code} at ${counterCode}: ${fare.selling ? "selling" : "not selling"}`),
    ],
  });
}

function departureTime(trip: Trip): number {
  return Date.parse(`${trip.date}T${trip.time}:00+08:00`);
}

function cutoffMinutes(data: Db): number {
  const kiosk = data.counters.find((c) => c.id === data.session?.counterId)?.kiosk;
  return kiosk ? data.settings.kioskCutoffMinutes : data.settings.counterCutoffMinutes;
}

/** True once a trip is inside the counter or kiosk display cutoff, or has left. */
export function sellingClosed(data: Db, trip: Trip): boolean {
  return departureTime(trip) - cutoffMinutes(data) * 60_000 <= Date.now();
}

/** Booth activation: has this Teller run the opening checks at this counter today? */
export function counterOpenedToday(data: Db, today: string): boolean {
  const session = data.session;
  return data.openings.some((o) => o.date === today && o.teller === session?.name && o.counterId === session?.counterId);
}

/** Records the opening checks. Every check in System Parameters must be ticked. */
export function openCounter(checks: string[], today: string): string | null {
  const current = load();
  const session = current.session;
  if (!sells(session?.role) || !session?.counterId) return "Sign in as a Teller with a counter.";
  const missing = OPENING_CHECKS.filter((c) => !checks.includes(c));
  if (missing.length) return `Not done yet: ${missing.join(", ")}.`;
  if (counterOpenedToday(current, today)) return null;
  const counter = current.counters.find((c) => c.id === session.counterId);
  commit({
    ...current,
    openings: [
      ...current.openings,
      { id: crypto.randomUUID(), date: today, teller: session.name, counterId: session.counterId, openedAt: new Date().toISOString(), checks },
    ],
    audit: [...current.audit, entry(current, "Counter opened", `${counter?.code ?? ""}: ${checks.length} checks done`)],
  });
  return null;
}

/** Sets which bus companies sell at a counter. An empty list means any company. */
export function assignCounter(counterId: string, companyIds: string[]) {
  const current = load();
  const counter = current.counters.find((c) => c.id === counterId);
  if (!counter) return;
  const names = companyIds.map((id) => current.companies.find((c) => c.id === id)?.code ?? id);
  commit({
    ...current,
    counters: current.counters.map((c) => (c.id === counterId ? { ...c, companyIds } : c)),
    audit: [...current.audit, entry(current, "Counter assigned", `${counter.code}: ${names.length ? names.join(", ") : "any company"}`)],
  });
}

/** Passengers counted waiting at a booth or gate (Passenger Demand Report). */
export function recordQueueCount(place: QueueCount["place"], spot: string, count: number): string | null {
  const current = load();
  if (!spot.trim()) return "Enter the counter or gate.";
  if (!Number.isInteger(count) || count < 0) return "Enter the number of people in line.";
  commit({
    ...current,
    queueCounts: [
      ...current.queueCounts,
      { id: crypto.randomUUID(), at: new Date().toISOString(), by: current.session?.name ?? "", place, spot: spot.trim(), count },
    ],
  });
  return null;
}

export function salesClosedToday(data: Db, today: string): boolean {
  const session = data.session;
  return data.closings.some(
    (c) => c.date === today && c.teller === session?.name && c.counterId === session.counterId,
  );
}

/** The access a teller has, from their Operator Admin (entry 70). Undefined = all allowed. */
export function tellerAccessOf(data: Db, companyId?: string, name?: string): TellerAccess | undefined {
  return data.tellerAccess?.find((a) => a.companyId === companyId && a.name === name);
}

/** Why the signed-in teller may not do this, or null. */
export function tellerBlock(data: Db, what: "sell" | "refund" | "reprint" | "move"): string | null {
  const session = data.session;
  if (session?.role !== "Teller") return null;
  if (tellerAccessOf(data, session.companyId, session.name)?.closed) return "PITX has closed this teller profile.";
  // Every sale, refund and reprint is by a person on shift (entry 99).
  if (!openShift(data)) return ASK_FOR_PASSWORDS ? "Start your shift first: enter your ID no. and PIN." : "Start your shift first: pick your name.";
  const access = tellerAccessOf(data, session.companyId, session.name);
  if (!access) {
    // Once the operator keeps a list, a name not on it can't work the counter (entry 71).
    const managed = data.tellerAccess?.some((a) => a.companyId === session.companyId);
    const known = companyTellers(data, session.companyId ?? "").some((t) => t.name === session.name);
    return managed && !known ? "You're not on your Operator Admin's teller list." : null;
  }
  if (access.closed) return "PITX has closed this teller profile.";
  if (!access.active) return "Your Operator Admin has turned off your access.";
  if (access.counterId && access.counterId !== session.counterId) {
    const code = data.counters.find((c) => c.id === access.counterId)?.code ?? "another counter";
    return `Your Operator Admin assigned you to ${code}.`;
  }
  // Refunds and voids come with every working teller profile (entry 106): no separate switch.
  if (what !== "refund" && (what === "move" ? access.move === false : !access[what])) {
    const label =
      what === "sell" ? "sell tickets" : what === "move" ? "move passengers" : "request reprints";
    return `Your Operator Admin hasn't allowed you to ${label}.`;
  }
  return null;
}

/** Tellers of a company: the ones the Operator Admin set up plus anyone who sold for it. */
// Entry 110: teller lists are worked out once per data change, not on every call. Before,
// each "Counter 3" label scanned every ticket for every company (about 350 ms a label).
const salesCache = new WeakMap<Db, Map<string, Map<string, Map<string, number>>>>();
const tellerListCache = new WeakMap<Db, Map<string, TellerAccess[]>>();

/** Counter sales per company, per teller profile, per booth: one pass over the tickets. */
function counterSales(data: Db): Map<string, Map<string, Map<string, number>>> {
  const hit = salesCache.get(data);
  if (hit) return hit;
  const routeCo = new Map(data.routes.map((r) => [r.id, r.companyId]));
  const tripCo = new Map(data.trips.map((t) => [t.id, routeCo.get(t.routeId)]));
  const out = new Map<string, Map<string, Map<string, number>>>();
  for (const t of data.tickets) {
    if (t.source !== "Counter" || !t.soldBy) continue;
    const co = tripCo.get(t.tripId);
    if (!co) continue;
    const byName = out.get(co) ?? new Map<string, Map<string, number>>();
    const at = byName.get(t.soldBy) ?? new Map<string, number>();
    if (t.counterId) at.set(t.counterId, (at.get(t.counterId) ?? 0) + 1);
    byName.set(t.soldBy, at);
    out.set(co, byName);
  }
  salesCache.set(data, out);
  return out;
}

export function companyTellers(data: Db, companyId: string): TellerAccess[] {
  let cache = tellerListCache.get(data);
  if (!cache) {
    cache = new Map();
    tellerListCache.set(data, cache);
  }
  const hit = cache.get(companyId);
  if (hit) return hit;
  const set = (data.tellerAccess ?? []).filter((a) => a.companyId === companyId);
  const names = new Set(set.map((a) => a.name));
  // Profiles seen only in sales take the booth they sold at most, for grouping (entry 101).
  const sold = [...(counterSales(data).get(companyId) ?? new Map<string, Map<string, number>>())].filter(([name]) => !names.has(name));
  const open = sold.map(([name, at]) => ({
    companyId,
    name,
    counterId: [...at].sort((x, y) => y[1] - x[1])[0]?.[0],
    sell: true,
    refund: true,
    reprint: true,
    active: true,
  }));
  const list = [...set, ...open].sort((a, b) => a.name.localeCompare(b.name));
  cache.set(companyId, list);
  return list;
}

/** The Operator Admin sets one teller's access. */
export function saveTellerAccess(access: TellerAccess): string | null {
  const current = load();
  const session = current.session;
  if (session?.role !== "Operator Admin" || session.companyId !== access.companyId) {
    return "Only this company's Operator Admin can set its tellers' access.";
  }
  const name = access.name.trim();
  if (!name) return "Enter the teller's name.";
  const record: TellerAccess = { ...access, name, updatedBy: session.name, updatedAt: new Date().toISOString() };
  const rest = (current.tellerAccess ?? []).filter((a) => !(a.companyId === access.companyId && a.name === name));
  commit({
    ...current,
    tellerAccess: [...rest, record],
    audit: [...current.audit, entry(current, "Teller access set", `${name}: ${["sell", "refund", "reprint"].filter((k) => record[k as "sell"]).join(", ") || "nothing"}${record.active ? "" : " (off)"}`)],
  });
  return null;
}

/** The company a closing belongs to (older closings: from the teller's company code). */
export function closingCompanyId(data: Db, closing: SalesClosing): string | undefined {
  return closing.companyId ?? data.companies.find((c) => closing.teller.startsWith(`${c.code} `))?.id;
}

/** Why a trip can't be sold right now, or null when it can. */
export function sellingBlock(data: Db, trip: Trip, today: string): string | null {
  if (trip.status === "Departed" || trip.status === "Cancelled") return `This trip is ${trip.status.toLowerCase()}.`;
  if (!canReachTrip(data, trip)) return "This trip belongs to another company.";
  if (trip.stopSelling) return "Selling is stopped for this trip.";
  if (departurePassed(trip)) return "This trip's departure time has passed.";
  if (salesClosedToday(data, today)) return "Your sales for today are closed at this counter.";
  const noSell = tellerBlock(data, "sell");
  if (noSell) return noSell;
  if (sells(data.session?.role) && !counterOpenedToday(data, today)) {
    return "Open your counter first: run the opening checks in Onsite Ticketing.";
  }
  const counter = data.counters.find((c) => c.id === data.session?.counterId);
  const tripCompany = tripCompanyId(data, trip);
  if (counter?.companyIds?.length && tripCompany && !counter.companyIds.includes(tripCompany)) {
    return `${counter.code} isn't assigned to this bus company.`;
  }
  if (sellingClosed(data, trip)) {
    return `Selling closed ${cutoffMinutes(data)} minutes before departure.`;
  }
  const route = data.routes.find((r) => r.id === trip.routeId);
  const counterId = data.session?.counterId;
  if (route?.counterFares?.find((f) => f.counterId === counterId)?.selling === false) {
    return "Your counter doesn't sell this route.";
  }
  const company = data.companies.find((c) => c.id === route?.companyId);
  const days = Math.round((Date.parse(trip.date) - Date.parse(today)) / 86_400_000);
  // No fixed limit: selling as far ahead as the trip is approved, unless the operator sets one.
  if (company?.advanceDays !== undefined && days > company.advanceDays) {
    return `${company.code} only allows selling ${company.advanceDays} days in advance.`;
  }
  return null;
}

export interface PassengerInput {
  seatNo: number;
  passengerName: string;
  contactNo: string;
  email: string;
  fareType: FareType;
  idNo: string;
  /** Optional home address of the booker (entry 54). */
  address?: string;
}

export interface IssueInput {
  tripId: string;
  passengers: PassengerInput[];
  paymentMethod: PaymentMethod;
  tendered: number;
  paymentRef: string;
  startedAt?: string; // When the Teller picked the first seat, for KPI 11
  reservationId?: string; // Paying a cash reservation made online (entry 45)
}

/** Sells every seat in one payment, or none of them if anything is wrong. */
export function issueTickets(input: IssueInput, today: string): { tickets?: Ticket[]; error?: string } {
  const current = load();
  const trip = current.trips.find((t) => t.id === input.tripId);
  if (!trip) return { error: "Trip not found." };
  const blockedReason = sellingBlock(current, trip, today);
  if (blockedReason) return { error: blockedReason };
  if (input.passengers.length === 0) return { error: "Add at least one passenger." };
  const { max, blocked } = seatNumbers(current, trip);
  const taken = takenSeats(current, trip.id);
  const route = current.routes.find((r) => r.id === trip.routeId);
  const company = current.companies.find((c) => c.id === route?.companyId);
  const counter = current.counters.find((c) => c.id === current.session?.counterId);
  if (!route || !company) return { error: "This trip's route is missing from Trip Scheduling." };
  if (!counter) return { error: "Sign in with a counter to sell tickets." };
  const reservation = input.reservationId ? current.reservations?.find((r) => r.id === input.reservationId) : undefined;
  if (input.reservationId) {
    if (!reservation || reservation.tripId !== trip.id) return { error: "Reservation not found for this trip." };
    const state = reservationState(reservation);
    if (state !== "Open") return { error: `Reservation ${reservation.ref} is ${state.toLowerCase()}.` };
  }

  let total = 0;
  for (const p of input.passengers) {
    if (!p.passengerName.trim()) return { error: `Enter every passenger's name.` };
    if (p.seatNo < 1 || p.seatNo > max || blocked.has(p.seatNo)) return { error: `Seat ${p.seatNo} isn't open on this trip.` };
    if (taken.has(p.seatNo)) return { error: "A seat was just sold. Set the passenger count again." };
    if (p.fareType !== "Adult" && !p.idNo.trim()) {
      return { error: `Enter the ID number of every ${p.fareType} passenger.` };
    }
    if (p.email.trim() && !/^\S+@\S+\.\S+$/.test(p.email.trim())) {
      return { error: `Check the passenger email address.` };
    }
    total += computeFare(route, p.fareType, counter.id) + current.settings.insurancePrice;
  }
  if (input.paymentMethod === "Cash" && !(input.tendered >= total)) {
    return { error: "Cash received is less than the total." };
  }
  if (input.paymentMethod !== "Cash" && !input.paymentRef.trim()) {
    return { error: `Enter the ${input.paymentMethod} reference number.` };
  }
  const holdError = holdProblem(current, trip, input.passengers.map((p) => p.seatNo), reservation?.id);
  if (holdError) return { error: holdError };

  const groupId = crypto.randomUUID();
  const issuedAt = new Date().toISOString();
  // One transaction time for the whole payment (KPI 11), ignoring a start more than an hour back.
  const started = input.startedAt ? Date.parse(input.startedAt) : NaN;
  const elapsed = Math.round((Date.parse(issuedAt) - started) / 1000);
  const serviceSeconds = elapsed >= 0 && elapsed <= 3600 ? elapsed : undefined;
  const tickets: Ticket[] = input.passengers.map((p, index) => ({
    id: crypto.randomUUID(),
    ticketNo: `${company.ticketCode}${counter.ticketCode}-${String(current.tickets.length + index + 1).padStart(6, "0")}`,
    groupId,
    source: "Counter",
    bookingRef: reservation?.ref,
    bookedBy: reservation?.bookedBy,
    tripId: trip.id,
    counterId: counter.id,
    soldBy: current.session?.name,
    staffIdNo: openShift(current)?.idNo,
    staffName: openShift(current)?.staffName,
    seatNo: p.seatNo,
    passengerName: p.passengerName.trim(),
    contactNo: p.contactNo.trim() || undefined,
    email: p.email.trim() || undefined,
    address: p.address?.trim() || undefined,
    fareType: p.fareType,
    fare: computeFare(route, p.fareType, counter.id),
    insurance: current.settings.insurancePrice || undefined,
    idNo: p.idNo.trim() || undefined,
    paymentMethod: input.paymentMethod,
    tendered: input.paymentMethod === "Cash" ? input.tendered : undefined,
    paymentRef: input.paymentRef.trim() || undefined,
    issuedAt,
    serviceSeconds,
    bookedBay: trip.bay || "",
    bookedTime: trip.time,
    status: "Ticketed",
  }));
  commit({
    ...current,
    trips: withoutMyHolds(current, trip.id, reservation ? reservationHolder(reservation.id) : ""),
    tickets: [...current.tickets, ...tickets],
    reservations: reservation
      ? (current.reservations ?? []).map((r) =>
          r.id === reservation.id ? { ...r, status: "Paid" as const, groupId, paidAt: issuedAt, paidBy: current.session?.name } : r,
        )
      : current.reservations,
    audit: [
      ...current.audit,
      ...tickets.map((t) =>
        entry(
          current,
          "Ticket sold",
          `${t.ticketNo}, ${trip.tripNo} seat ${t.seatNo}${reservation ? `, reservation ${reservation.ref} paid` : ""}`,
          { ticketId: t.id, tripId: trip.id },
        ),
      ),
    ],
  });
  return { tickets };
}

export interface OnlineInput {
  tripId: string;
  passengers: PassengerInput[];
  /** Online is QR Ph, stored as "E-Wallet" (entry 121). Cash is paid to the teller at the booth (entry 44). */
  paymentMethod: PaymentMethod;
  paymentRef: string;
}

/** A passenger pays online for the seats they hold. The tickets are Ticketed at once. */
export function bookOnline(input: OnlineInput, today: string): { tickets?: Ticket[]; error?: string } {
  const current = load();
  const session = current.session;
  if (session?.role !== "Passenger") return { error: "Sign in as a passenger to book online." };
  const trip = current.trips.find((t) => t.id === input.tripId);
  if (!trip) return { error: "Trip not found." };
  const blockedReason = sellingBlock(current, trip, today);
  if (blockedReason) return { error: blockedReason };
  if (input.passengers.length === 0) return { error: "Add at least one passenger." };
  if (input.paymentMethod === "Cash") return { error: "Cash is paid to the teller at the booth, not online." };
  const route = current.routes.find((r) => r.id === trip.routeId);
  const company = current.companies.find((c) => c.id === route?.companyId);
  if (!route || !company) return { error: "This trip's route is missing from Trip Scheduling." };
  const taken = takenSeats(current, trip.id);
  for (const p of input.passengers) {
    if (!p.passengerName.trim()) return { error: `Enter every passenger's name.` };
    if (taken.has(p.seatNo)) return { error: "A seat was just sold. Set the passenger count again." };
  }
  const discountError = discountProblem(current, input.passengers, trip.date);
  if (discountError) return { error: discountError };
  if (!input.paymentRef.trim()) return { error: `Enter the ${input.paymentMethod} reference number.` };
  const holdError = holdProblem(current, trip, input.passengers.map((p) => p.seatNo));
  if (holdError) return { error: holdError };

  const groupId = crypto.randomUUID();
  const issuedAt = new Date().toISOString();
  // Online ticket time: from the first seat held to payment. A hold starts seatHoldMinutes
  // before it runs out. Ignored when more than an hour back.
  const me = holderKey(current.session);
  const heldFrom = Math.min(
    ...(trip.holds ?? []).filter((h) => h.holder === me).map((h) => Date.parse(h.until) - current.settings.seatHoldMinutes * 60_000),
  );
  const onlineElapsed = Math.round((Date.parse(issuedAt) - heldFrom) / 1000);
  const onlineSeconds = Number.isFinite(onlineElapsed) && onlineElapsed >= 0 && onlineElapsed <= 3600 ? onlineElapsed : undefined;
  const bookingRef = `PX-${String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))}`;
  const tickets: Ticket[] = input.passengers.map((p, index) => ({
    id: crypto.randomUUID(),
    ticketNo: `${company.ticketCode}W-${String(current.tickets.length + index + 1).padStart(6, "0")}`,
    groupId,
    source: "Online",
    bookingRef,
    bookedBy: session.name,
    tripId: trip.id,
    seatNo: p.seatNo,
    seatPicked: true, // Picked on the seat map (entry 120)
    passengerName: p.passengerName.trim(),
    contactNo: p.contactNo.trim() || undefined,
    email: p.email.trim() || undefined,
    address: p.address?.trim() || undefined,
    fareType: p.fareType,
    fare: computeFare(route, p.fareType),
    insurance: current.settings.insurancePrice || undefined,
    idNo: undefined, // No ID number online (entry 118): the gate sees the ID
    paymentMethod: input.paymentMethod,
    paymentRef: input.paymentRef.trim(),
    issuedAt,
    status: "Ticketed",
    serviceSeconds: onlineSeconds,
    bookedBay: trip.bay || "",
    bookedTime: trip.time,
  }));
  commit({
    ...current,
    trips: withoutMyHolds(current, trip.id),
    tickets: [...current.tickets, ...tickets],
    audit: [
      ...current.audit,
      ...tickets.map((t) =>
        entry(current, "Booked online", `${t.ticketNo}, ${trip.tripNo} seat ${t.seatNo}, ${bookingRef}`, {
          ticketId: t.id,
          tripId: trip.id,
        }),
      ),
    ],
  });
  return { tickets };
}

/** How the signed-in user may complete a refund or reprint. */
export type ApprovalStep = "direct" | "password" | "request";

// Cash reservations (entry 45): a passenger picks seats online and pays the teller at the
// booth. The seats stay held under the reservation until paid, cancelled or the pay-by time.
const DEFAULT_RESERVE_HOURS = 24;
const DEFAULT_PAY_BY_MINUTES = 60;
const MIN_RESERVE_MINUTES = 30; // Less time than this left to pay: no reservation
const MAX_OPEN_RESERVATIONS = 2; // Per passenger account

export type ReservationState = "Open" | "Expired" | "Paid" | "Cancelled";

export function reservationState(r: Reservation, now = Date.now()): ReservationState {
  if (r.status === "Open" && Date.parse(r.payBy) <= now) return "Expired";
  return r.status;
}

/** The pay-by rules in force (entry 46: the PITX Admin sets them on Approvals). */
export function reservationRules(data: Db): { hours: number; minutes: number } {
  return {
    hours: data.settings.reserveHours ?? DEFAULT_RESERVE_HOURS,
    minutes: data.settings.reservePayByMinutes ?? DEFAULT_PAY_BY_MINUTES,
  };
}

export const RESERVE_HOURS_RANGE = [1, 72] as const;
export const PAY_BY_MINUTES_RANGE = [30, 240] as const;

/** PITX Admin changes the cash reservation pay-by rules. New reservations only. */
export function saveReservationRules(hours: number, minutes: number): string | null {
  const current = load();
  if (current.session?.role !== "PITX Admin") return "Only the PITX Admin can change the reservation rules.";
  const [hMin, hMax] = RESERVE_HOURS_RANGE;
  const [mMin, mMax] = PAY_BY_MINUTES_RANGE;
  if (!Number.isInteger(hours) || hours < hMin || hours > hMax) return `Hold time must be ${hMin} to ${hMax} hours.`;
  if (!Number.isInteger(minutes) || minutes < mMin || minutes > mMax) {
    return `Booth cutoff must be ${mMin} to ${mMax} minutes before departure.`;
  }
  const before = reservationRules(current);
  if (before.hours === hours && before.minutes === minutes) return null;
  commit({
    ...current,
    settings: { ...current.settings, reserveHours: hours, reservePayByMinutes: minutes },
    audit: [
      ...current.audit,
      entry(
        current,
        "Reservation rules changed",
        `Hold ${before.hours} h to ${hours} h, pay by ${before.minutes} min to ${minutes} min before departure`,
      ),
    ],
  });
  return null;
}

/** Operator Admin loads its company's terminal fee wallet (entry 47). Demo: no real payment. */
export function topUpWallet(amount: number, method: WalletMethod): { ref?: string; error?: string } {
  const current = load();
  const session = current.session;
  if (session?.role !== "Operator Admin" || !session.companyId) return { error: "Only the operator's admin can top up the wallet." };
  const [min, max] = TOP_UP_RANGE;
  if (!Number.isFinite(amount) || amount < min || amount > max) return { error: `Top up ${min} to ${max.toLocaleString()} pesos.` };
  if (!WALLET_METHODS.includes(method)) return { error: "Pick how you're paying." };
  const ref = `WT-${String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))}`;
  const topUp: WalletTopUp = {
    id: crypto.randomUUID(),
    ref,
    companyId: session.companyId,
    amount: Math.round(amount * 100) / 100,
    method,
    at: new Date().toISOString(),
    by: session.name,
  };
  commit({
    ...current,
    walletTopUps: [...(current.walletTopUps ?? []), topUp],
    audit: [...current.audit, entry(current, "Wallet top-up", `${ref} · ${method} · ₱${topUp.amount.toFixed(2)}`)],
  });
  return { ref };
}

/** PITX Admin sets the terminal fee per vehicle type and the gateway charge PITX carries. */
export function saveFeeRules(rates: Record<VehicleType, number>, percent: number): string | null {
  const current = load();
  if (current.session?.role !== "PITX Admin") return "Only the PITX Admin can change the terminal fee.";
  for (const type of VEHICLE_TYPES) {
    const fee = rates[type];
    if (!Number.isFinite(fee) || fee < FEE_RANGE[0] || fee > FEE_RANGE[1]) {
      return `${type} fee must be ${FEE_RANGE[0]} to ${FEE_RANGE[1]} pesos.`;
    }
  }
  if (!Number.isFinite(percent) || percent < GATEWAY_PERCENT_RANGE[0] || percent > GATEWAY_PERCENT_RANGE[1]) {
    return `Gateway charge must be ${GATEWAY_PERCENT_RANGE[0]} to ${GATEWAY_PERCENT_RANGE[1]} percent.`;
  }
  const before = feeRules(current);
  const changes = VEHICLE_TYPES.filter((t) => before.rates[t] !== rates[t]).map((t) => `${t} ₱${before.rates[t]} to ₱${rates[t]}`);
  if (before.percent !== percent) changes.push(`gateway ${before.percent}% to ${percent}%`);
  if (!changes.length) return null;
  const terminalRates = Object.fromEntries(VEHICLE_TYPES.map((t) => [t, rates[t]]));
  commit({
    ...current,
    settings: { ...current.settings, terminalRates, gatewayPercent: percent },
    audit: [...current.audit, entry(current, "Terminal fee changed", changes.join(", "))],
  });
  return null;
}

/** When a reservation made now must be paid: within the hold time, and before the booth cutoff. */
export function reservePayBy(data: Db, trip: Trip, now = Date.now()): number {
  const { hours, minutes } = reservationRules(data);
  return Math.min(now + hours * 3_600_000, departureTime(trip) - minutes * 60_000);
}

/** Why a passenger can't reserve this trip with cash now, or null. */
export function reserveBlock(data: Db, trip: Trip, now = Date.now()): string | null {
  const before = reservationRules(data).minutes;
  if (reservePayBy(data, trip, now) - now < MIN_RESERVE_MINUTES * 60_000) {
    return `Too close to departure to reserve. Cash reservations are paid at least ${before} minutes before the trip. Pay online now or buy at the booth.`;
  }
  const open = (data.reservations ?? []).filter((r) => r.bookedBy === data.session?.name && reservationState(r, now) === "Open");
  if (open.length >= MAX_OPEN_RESERVATIONS) {
    return `You already have ${open.length} unpaid reservations. Pay or cancel one first.`;
  }
  return null;
}

/** A passenger reserves the seats they hold, to pay in cash at the booth. */
export function reserveOnline(
  input: { tripId: string; passengers: PassengerInput[] },
  today: string,
): { reservation?: Reservation; error?: string } {
  const current = load();
  const session = current.session;
  if (session?.role !== "Passenger") return { error: "Sign in as a passenger to reserve." };
  const trip = current.trips.find((t) => t.id === input.tripId);
  if (!trip) return { error: "Trip not found." };
  const blockedReason = sellingBlock(current, trip, today) ?? reserveBlock(current, trip);
  if (blockedReason) return { error: blockedReason };
  if (input.passengers.length === 0) return { error: "Add at least one passenger." };
  const taken = takenSeats(current, trip.id);
  for (const p of input.passengers) {
    if (!p.passengerName.trim()) return { error: `Enter every passenger's name.` };
    if (taken.has(p.seatNo)) return { error: "A seat was just sold. Set the passenger count again." };
  }
  const discountError = discountProblem(current, input.passengers, trip.date);
  if (discountError) return { error: discountError };
  const holdError = holdProblem(current, trip, input.passengers.map((p) => p.seatNo));
  if (holdError) return { error: holdError };

  const id = crypto.randomUUID();
  // Readable code (entry 55): operator code, trip date, trip no., then 01, 02... per trip.
  // e.g. JAM-261201-TUG0530-01. Typed in at POS, any case.
  const operatorCode = current.companies.find((c) => c.id === tripCompanyId(current, trip))?.code ?? "PITX";
  const onTrip = (current.reservations ?? []).filter((r) => r.tripId === trip.id).length;
  const ref = `${operatorCode}-${trip.date.slice(2).replace(/-/g, "")}-${trip.tripNo}-${String(onTrip + 1).padStart(2, "0")}`.toUpperCase();
  const now = Date.now();
  const payBy = new Date(reservePayBy(current, trip, now)).toISOString();
  const reservation: Reservation = {
    id,
    ref,
    tripId: trip.id,
    passengers: input.passengers.map((p) => ({ ...p, passengerName: p.passengerName.trim(), idNo: "" })),
    bookedBy: session.name,
    createdAt: new Date(now).toISOString(),
    payBy,
    status: "Open",
    bookedBay: trip.bay || "",
    bookedTime: trip.time,
  };
  const holds = input.passengers.map((p) => ({
    seatNo: p.seatNo,
    holder: reservationHolder(id),
    holderName: `cash reservation ${ref}`,
    until: payBy,
  }));
  const trips = withoutMyHolds(current, trip.id).map((t) => (t.id === trip.id ? { ...t, holds: [...(t.holds ?? []), ...holds] } : t));
  const seats = reservation.passengers.map((p) => p.seatNo).join(", ");
  commit({
    ...current,
    trips,
    reservations: [...(current.reservations ?? []), reservation],
    audit: [...current.audit, entry(current, "Reserved online (cash)", `${ref}, ${trip.tripNo} seat ${seats}, pay by ${payBy}`, { tripId: trip.id })],
  });
  return { reservation };
}

/** The passenger cancels their unpaid reservation. The seats go back on sale at once. */
export function cancelReservation(id: string): string | null {
  const current = load();
  const r = current.reservations?.find((x) => x.id === id);
  if (!r) return "Reservation not found.";
  if (current.session?.role !== "Passenger" || r.bookedBy !== current.session.name) return "Only the passenger who reserved can cancel.";
  const state = reservationState(r);
  if (state !== "Open") return `This reservation is ${state.toLowerCase()}.`;
  const key = reservationHolder(id);
  commit({
    ...current,
    trips: current.trips.map((t) => (t.id === r.tripId ? { ...t, holds: (t.holds ?? []).filter((h) => h.holder !== key) } : t)),
    reservations: (current.reservations ?? []).map((x) => (x.id === id ? { ...x, status: "Cancelled" as const } : x)),
    audit: [...current.audit, entry(current, "Reservation cancelled", `${r.ref} (by passenger)`, { tripId: r.tripId })],
  });
  return null;
}

/** POS: an open cash reservation by its number, for the teller to collect. */
export function findReservation(data: Db, ref: string): { reservation?: Reservation; error?: string } {
  const text = ref.trim().toUpperCase();
  if (!text) return { error: "Enter the reservation number." };
  const reservation = (data.reservations ?? []).find((r) => r.ref === text);
  if (!reservation) return { error: `No reservation ${text}.` };
  const state = reservationState(reservation);
  if (state !== "Open") return { error: `Reservation ${text} is ${state.toLowerCase()}.` };
  const trip = data.trips.find((t) => t.id === reservation.tripId);
  if (!trip || !canReachTrip(data, trip)) return { error: `Reservation ${text} is for another company's trip.` };
  return { reservation };
}

/**
 * Refunds follow rules, with no approval or override (entry 75):
 *   trip cancelled          full refund, whatever the company's policy
 *   company non-refundable  no refund
 *   bus already left        no refund (no-show)
 *   otherwise               the company's refund %, else the PITX default
 * Counter tickets: the company's teller, from their cash. Online tickets: the PITX Admin too.
 */
export function refundPlan(data: Db, ticket: Ticket, now: number): { block?: string; step: ApprovalStep; note?: string } {
  const step: ApprovalStep = "direct";
  if (ticket.status !== "Ticketed") return { step, block: `A ${ticket.status.toLowerCase()} ticket can't be refunded.` };
  const session = data.session;
  // Counter tickets are refunded from the teller's cash, so only the operator's teller does it.
  // The PITX Admin refunds online tickets, which go back through the payment gateway (entry 71).
  if (session?.role === "PITX Admin") {
    if (ticket.source !== "Online") {
      return { step, block: "Counter tickets are refunded by the bus company's teller, from their cash. PITX Admin refunds online tickets only." };
    }
  } else {
    if (!sells(session?.role)) return { step, block: "Only a Teller of this company or the PITX Admin can refund this ticket." };
    const noRefund = tellerBlock(data, "refund");
    if (noRefund) return { step, block: noRefund };
  }
  const trip = data.trips.find((t) => t.id === ticket.tripId);
  if (!trip || !canReachTrip(data, trip)) return { step, block: "This ticket belongs to another company." };
  if (trip.status === "Cancelled") return { step, note: "Trip cancelled: full refund." };
  const company = ticketCompany(data, ticket);
  if (company?.refundPercent === 0) return { step, block: `${company.code} tickets are non-refundable unless the trip is cancelled.` };
  if (trip.status === "Departed" || departureTime(trip) <= now) return { step, block: "No refund once the bus has left (no-show)." };
  return { step };
}

/** The bus company a ticket is for. */
export function ticketCompany(data: Db, ticket: Ticket): Company | undefined {
  const trip = data.trips.find((t) => t.id === ticket.tripId);
  const companyId = trip ? tripCompanyId(data, trip) : undefined;
  return data.companies.find((c) => c.id === companyId);
}

/** Default check-in before departure, when the operator hasn't set one. */
export const DEFAULT_CHECK_IN_MINUTES = 30;

/**
 * Refund % of the fare: the operator's own rule, else the PITX default (entry 39). A
 * non-refundable operator's ticket can still be refunded by the PITX Admin (a cancelled
 * trip, for example), at the PITX default.
 */
export function refundPercentFor(data: Db, ticket: Ticket): number {
  // A cancelled trip is refunded in full (entry 75).
  if (data.trips.find((t) => t.id === ticket.tripId)?.status === "Cancelled") return 100;
  const own = ticketCompany(data, ticket)?.refundPercent;
  if (own === undefined) return data.settings.refundPercent;
  return own;
}

export function refundAmountFor(data: Db, ticket: Ticket): number {
  return Math.round(ticket.fare * refundPercentFor(data, ticket)) / 100;
}

function applyRefund(
  data: Db,
  ticket: Ticket,
  details: { category: string; remark: string; method: PaymentMethod; ref: string; by?: string },
): Db {
  const amount = refundAmountFor(data, ticket);
  const reason = [details.category, details.remark.trim()].filter(Boolean).join(": ");
  return {
    ...data,
    tickets: data.tickets.map((t) =>
      t.id === ticket.id
        ? {
            ...t,
            status: "Voided",
            voidReason: reason,
            voidedBy: details.by ?? data.session?.name,
            refundCategory: details.category,
            refundAmount: amount,
            refundMethod: details.method,
            refundRef: details.ref.trim() || undefined,
          }
        : t,
    ),
    audit: [
      ...data.audit,
      entry(data, "Ticket refunded", `${ticket.ticketNo}: ${reason}. ₱${amount} by ${details.method}`, { ticketId: ticket.id }),
    ],
  };
}

function checkPassword(data: Db, step: ApprovalStep, password: string): string | null {
  return step === "password" && password !== data.settings.approvalPassword ? "That approval password isn't correct." : null;
}

function newRequest(data: Db, request: Pick<ApprovalRequest, "type" | "ticketId" | "category" | "remark"> & Partial<ApprovalRequest>): ApprovalRequest {
  return {
    ...request,
    id: crypto.randomUUID(),
    requestedBy: data.session?.name ?? "Unknown",
    counterId: data.session?.counterId,
    requestedAt: new Date().toISOString(),
    status: "Pending",
  };
}

export function pendingRequest(data: Db, ticketId: string, type: ApprovalRequest["type"]): ApprovalRequest | undefined {
  return data.requests.find((r) => r.ticketId === ticketId && r.type === type && r.status === "Pending");
}

/**
 * A passenger cancels their own online booking from My trips (entry 43): up to the refund
 * cutoff (System Parameters, hours before departure), refunded the way they paid, at the
 * operator's refund %. Non-refundable operators' tickets can't be cancelled online.
 */
export function passengerCancelPlan(data: Db, ticket: Ticket, now: number): { block?: string; amount: number } {
  const amount = refundAmountFor(data, ticket);
  const session = data.session;
  if (session?.role === "Passenger" && ticket.bookedBy === session.name && ticket.source === "Counter") {
    return { amount, block: "Paid at the booth. For a refund, go to the operator's ticket booth at PITX." };
  }
  if (session?.role !== "Passenger" || ticket.source !== "Online" || ticket.bookedBy !== session.name) {
    return { amount, block: "Only the passenger who booked online can cancel here." };
  }
  if (ticket.status !== "Ticketed") return { amount, block: `A ${ticket.status.toLowerCase()} ticket can't be cancelled.` };
  const trip = data.trips.find((t) => t.id === ticket.tripId);
  if (!trip || trip.status === "Departed" || trip.status === "Cancelled") return { amount, block: "This trip can't be cancelled any more." };
  const company = ticketCompany(data, ticket);
  if (company?.refundPercent === 0) {
    return { amount, block: `${company.code} tickets are non-refundable. For help, go to the operator's ticket booth at PITX.` };
  }
  const hours = data.settings.refundCutoffHours;
  if (departureTime(trip) - now < hours * 3_600_000) {
    return { amount, block: `Online cancellation closes ${hours} hours before departure. Go to the operator's ticket booth at PITX.` };
  }
  return { amount };
}

export function cancelBooking(id: string): string | null {
  const current = load();
  const ticket = current.tickets.find((t) => t.id === id);
  if (!ticket) return "Ticket not found.";
  const plan = passengerCancelPlan(current, ticket, Date.now());
  if (plan.block) return plan.block;
  const ref = `DEMO-RFD-${String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0")}`;
  commit(applyRefund(current, ticket, { category: "Cancelled by passenger", remark: "Online", method: ticket.paymentMethod, ref, by: current.session?.name }));
  return null;
}

export interface RefundInput {
  category: string;
  remark: string;
  method: PaymentMethod;
  ref: string;
  password: string;
}

/** Refunds and voids the ticket, or sends it for approval. Returns an error, or null when done. */
export function refundTicket(id: string, input: RefundInput): { error?: string; pending?: boolean } {
  const current = load();
  const ticket = current.tickets.find((t) => t.id === id);
  if (!ticket) return { error: "Ticket not found." };
  const plan = refundPlan(current, ticket, Date.now());
  if (plan.block) return { error: plan.block };
  if (pendingRequest(current, id, "Refund")) return { error: "A refund request is already waiting for approval." };
  if (!input.category) return { error: "Choose a refund reason." };
  if (input.category === "Other" && !input.remark.trim()) return { error: "Enter a remark for this reason." };
  if (refundAmountFor(current, ticket) > 0 && input.method !== "Cash" && !input.ref.trim()) {
    return { error: `Enter the ${input.method} refund reference number.` };
  }
  const badPassword = checkPassword(current, plan.step, input.password);
  if (badPassword) return { error: badPassword };
  if (plan.step === "request") {
    const request = newRequest(current, {
      type: "Refund",
      ticketId: id,
      category: input.category,
      remark: input.remark.trim(),
      refundMethod: input.method,
      refundRef: input.ref,
    });
    commit({
      ...current,
      requests: [...current.requests, request],
      audit: [...current.audit, entry(current, "Refund requested", `${ticket.ticketNo}: ${input.category}`, { ticketId: id })],
    });
    return { pending: true };
  }
  commit(applyRefund(current, ticket, input));
  return {};
}

export function reprintPlan(data: Db, ticket: Ticket): { block?: string; step: ApprovalStep } {
  const step: ApprovalStep = "direct";
  if (!data.settings.reprintAllowed) return { step, block: "Ticket reprints are turned off." };
  if (ticket.status === "Voided") return { step, block: "A voided ticket can't be reprinted." };
  const trip = data.trips.find((t) => t.id === ticket.tripId);
  if (!canReachTrip(data, trip)) return { step, block: "This ticket belongs to another company." };
  if (data.session?.role === "PITX Admin") return { step };
  if (!sells(data.session?.role)) return { step, block: "Only a Teller or the PITX Admin can reprint tickets." };
  const noReprint = tellerBlock(data, "reprint");
  if (noReprint) return { step, block: noReprint };
  // Rules, no password or approval (entry 75): reprints until the bus leaves, with the charge.
  if (trip && (trip.status === "Departed" || departurePassed(trip))) return { step, block: "No reprint once the bus has left." };
  return { step };
}

function applyReprint(
  data: Db,
  ticket: Ticket,
  details: { category: string; remark: string; passengerName?: string; contactNo?: string; by?: string; counterId?: string },
): Db {
  const by = details.by ?? data.session?.name ?? "Unknown";
  const counterId = details.counterId ?? data.session?.counterId;
  const charge = data.settings.reprintCharge;
  const reprint: TicketReprint = { at: new Date().toISOString(), by, counterId, category: details.category, remark: details.remark, charge };
  return {
    ...data,
    tickets: data.tickets.map((t) =>
      t.id === ticket.id
        ? {
            ...t,
            passengerName: details.passengerName?.trim() || t.passengerName,
            contactNo: details.contactNo?.trim() || t.contactNo,
            reprints: [...(t.reprints ?? []), reprint],
          }
        : t,
    ),
    audit: [
      ...data.audit,
      entry(data, "Ticket reprinted", `${ticket.ticketNo}: ${details.category}. Charge ₱${charge}`, { ticketId: ticket.id }),
    ],
  };
}

export interface ReprintInput {
  category: string;
  remark: string;
  passengerName: string;
  contactNo: string;
  password: string;
}

export function reprintTicket(id: string, input: ReprintInput): { error?: string; pending?: boolean } {
  const current = load();
  const ticket = current.tickets.find((t) => t.id === id);
  if (!ticket) return { error: "Ticket not found." };
  const plan = reprintPlan(current, ticket);
  if (plan.block) return { error: plan.block };
  if (pendingRequest(current, id, "Reprint")) return { error: "A reprint request is already waiting for approval." };
  if (!input.category) return { error: "Choose a reprint reason." };
  if (input.category === "Other" && !input.remark.trim()) return { error: "Enter a remark for this reason." };
  if (!input.passengerName.trim()) return { error: "Enter the passenger name." };
  const company = ticketCompany(current, ticket);
  if (company?.transferable === false && input.passengerName.trim() !== ticket.passengerName) {
    return { error: `${company.code} tickets are non-transferable, so the passenger name can't be changed.` };
  }
  const badPassword = checkPassword(current, plan.step, input.password);
  if (badPassword) return { error: badPassword };
  if (plan.step === "request") {
    const request = newRequest(current, {
      type: "Reprint",
      ticketId: id,
      category: input.category,
      remark: input.remark.trim(),
      passengerName: input.passengerName,
      contactNo: input.contactNo,
    });
    commit({
      ...current,
      requests: [...current.requests, request],
      audit: [...current.audit, entry(current, "Reprint requested", `${ticket.ticketNo}: ${input.category}`, { ticketId: id })],
    });
    return { pending: true };
  }
  commit(applyReprint(current, ticket, input));
  return {};
}

export function decideRequest(id: string, approve: boolean): string | null {
  const current = load();
  if (current.session?.role !== "Operator Admin") return "Only the teller's Operator Admin can decide requests.";
  const request = current.requests.find((r) => r.id === id);
  const ticket = current.tickets.find((t) => t.id === request?.ticketId);
  if (!request || !ticket || request.status !== "Pending") return "This request is no longer open.";
  if (ticketCompany(current, ticket)?.id !== current.session.companyId) return "This ticket belongs to another company.";
  if (approve && request.type === "Refund" && ticket.status !== "Ticketed") {
    return `This ticket is now ${ticket.status.toLowerCase()}, so it can't be refunded.`;
  }
  let next = current;
  if (approve && request.type === "Refund") {
    next = applyRefund(current, ticket, {
      category: request.category,
      remark: request.remark,
      method: request.refundMethod ?? ticket.paymentMethod,
      ref: request.refundRef ?? "",
      by: `${request.requestedBy}, approved by ${current.session.name}`,
    });
  } else if (approve) {
    next = applyReprint(current, ticket, {
      category: request.category,
      remark: request.remark,
      passengerName: request.passengerName,
      contactNo: request.contactNo,
      by: request.requestedBy,
      counterId: request.counterId,
    });
  }
  commit({
    ...next,
    requests: next.requests.map((r) =>
      r.id === id ? { ...r, status: approve ? "Approved" : "Rejected", decidedBy: current.session?.name } : r,
    ),
    audit: [
      ...next.audit,
      entry(next, `${request.type} ${approve ? "approved" : "rejected"}`, `${ticket.ticketNo}, requested by ${request.requestedBy}`, {
        ticketId: ticket.id,
      }),
    ],
  });
  return null;
}

export function markPrinted(ids: string[]) {
  const current = load();
  commit({ ...current, tickets: current.tickets.map((t) => (ids.includes(t.id) ? { ...t, printed: true } : t)) });
}

export function saveSettings(settings: SystemParams) {
  const current = load();
  commit({
    ...current,
    settings,
    audit: [...current.audit, entry(current, "System parameters saved", "")],
  });
}

/** Who may give close codes: the Operator Admin, or a teller it made a closer (entry 71). */
export function givesCloseCodes(data: Db): boolean {
  const s = data.session;
  if (s?.role === "Operator Admin") return true;
  if (s?.role !== "Teller") return false;
  const access = tellerAccessOf(data, s.companyId, s.name);
  return !!access?.closer && access.active;
}

/** A one-use code for one teller of the company, so they can close sales (entries 70, 71). */
export function generateCloseCode(teller: string): string | null {
  const current = load();
  if (!givesCloseCodes(current) || !current.session?.companyId) return null;
  if (!teller) return null;
  if (current.session.role === "Teller" && teller === current.session.name) return null; // Not for yourself
  const companyId = current.session.companyId;
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  commit({
    ...current,
    closeCodes: [...current.closeCodes, { code, issuedAt: new Date().toISOString(), issuedBy: current.session.name, used: false, companyId, teller }],
    audit: [...current.audit, entry(current, "Close code issued", "")],
  });
  return code;
}

/** The teller closes their day with their own cash count. No code (entry 75): the operator follows up from Reports. */
export function closeSales(tellerCount: number, today: string): string | null {
  const current = load();
  const session = current.session;
  if (!sells(session?.role) || !session?.counterId) return "Sign in as a Teller with a counter.";
  if (salesClosedToday(current, today)) return "Your sales for today are already closed.";
  if (!(tellerCount >= 0)) return "Enter the cash you counted.";
  // Entry 100: the last shift ends with this count, and the day's count adds up every shift's.
  if (openShift(current)) {
    const problem = endShift(tellerCount);
    if (problem) return problem;
  }
  const after = load();
  const dayShifts = (after.shifts ?? []).filter((x) => x.date === today && x.teller === session.name && x.companyId === session.companyId && x.cashCounted !== undefined);
  const closing: SalesClosing = {
    id: crypto.randomUUID(),
    date: today,
    teller: session.name,
    counterId: session.counterId,
    closedAt: new Date().toISOString(),
    tellerCount: dayShifts.length ? dayShifts.reduce((n, x) => n + (x.cashCounted ?? 0), 0) : tellerCount,
    companyId: session.companyId,
  };
  commit({
    ...after,
    closings: [...after.closings, closing],
    audit: [...after.audit, entry(after, "Sales closed", `${session.name} closed sales for ${today}`)],
  });
  return null;
}

/** The Operator Admin's own blind count of a teller's cash (entry 70). Only after this do the counts and the system cash become visible. */
export function submitCollection(id: string, accountCount: number): string | null {
  const current = load();
  if (current.session?.role !== "Operator Admin") return "Only the teller's Operator Admin can receive the cash.";
  const closing = current.closings.find((c) => c.id === id);
  if (!closing || closing.reconciledAt) return "This closing is no longer open.";
  if (closingCompanyId(current, closing) !== current.session.companyId) return "This teller belongs to another company.";
  if (!(accountCount >= 0)) return "Enter the cash you counted.";
  const shift = shiftRemittance(current, closing.date, closing.date).find(
    (s) => s.teller === closing.teller && s.counterId === closing.counterId,
  );
  commit({
    ...current,
    closings: current.closings.map((c) =>
      c.id === id
        ? {
            ...c,
            accountCount,
            accountBy: current.session?.name,
            systemCash: shift?.Cash ?? 0,
            reconciledAt: new Date().toISOString(),
          }
        : c,
    ),
    audit: [...current.audit, entry(current, "Collection entered", `${closing.teller}, ${closing.date}`)],
  });
  return null;
}

/** Trips a passenger can be moved to, not yet gone. By default only on the same route. */
export function transferOptions(data: Db, ticket: Ticket): Trip[] {
  const from = data.trips.find((t) => t.id === ticket.tripId);
  return data.trips
    .filter(
      (t) =>
        (data.settings.seatTransferCheckRoute
          ? t.routeId === from?.routeId
          : from !== undefined && tripCompanyId(data, t) === tripCompanyId(data, from)) &&
        !departurePassed(t) &&
        (t.status === "Scheduled" || t.status === "Boarding"),
    )
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

export function moveTicket(id: string, tripId: string, seatNo: number, reason: string): string | null {
  const current = load();
  // The company's Teller (if allowed) or its Operator Admin moves passengers (entry 71).
  const role = current.session?.role;
  if (role !== "Teller" && role !== "Operator Admin") return "Only the bus company's Teller or Operator Admin can move a passenger.";
  const noMove = tellerBlock(current, "move");
  if (noMove) return noMove;
  const ticket = current.tickets.find((t) => t.id === id);
  const toTrip = current.trips.find((t) => t.id === tripId);
  const fromTrip = current.trips.find((t) => t.id === ticket?.tripId);
  if (!ticket || !toTrip || !fromTrip) return "Ticket or trip not found.";
  if (!canReachTrip(current, fromTrip)) return "This ticket belongs to another company.";
  if (ticket.status !== "Ticketed") {
    return `A ${ticket.status.toLowerCase()} ticket can't be moved.`;
  }
  if (current.settings.seatTransferCheckRoute && toTrip.routeId !== fromTrip.routeId) {
    return "Tickets can only move to a trip on the same route.";
  }
  if (tripCompanyId(current, toTrip) !== tripCompanyId(current, fromTrip)) return "That trip belongs to another company.";
  if (toTrip.status === "Departed" || toTrip.status === "Cancelled") return `That trip is ${toTrip.status.toLowerCase()}.`;
  if (departurePassed(toTrip)) return "That trip's departure time has passed.";
  if (!reason.trim()) return "Enter the reason for the change.";
  // No seat picking (entry 115): 0 takes the next open number on the trip.
  if (tripId === ticket.tripId && !seatNo) return "The passenger is already on this trip.";
  if (!seatNo) {
    const [next] = freeSeatNos(current, toTrip, 1);
    if (!next) return "That trip is sold out.";
    seatNo = next;
  }
  const { max, blocked } = seatNumbers(current, toTrip);
  if (seatNo < 1 || seatNo > max || blocked.has(seatNo)) return `Seat ${seatNo} isn't open on that trip.`;
  const holder = current.tickets.find(
    (t) => t.id !== id && t.tripId === tripId && t.seatNo === seatNo && t.status !== "Voided",
  );
  if (holder) return `Seat ${seatNo} is already taken.`;
  if (tripId === ticket.tripId && seatNo === ticket.seatNo) return "That is the ticket's current seat.";
  const action = tripId === ticket.tripId ? "Seat changed" : "Trip transferred";
  const detail = `${ticket.ticketNo}: ${fromTrip.tripNo} seat ${ticket.seatNo} to ${toTrip.tripNo} seat ${seatNo}. ${reason.trim()}`;
  commit({
    ...current,
    // A moved passenger takes the number given here, not the seat they picked online (entry 120).
    tickets: current.tickets.map((t) => (t.id === id ? { ...t, tripId, seatNo, seatPicked: false } : t)),
    audit: [...current.audit, entry(current, action, detail, { ticketId: id, tripId })],
  });
  return null;
}

export interface TicketProblem {
  ticket: Ticket;
  trip: Trip;
  reason: string;
}

/** Passengers affected by late trip changes: cancelled trips, or a replacement bus without their seat. */
export function ticketProblems(data: Db, today: string): TicketProblem[] {
  const problems: TicketProblem[] = [];
  for (const ticket of data.tickets) {
    if (ticket.status !== "Ticketed") continue;
    const trip = data.trips.find((t) => t.id === ticket.tripId);
    if (!trip || trip.date < today || trip.status === "Departed") continue;
    if (!canReachTrip(data, trip)) continue;
    // Passenger numbers renumber to fit on a unit change (entry 115), so only cancellations remain.
    if (trip.status === "Cancelled") problems.push({ ticket, trip, reason: "Trip cancelled" });
  }
  return problems;
}

export interface ValidationResult {
  ok: boolean;
  message: string;
  ticket?: Ticket;
}

/** Checks a scanned ticket number or booking reference and marks it boarded when valid. */
export function validateTicket(code: string, today: string): ValidationResult {
  const current = load();
  const text = code.trim().toUpperCase();
  let ticket = current.tickets.find((t) => t.ticketNo.toUpperCase() === text);
  if (!ticket) {
    const matches = current.tickets.filter((t) => t.bookingRef?.toUpperCase() === text && t.status !== "Voided");
    if (matches.length > 1) {
      return { ok: false, message: `This booking covers ${matches.length} passengers. Scan each ticket number.` };
    }
    ticket = matches[0];
  }
  if (!ticket) return { ok: false, message: "Ticket not found." };
  if (ticket.status === "Voided") return { ok: false, message: "This ticket was voided.", ticket };
  if (ticket.status === "Boarded") return { ok: false, message: "Already boarded. This ticket was used.", ticket };
  const trip = current.trips.find((t) => t.id === ticket.tripId);
  if (!trip) return { ok: false, message: "Trip not found.", ticket };
  if (trip.date !== today) return { ok: false, message: `Wrong date. This ticket is for ${trip.date}.`, ticket };
  if (trip.status === "Departed" || trip.status === "Cancelled") {
    return { ok: false, message: `This trip is ${trip.status.toLowerCase()}.`, ticket };
  }
  const minutesToGo = (departureTime(trip) - Date.now()) / 60_000;
  if (minutesToGo > current.settings.checkInBeforeMinutes) return { ok: false, message: "Too early. Check-in isn't open yet.", ticket };
  if (-minutesToGo > current.settings.checkInAfterMinutes) return { ok: false, message: "Check-in has closed for this trip.", ticket };
  const boarded: Ticket = { ...ticket, status: "Boarded" };
  commit({
    ...current,
    tickets: current.tickets.map((t) => (t.id === boarded.id ? boarded : t)),
    audit: [
      ...current.audit,
      current.session
        ? entry(current, "Boarded", `${boarded.ticketNo}, ${trip.tripNo} (QR scan)`, { ticketId: boarded.id })
        : { ...entry(current, "Boarded", `${boarded.ticketNo}, ${trip.tripNo}`, { ticketId: boarded.id }), by: "Automated gate" },
    ],
  });
  // Discounted fares: the gate still sees the ID in person (RA 11314 Sec. 5, entry 117).
  const idCheck = boarded.fareType !== "Adult" ? ` ${boarded.fareType} fare: check the ID${boarded.idNo ? ` ending ${boarded.idNo.slice(-4)}` : ""}.` : "";
  return { ok: true, message: `Valid. ${boarded.seatPicked ? "Seat" : "Pax No."} ${boarded.seatNo}, boarding at bay ${trip.bay || "-"}.${idCheck}`, ticket: boarded };
}

export function setBoarded(id: string, boarded: boolean) {
  const current = load();
  const ticket = current.tickets.find((t) => t.id === id);
  if (!ticket || ticket.status === "Voided") return;
  // Manual boarding when the gate fails: PITX Admin or the company's Operator Admin (entry 71).
  const role = current.session?.role;
  if (role !== "PITX Admin" && role !== "Operator Admin") return;
  if (!canReachTrip(current, current.trips.find((t) => t.id === ticket.tripId))) return;
  const status = boarded ? "Boarded" : "Ticketed";
  commit({
    ...current,
    tickets: current.tickets.map((t) => (t.id === id ? { ...t, status } : t)),
    audit: [
      ...current.audit,
      entry(current, boarded ? "Boarded" : "Boarding undone", `${ticket.ticketNo} (manifest)`, { ticketId: id }),
    ],
  });
}

/** The PITX Cashier flags a teller's counter to its bus company (entry 71). */
export function flagCounter(input: { teller: string; counterId: string; companyId?: string; note: string }, today: string): string | null {
  const current = load();
  if (current.session?.role !== "PITX Cashier") return "Only the PITX Cashier can flag a counter.";
  const note = input.note.trim();
  if (!note) return "Say what you saw.";
  const flag: CounterFlag = { id: crypto.randomUUID(), date: today, ...input, note, by: current.session.name, at: new Date().toISOString() };
  commit({
    ...current,
    counterFlags: [...(current.counterFlags ?? []), flag],
    audit: [...current.audit, entry(current, "Counter flagged", `${input.teller}: ${note}`)],
  });
  return null;
}

/** The bus company's Operator Admin (or the PITX Admin) closes a flag once handled. */
export function resolveFlag(id: string): string | null {
  const current = load();
  const flag = current.counterFlags?.find((f) => f.id === id);
  if (!flag || flag.resolvedAt) return "This flag is already closed.";
  const s = current.session;
  const ok = s?.role === "PITX Admin" || (s?.role === "Operator Admin" && s.companyId === flag.companyId);
  if (!ok) return "Only the teller's Operator Admin can close this flag.";
  commit({
    ...current,
    counterFlags: (current.counterFlags ?? []).map((f) =>
      f.id === id ? { ...f, resolvedBy: s?.name, resolvedAt: new Date().toISOString() } : f,
    ),
    audit: [...current.audit, entry(current, "Counter flag closed", `${flag.teller}: ${flag.note}`)],
  });
  return null;
}

// ---------------------------------------------------------------------------------------------
// Teller profiles, staff and shifts (entry 99). The PITX Admin makes each operator's teller
// profiles (one booth account each). The Operator Admin keeps its staff: ID no., name, 4-digit
// PIN. A person starts a shift at a teller profile with ID no. and PIN; one person per profile
// at a time, and one profile per person. Five wrong PINs lock the person until the Operator
// Admin resets the PIN. Prototype only: PINs are hashed in this browser, not checked by a server.

const PIN_TRIES = 5;

/** Not security, just not the PIN itself in storage: the real check goes on the server. */
export function pinHash(pin: string): string {
  let h = 0x811c9dc5;
  for (const ch of `pitx-pin:${pin}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

const DEMO_NAMES = ["Ana Reyes", "Ben Santos", "Carla Cruz", "Dan Lopez", "Ella Ramos", "Fe Garcia"];
/** Demo PIN of the sample staff. Sample data only. */
export const DEMO_PIN = "1234";

/** Sample staff for every sample company, so the demo can start shifts (entry 99). */
function withDemoStaff(data: Db): Db {
  if (data.source === "pitx") return data;
  // Demo data from before entry 107 has staff but no shift history: add the sample shifts once.
  if (data.staff) {
    return (data.shifts ?? []).some((x) => x.id.startsWith("demo-shift-")) ? data : { ...data, shifts: [...demoShifts(data, data.staff), ...(data.shifts ?? [])] };
  }
  const staff: TellerStaff[] = data.companies.flatMap((c) =>
    [0, 1, 2].map((n) => ({
      id: `staff-${c.id}-${n + 1}`,
      companyId: c.id,
      idNo: `${c.code}-${1001 + n}`,
      name: DEMO_NAMES[(c.code.length + n) % DEMO_NAMES.length],
      pinHash: pinHash(DEMO_PIN),
      active: true,
      failedTries: 0,
    })),
  );
  return { ...data, staff, shifts: [...demoShifts(data, staff), ...(data.shifts ?? [])] };
}

/**
 * Sample clock-ins for the last 6 days (entry 107): at each company's first counter, an
 * opening shift (about 5:30 AM to 1:30 PM) and a closing shift (about 1:30 PM to 9:30 PM),
 * the 3 sample staff taking turns. All ended; none today.
 */
function demoShifts(data: Db, staff: TellerStaff[]): TellerShift[] {
  const today = todayManila();
  const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+08:00`).toISOString();
  const out: TellerShift[] = [];
  for (const c of data.companies) {
    const team = staff.filter((p) => p.companyId === c.id);
    const profile = companyTellers(data, c.id).find((t) => t.counterId);
    if (!profile || team.length < 2) continue;
    for (let d = 6; d >= 1; d--) {
      const date = addDays(today, -d);
      const wobble = (n: number) => String((c.code.length * 7 + d * 3 + n) % 12).padStart(2, "0");
      const plan = [
        { p: team[d % team.length], from: `05:${String(24 + Number(wobble(1))).padStart(2, "0")}`, to: `13:${String(28 + Number(wobble(2))).padStart(2, "0")}` },
        { p: team[(d + 1) % team.length], from: `13:${String(30 + Number(wobble(3))).padStart(2, "0")}`, to: `21:${String(20 + Number(wobble(4))).padStart(2, "0")}` },
      ];
      for (const [i, x] of plan.entries()) {
        out.push({
          id: `demo-shift-${c.id}-${date}-${i}`,
          date,
          companyId: c.id,
          teller: profile.name,
          counterId: profile.counterId,
          idNo: x.p.idNo,
          staffName: x.p.name,
          startedAt: at(date, x.from),
          endedAt: at(date, x.to),
        });
      }
    }
  }
  return out;
}

/** The shift open now at the signed-in teller profile. */
export function openShift(data: Db): TellerShift | undefined {
  const s = data.session;
  if (s?.role !== "Teller") return undefined;
  return (data.shifts ?? []).find((x) => !x.endedAt && x.teller === s.name && x.companyId === s.companyId);
}

/** The shift open now at a teller profile (for monitors and the operator). */
export function shiftAt(data: Db, companyId: string | undefined, teller: string): TellerShift | undefined {
  return (data.shifts ?? []).find((x) => !x.endedAt && x.teller === teller && (!companyId || x.companyId === companyId));
}

export function companyStaff(data: Db, companyId: string): TellerStaff[] {
  return (data.staff ?? []).filter((p) => p.companyId === companyId).sort((a, b) => a.idNo.localeCompare(b.idNo));
}

const isOperatorOf = (data: Db, companyId: string) => data.session?.role === "Operator Admin" && data.session.companyId === companyId;

/** The Operator Admin adds a person, or changes their name. */
export function saveStaff(input: { companyId: string; idNo: string; name: string; pin?: string }): string | null {
  const current = load();
  if (!isOperatorOf(current, input.companyId)) return "Only this company's Operator Admin can add its staff.";
  const idNo = input.idNo.trim().toUpperCase();
  const name = input.name.trim();
  if (!idNo) return "Enter the ID no.";
  if (!name) return "Enter the name.";
  const existing = companyStaff(current, input.companyId).find((p) => p.idNo === idNo);
  if (ASK_FOR_PASSWORDS && !existing && !/^\d{4}$/.test(input.pin ?? "")) return "Set a 4-digit PIN.";
  const at = new Date().toISOString();
  const by = current.session?.name;
  const person: TellerStaff = existing
    ? { ...existing, name, updatedBy: by, updatedAt: at }
    : { id: crypto.randomUUID(), companyId: input.companyId, idNo, name, pinHash: input.pin ? pinHash(input.pin) : "", active: true, failedTries: 0, updatedBy: by, updatedAt: at };
  commit({
    ...current,
    staff: [...(current.staff ?? []).filter((p) => p.id !== person.id), person],
    audit: [...current.audit, entry(current, existing ? "Staff updated" : "Staff added", `${idNo} ${name}`)],
  });
  return null;
}

/** The Operator Admin sets a new PIN, which also unlocks it. */
export function resetStaffPin(id: string, pin: string): string | null {
  const current = load();
  const person = current.staff?.find((p) => p.id === id);
  if (!person || !isOperatorOf(current, person.companyId)) return "Only this company's Operator Admin can reset the PIN.";
  if (!/^\d{4}$/.test(pin)) return "The PIN is 4 digits.";
  commit({
    ...current,
    staff: (current.staff ?? []).map((p) => (p.id === id ? { ...p, pinHash: pinHash(pin), failedTries: 0, updatedBy: current.session?.name, updatedAt: new Date().toISOString() } : p)),
    audit: [...current.audit, entry(current, "PIN reset", person.idNo)],
  });
  return null;
}

/** The Operator Admin turns a person on or off. Off ends their open shift. */
export function setStaffActive(id: string, active: boolean): string | null {
  const current = load();
  const person = current.staff?.find((p) => p.id === id);
  if (!person || !isOperatorOf(current, person.companyId)) return "Only this company's Operator Admin can change its staff.";
  const at = new Date().toISOString();
  commit({
    ...current,
    staff: (current.staff ?? []).map((p) => (p.id === id ? { ...p, active, updatedBy: current.session?.name, updatedAt: at } : p)),
    shifts: active ? current.shifts : (current.shifts ?? []).map((x) => (!x.endedAt && x.companyId === person.companyId && x.idNo === person.idNo ? { ...x, endedAt: at } : x)),
    audit: [...current.audit, entry(current, active ? "Staff turned on" : "Staff turned off", person.idNo)],
  });
  return null;
}

/** Checks a PIN, counting wrong tries. Returns the person, or why not. */
function checkPin(current: Db, companyId: string, idNo: string, pin: string): { person?: TellerStaff; error?: string; next: Db } {
  const person = companyStaff(current, companyId).find((p) => p.idNo === idNo.trim().toUpperCase());
  if (!person) return { error: "No staff with that ID no. Ask your Operator Admin.", next: current };
  if (!person.active) return { error: "Your Operator Admin has turned you off.", next: current };
  if (!ASK_FOR_PASSWORDS) return { person, next: current }; // Entry 124
  if (person.failedTries >= PIN_TRIES) return { error: "Locked after 5 wrong PINs. Ask your Operator Admin to reset it.", next: current };
  if (person.pinHash === pinHash(pin)) {
    if (!person.failedTries) return { person, next: current };
    const fixed = { ...person, failedTries: 0 };
    return { person: fixed, next: { ...current, staff: (current.staff ?? []).map((p) => (p.id === person.id ? fixed : p)) } };
  }
  const tries = person.failedTries + 1;
  const next = {
    ...current,
    staff: (current.staff ?? []).map((p) => (p.id === person.id ? { ...p, failedTries: tries } : p)),
    audit: [...current.audit, entry(current, "Wrong PIN", `${person.idNo} (${tries} of ${PIN_TRIES})`)],
  };
  const left = PIN_TRIES - tries;
  return { error: left ? `Wrong PIN. ${left} tr${left === 1 ? "y" : "ies"} left.` : "Wrong PIN. Locked: ask your Operator Admin to reset it.", next };
}

/** A person starts a shift at the signed-in teller profile. */
export function startShift(idNo: string, pin: string): string | null {
  const current = load();
  const s = current.session;
  if (s?.role !== "Teller" || !s.companyId) return "Sign in to a teller profile first.";
  const today = todayManila();
  const at = new Date().toISOString();
  // A shift left open on an earlier day is closed and marked, so a new day can start.
  const shifts = (current.shifts ?? []).map((x) =>
    !x.endedAt && x.teller === s.name && x.companyId === s.companyId && x.date < today ? { ...x, endedAt: at, leftOpen: true } : x,
  );
  const base = { ...current, shifts };
  const here = shifts.find((x) => !x.endedAt && x.teller === s.name && x.companyId === s.companyId);
  const { person, error, next } = checkPin(base, s.companyId, idNo, pin);
  if (error || !person) {
    commit(next);
    return error ?? "Can't start the shift.";
  }
  if (here && here.idNo !== person.idNo) {
    commit(next);
    return `${here.staffName} (${here.idNo}) is on this teller. They end their shift first.`;
  }
  if (here) {
    commit(next);
    return null; // Already theirs: carry on
  }
  const elsewhere = shifts.find((x) => !x.endedAt && x.companyId === s.companyId && x.idNo === person.idNo);
  if (elsewhere) {
    commit(next);
    return `You're still on shift at ${elsewhere.teller}. End that shift first.`;
  }
  const shift: TellerShift = { id: crypto.randomUUID(), date: today, companyId: s.companyId, teller: s.name, counterId: s.counterId, idNo: person.idNo, staffName: person.name, startedAt: at };
  const withShift = { ...next, shifts: [...(next.shifts ?? []), shift] };
  commit({ ...withShift, audit: [...withShift.audit, entry(withShift, "Shift started", `${s.name}: ${person.idNo} ${person.name}`)] });
  return null;
}

/** After the screen locked: the person on shift enters their PIN again. */
export function unlockShift(pin: string): string | null {
  const current = load();
  const shift = openShift(current);
  if (!shift) return "No shift open.";
  const { error, next } = checkPin(current, shift.companyId, shift.idNo, pin);
  commit(next);
  return error ?? null;
}

/**
 * Cash a shift took (entry 100): its cash tickets (fare and insurance; a voided one keeps any fare
 * not refunded) and reprint fees at that teller profile while the shift was open.
 */
export function shiftCash(data: Db, shift: TellerShift, until = shift.endedAt ?? new Date().toISOString()): number {
  const inShift = (at: string) => at >= shift.startedAt && at <= until;
  let cash = 0;
  for (const t of data.tickets) {
    for (const r of t.reprints ?? []) if (r.by === shift.teller && inShift(r.at)) cash += r.charge;
    if (t.source !== "Counter" || t.soldBy !== shift.teller || t.staffIdNo !== shift.idNo || t.paymentMethod !== "Cash" || !inShift(t.issuedAt)) continue;
    const insurance = t.insurance ?? 0;
    cash += t.status === "Voided" ? t.fare - (t.refundAmount ?? t.fare) + insurance : t.fare + insurance;
  }
  return Math.round(cash * 100) / 100;
}

/**
 * The person on shift hands over with a blind count of the cash they took (entry 100). The
 * teller never sees the expected cash; the Operator Admin sees both. The profile stays signed in.
 */
export function endShift(cashCounted: number): string | null {
  const current = load();
  const shift = openShift(current);
  if (!shift) return "No shift open.";
  if (!(cashCounted >= 0)) return "Enter the cash you counted.";
  const at = new Date().toISOString();
  const cashExpected = shiftCash(current, shift, at);
  const next = {
    ...current,
    shifts: (current.shifts ?? []).map((x) => (x.id === shift.id ? { ...x, endedAt: at, cashCounted, cashExpected } : x)),
  };
  commit({ ...next, audit: [...next.audit, entry(current, "Shift ended", `${shift.teller}: ${shift.idNo} ${shift.staffName}, counted ${cashCounted.toFixed(2)}`)] });
  return null;
}

/** Tickets a shift sold (not voided). */
export function shiftTickets(data: Db, shift: TellerShift): number {
  return data.tickets.filter(
    (t) => t.soldBy === shift.teller && t.staffIdNo === shift.idNo && t.status !== "Voided" && t.issuedAt >= shift.startedAt && (!shift.endedAt || t.issuedAt <= shift.endedAt),
  ).length;
}

/** The PITX Admin makes a teller profile for an operator, at a booth. */
export function createTellerProfile(companyId: string, counterId: string): string | null {
  const current = load();
  if (current.session?.role !== "PITX Admin") return "Only the PITX Admin makes teller profiles.";
  const company = current.companies.find((c) => c.id === companyId);
  if (!company) return "Pick the bus company.";
  if (!current.counters.some((c) => c.id === counterId)) return "Pick the booth.";
  const names = new Set(companyTellers(current, companyId).map((t) => t.name));
  let n = 1;
  while (names.has(`${company.code} Teller ${n}`)) n++;
  const name = `${company.code} Teller ${n}`;
  const no = freeCounter(current, counterId);
  if (!no) return `All ${boothCounters(current, counterId)} counters at ${current.counters.find((c) => c.id === counterId)?.description} are taken. Close one or add a counter.`;
  const at = new Date().toISOString();
  const profile: TellerAccess = { companyId, name, counterId, counterNo: no, sell: true, refund: true, reprint: true, active: true, createdBy: current.session.name, updatedBy: current.session.name, updatedAt: at };
  commit({
    ...current,
    tellerAccess: [...(current.tellerAccess ?? []), profile],
    audit: [...current.audit, entry(current, "Teller profile made", `${current.counters.find((c) => c.id === counterId)?.description} · Counter ${no} for ${company.code} (${name})`)],
  });
  return null;
}

/** The PITX Admin moves a teller profile to another booth, or closes and reopens it. */
export function savePitxProfile(companyId: string, name: string, change: { counterId?: string; counterNo?: number; closed?: boolean }): string | null {
  const current = load();
  if (current.session?.role !== "PITX Admin") return "Only the PITX Admin changes teller profiles.";
  const profile = companyTellers(current, companyId).find((t) => t.name === name);
  if (!profile) return "Teller profile not found.";
  const at = new Date().toISOString();
  const booth = change.counterId ?? profile.counterId;
  const others = counterNumbers(current);
  const takenBy = (no: number) =>
    [...others].find(([key, n]) => n === no && key !== tellerKey(companyId, name) && allTellers(current).find((t) => tellerKey(t.companyId, t.name) === key)?.counterId === booth);
  let counterNo = change.counterNo ?? profile.counterNo;
  if (booth && (change.counterId || change.closed === false || change.counterNo)) {
    if (change.counterNo) {
      if (change.counterNo > boothCounters(current, booth)) return `That booth only has ${boothCounters(current, booth)} counters.`;
      if (takenBy(change.counterNo)) return `Counter ${change.counterNo} is already in use. Close or move that one first.`;
    } else {
      counterNo = freeCounter(current, booth, tellerKey(companyId, name));
      if (!counterNo) return `All ${boothCounters(current, booth)} counters at that booth are taken. Close one or add a counter.`;
    }
  }
  const record: TellerAccess = { ...profile, ...change, counterNo, updatedBy: current.session.name, updatedAt: at };
  commit({
    ...current,
    tellerAccess: [...(current.tellerAccess ?? []).filter((a) => !(a.companyId === companyId && a.name === name)), record],
    shifts: change.closed ? (current.shifts ?? []).map((x) => (!x.endedAt && x.companyId === companyId && x.teller === name ? { ...x, endedAt: at } : x)) : current.shifts,
    audit: [...current.audit, entry(current, "Teller profile changed", `${name}: ${change.closed === undefined ? "" : change.closed ? "closed" : "reopened"}${change.counterId ? ` booth ${current.counters.find((c) => c.id === change.counterId)?.code}` : ""}${counterNo !== profile.counterNo ? ` counter ${counterNo}` : ""}`)],
  });
  return null;
}

// ---- Counters inside a booth (entry 105) ----
// A booth is one area with a set number of counters (PCs), like a cinema box office. Each
// teller profile sits at one counter: "Ticket Booth 1 · Counter 3". The profile keeps its own
// key (e.g. GNSIS Teller 1) so sales, shifts and reports stay linked. Closed profiles free their counter.

const DEFAULT_COUNTERS = 6;
const counterCache = new WeakMap<Db, Map<string, number>>();
const tellerKey = (companyId: string, name: string) => `${companyId}|${name}`;

/** Every teller profile of every company. */
const allTellersCache = new WeakMap<Db, TellerAccess[]>();
export function allTellers(data: Db): TellerAccess[] {
  const hit = allTellersCache.get(data);
  if (hit) return hit;
  const list = data.companies.flatMap((c) => companyTellers(data, c.id));
  allTellersCache.set(data, list);
  return list;
}

/** A teller profile by name (and company, when given), without scanning every list. */
function findTeller(data: Db, name: string, companyId?: string): TellerAccess | undefined {
  return companyId ? companyTellers(data, companyId).find((x) => x.name === name) : allTellers(data).find((x) => x.name === name);
}

/** Each open profile's counter no. in its booth: the one saved, else the lowest free one. */
export function counterNumbers(data: Db): Map<string, number> {
  const hit = counterCache.get(data);
  if (hit) return hit;
  const out = new Map<string, number>();
  const code = (id: string) => data.companies.find((c) => c.id === id)?.code ?? "";
  const byBooth = new Map<string, TellerAccess[]>();
  for (const t of allTellers(data)) if (!t.closed && t.counterId) byBooth.set(t.counterId, [...(byBooth.get(t.counterId) ?? []), t]);
  for (const list of byBooth.values()) {
    const used = new Set<number>();
    for (const t of list) {
      if (t.counterNo && !used.has(t.counterNo)) {
        used.add(t.counterNo);
        out.set(tellerKey(t.companyId, t.name), t.counterNo);
      }
    }
    let n = 1;
    const rest = list
      .filter((t) => !out.has(tellerKey(t.companyId, t.name)))
      .sort((x, y) => code(x.companyId).localeCompare(code(y.companyId)) || x.name.localeCompare(y.name, undefined, { numeric: true }));
    for (const t of rest) {
      while (used.has(n)) n++;
      used.add(n);
      out.set(tellerKey(t.companyId, t.name), n);
    }
  }
  counterCache.set(data, out);
  return out;
}

/** How many counters a booth has: the PITX Admin's number, else enough for its profiles (at least 6). */
export function boothCounters(data: Db, counterId: string): number {
  const set = data.counters.find((c) => c.id === counterId)?.counterCount;
  if (set) return set;
  const nums = allTellers(data)
    .filter((t) => t.counterId === counterId && !t.closed)
    .map((t) => counterNumbers(data).get(tellerKey(t.companyId, t.name)) ?? 0);
  return Math.max(DEFAULT_COUNTERS, ...nums);
}

/** The lowest free counter at a booth, or 0 when all are taken. `except` is a profile moving within it. */
export function freeCounter(data: Db, counterId: string, except?: string): number {
  const nums = counterNumbers(data);
  const used = new Set(
    allTellers(data)
      .filter((t) => t.counterId === counterId && !t.closed && tellerKey(t.companyId, t.name) !== except)
      .map((t) => nums.get(tellerKey(t.companyId, t.name))),
  );
  const max = boothCounters(data, counterId);
  for (let n = 1; n <= max; n++) if (!used.has(n)) return n;
  return 0;
}

/** A teller profile's counter no., if it has a booth and is open. */
export function counterNoOf(data: Db, companyId: string, name: string): number | undefined {
  return counterNumbers(data).get(tellerKey(companyId, name));
}

/** "Ticket Booth 1 · Counter 3" for a teller profile; its own name when it has no booth or is closed. */
export function tellerLabel(data: Db, name: string | undefined, companyId?: string): string {
  if (!name) return "";
  const t = findTeller(data, name, companyId);
  if (!t?.counterId) return name;
  const no = counterNoOf(data, t.companyId, t.name);
  const booth = data.counters.find((c) => c.id === t.counterId);
  return booth && no ? `${booth.description} · Counter ${no}` : name;
}

/** Short form for tight spots: "TB1 · Counter 3". */
export function tellerShort(data: Db, name: string | undefined, companyId?: string): string {
  if (!name) return "";
  const t = findTeller(data, name, companyId);
  const no = t ? counterNoOf(data, t.companyId, t.name) : undefined;
  const booth = data.counters.find((c) => c.id === t?.counterId);
  return booth && no ? `${booth.code} · Counter ${no}` : name;
}

/** The PITX Admin sets how many counters a booth has. Can't go below a counter in use. */
export function setBoothCounters(counterId: string, count: number): string | null {
  const current = load();
  if (current.session?.role !== "PITX Admin") return "Only the PITX Admin sets booth counters.";
  const booth = current.counters.find((c) => c.id === counterId);
  if (!booth) return "Booth not found.";
  if (!Number.isInteger(count) || count < 1 || count > 50) return "Enter 1 to 50 counters.";
  const nums = counterNumbers(current);
  const highest = Math.max(0, ...allTellers(current).filter((t) => t.counterId === counterId && !t.closed).map((t) => nums.get(tellerKey(t.companyId, t.name)) ?? 0));
  if (count < highest) return `Counter ${highest} is in use. Move or close it first.`;
  commit({
    ...current,
    counters: current.counters.map((c) => (c.id === counterId ? { ...c, counterCount: count } : c)),
    audit: [...current.audit, entry(current, "Booth counters set", `${booth.description}: ${count} counters`)],
  });
  return null;
}

// ---- Timekeeping (entry 107) ----

/** Minutes between clock in and clock out; an open shift counts to now. */
export function shiftMinutes(x: TellerShift, now = Date.now()): number {
  return Math.max(0, Math.round(((x.endedAt ? Date.parse(x.endedAt) : now) - Date.parse(x.startedAt)) / 60000));
}

/** A company's shifts from one date to another, newest first. */
export function companyShifts(data: Db, companyId: string, from: string, to: string): TellerShift[] {
  return (data.shifts ?? [])
    .filter((x) => x.companyId === companyId && x.date >= from && x.date <= to)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

// ---------------------------------------------------------------------------
// Discount IDs (entries 117, 118). A passenger asks for the discount in the app, then shows
// their ID to PITX staff on site. Staff check it in person and set the valid-until date. Only
// then can the account owner book their own seat at the discounted fare online. Companions pay
// the regular fare. No ID number or photo is stored. The booth still gives discounts on showing
// the ID (RA 11314, RA 9994, RA 10754), and the gate checks the ID at boarding.

/** Who checks discount IDs on site: PITX staff. */
const checksIds = (role?: string) => role === "PITX Admin" || role === "PITX Cashier";

/** The signed-in passenger's latest request, if any. */
export function myDiscountId(data: Db): DiscountApplication | undefined {
  const account = data.session?.role === "Passenger" && !data.session.guest ? data.session.name : undefined;
  if (!account) return undefined;
  return (data.discountIds ?? []).filter((a) => a.account === account).at(-1);
}

/** The discount the signed-in passenger may use on a trip on this date: verified and not expired. */
export function verifiedDiscount(data: Db, onDate: string): DiscountApplication | undefined {
  const app = myDiscountId(data);
  return app && app.status === "Verified" && !!app.expiry && app.expiry >= onDate ? app : undefined;
}

const sameName = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/** Online discount rule: one discounted seat, for the verified account owner, under the name on the ID. */
function discountProblem(data: Db, passengers: PassengerInput[], tripDate: string): string | null {
  const discounted = passengers.filter((p) => p.fareType !== "Adult");
  if (discounted.length === 0) return null;
  // Guests book regular fares only (entry 120).
  if (data.session?.guest) return "Guests pay the regular fare. Create an account and verify your ID for discounts, or get the discount at the ticket booth.";
  const app = verifiedDiscount(data, tripDate);
  if (!app) return "Online discounts need your ID checked by PITX on site first. Or get the discount at the ticket booth.";
  if (discounted.length > 1) return "Only the account owner gets the discount online. Companions pay the regular fare.";
  const p = discounted[0];
  if (p.fareType !== app.fareType) return `Your verified ID is for the ${app.fareType} fare.`;
  if (!sameName(p.passengerName, app.fullName)) return `The discounted passenger must be you, as on your ID: ${app.fullName}.`;
  return null;
}

export interface DiscountInput {
  fareType: DiscountType;
  fullName: string;
}

/** A passenger asks for the discount. Replaces an earlier request. Returns the code for staff. */
export function requestDiscountId(input: DiscountInput): { code?: string; error?: string } {
  const current = load();
  const session = current.session;
  if (session?.role !== "Passenger") return { error: "Sign in as a passenger to request." };
  if (session.guest) return { error: "Create an account first. Guests can't get online discounts." };
  const fullName = input.fullName.replace(/\s+/g, " ").trim();
  if (fullName.split(" ").length < 2) return { error: "Enter your full name as on the ID." };
  const taken = new Set((current.discountIds ?? []).map((a) => a.code));
  let code = "";
  do code = `DID-${String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000))}`;
  while (taken.has(code));
  const app: DiscountApplication = {
    id: crypto.randomUUID(),
    account: session.name,
    fareType: input.fareType,
    fullName,
    code,
    submittedAt: new Date().toISOString(),
    status: "Pending",
  };
  const others = (current.discountIds ?? []).filter((a) => a.account !== session.name);
  commit({
    ...current,
    discountIds: [...others, app],
    audit: [...current.audit, entry(current, "Discount ID requested", `${app.fareType}, ${code}`)],
  });
  return { code };
}

/** PITX staff, with the passenger and their ID in front of them, verify or reject. */
export function decideDiscountId(id: string, approve: boolean, input: { expiry?: string; note?: string }, today: string): string | null {
  const current = load();
  if (!checksIds(current.session?.role)) return "Only PITX staff check discount IDs.";
  const app = (current.discountIds ?? []).find((a) => a.id === id);
  if (!app || app.status !== "Pending") return "This request was already decided.";
  const expiry = input.expiry ?? "";
  const note = input.note?.trim() ?? "";
  if (approve && (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || expiry < today)) return "Enter the valid-until date on the ID. It must not have passed.";
  if (!approve && !note) return "Give the reason, so the passenger can fix it.";
  const decided: DiscountApplication = {
    ...app,
    status: approve ? "Verified" : "Rejected",
    expiry: approve ? expiry : undefined,
    decidedAt: new Date().toISOString(),
    decidedBy: current.session?.name,
    note: approve ? undefined : note,
  };
  commit({
    ...current,
    discountIds: (current.discountIds ?? []).map((a) => (a.id === id ? decided : a)),
    audit: [
      ...current.audit,
      entry(current, approve ? "Discount ID verified" : "Discount ID rejected", `${app.code}, ${app.account}, ${app.fareType}${approve ? ` until ${expiry}` : `: ${note}`}`),
    ],
  });
  return null;
}
