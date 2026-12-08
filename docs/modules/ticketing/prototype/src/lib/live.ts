import { isOldDemoTicket } from "./demo-sales";
import { todayManila } from "./format";
import { baseCode, SAMPLE_OPERATORS } from "./operator-routes";
import { portalAccessToken, SUPABASE_ANON_KEY, SUPABASE_URL } from "./portal";
import { getLayout } from "./seat-layouts";
import { fareFor } from "./seed";
import { codeOfTripNo, gateOf, routeOfTripNo, tripCode } from "./trip-routes";
import type { Bus, BusType, Company, Db, Route, SeatMark, Town, Trip } from "./types";

// Real PITX data for the demo on the site, read as the portal user through the
// functions the other modules expose (never their tables):
//   tos_trip_feed(date)       approved trips with plate and bay (PITX staff only)
//   tos_vehicle_masterfile()  approved vehicles per operator (PITX staff only)
//   list_seat_trips(date)     approved trips whose bus has a seat map (anyone)
//   get_trip_seats(booking)   seats passengers requested on a trip (anyone)
// Fares and PTU/TIN are not in those modules: they get placeholders. The seat map follows
// the approved vehicle's seat count (seat-layouts.ts). No made-up sales on real trips
// (entry 80): every seat of an approved trip is open to sell. Sales stay in the browser.

const DAYS = 7; // today and the next six days, the same week as the sample data

interface FeedTrip {
  booking_id: string;
  booking_date: string;
  slot: number;
  route: string;
  operator_id: string | null;
  operator_name: string | null;
  trade_name: string | null;
  trip_number: string | null;
  plate_no: string | null;
  bay_name?: string | null;
  capacity?: number | null;
  seats_taken?: number | null;
}

interface FeedVehicle {
  plate_no: string;
  operator_id: string | null;
  operator_name: string | null;
  trade_name: string | null;
  body_number: string | null;
  bus_type: string | null;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T[] | null> {
  const token = portalAccessToken() ?? SUPABASE_ANON_KEY;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    return res.ok ? ((await res.json()) as T[]) : null;
  } catch {
    return null;
  }
}

export interface OperatorLogos {
  byId: Map<string, string>; // Trip Scheduling operator id to a signed URL
  byName: Map<string, string>; // Operator or trade name (upper case) to a signed URL
}

/**
 * Operator logos as Trip Scheduling's dashboard shows them (operator profile photo,
 * operator-docs bucket), for any signed-in portal user (entry 50):
 *   1. operator ids and names from approved bookings (confirmed trips are public to signed-in users)
 *   2. list_operator_logos(ids) gives each one's photo path, nothing else of the profile
 *   3. the storage policy lets signed-in users sign files named logo*
 * PITX staff also read operator_profiles directly, which covers operators with no booking yet.
 * Anything that fails leaves the map short: the company code shows instead.
 */
export async function loadOperatorLogos(): Promise<OperatorLogos> {
  const byId = new Map<string, string>();
  const byName = new Map<string, string>();
  const token = portalAccessToken();
  if (!token) return { byId, byName };
  const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const get = async <T,>(path: string): Promise<T[]> => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers });
      return res.ok ? ((await res.json()) as T[]) : [];
    } catch {
      return [];
    }
  };
  try {
    const since = addDays(todayManila(), -60);
    const [bookings, staffProfiles] = await Promise.all([
      get<{ operator_id: string | null; operator_name: string | null; trade_name: string | null }>(
        `bookings?select=operator_id,operator_name,trade_name&status=eq.approved&booking_date=gte.${since}&limit=5000`,
      ),
      get<{ operator_id: string; logo_path: string | null }>("operator_profiles?select=operator_id,logo_path&logo_path=not.is.null"),
    ]);
    const namesOf = new Map<string, Set<string>>();
    for (const b of bookings) {
      if (!b.operator_id) continue;
      const names = namesOf.get(b.operator_id) ?? new Set<string>();
      for (const n of [b.operator_name, b.trade_name]) if (n?.trim()) names.add(n.trim().toUpperCase());
      namesOf.set(b.operator_id, names);
    }
    const pathOf = new Map(staffProfiles.filter((p) => p.logo_path).map((p) => [p.operator_id, p.logo_path as string]));
    const missing = [...namesOf.keys()].filter((id) => !pathOf.has(id));
    if (missing.length) {
      const rows = (await rpc<{ operator_id: string; logo_path: string | null }>("list_operator_logos", { p_operator_ids: missing })) ?? [];
      for (const r of rows) if (r.logo_path) pathOf.set(r.operator_id, r.logo_path);
    }
    const paths = [...new Set(pathOf.values())];
    if (paths.length === 0) return { byId, byName };
    const signed = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/operator-docs`, {
      method: "POST",
      headers,
      body: JSON.stringify({ paths, expiresIn: 12 * 3600 }),
    });
    if (!signed.ok) return { byId, byName };
    const urls = (await signed.json()) as { path: string; signedURL?: string | null; error?: string | null }[];
    const byPath = new Map(urls.filter((u) => u.signedURL && !u.error).map((u) => [u.path, `${SUPABASE_URL}/storage/v1${u.signedURL}`]));
    for (const [id, path] of pathOf) {
      const url = byPath.get(path);
      if (!url) continue;
      byId.set(id, url);
      for (const name of namesOf.get(id) ?? []) byName.set(name, url);
    }
  } catch {
    // No logos: the company code shows instead.
  }
  return { byId, byName };
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Slots are 15 minutes from midnight, Manila time. */
function slotTime(slot: number): string {
  const minutes = slot * 15;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const plateKey = (plate: string | null | undefined) => (plate ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const slug = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "ROUTE";

const placeholderFare = fareFor;

/** The demo company id for a Trip Scheduling operator (profiles.id). */
export function companyIdForOperator(operatorId: string): string {
  return `op-${operatorId.toLowerCase()}`;
}

interface BookingRow {
  id: string;
  booking_date: string;
  slot: number;
  route: string | null;
  operator_id: string | null;
  operator_name: string | null;
  trade_name: string | null;
  trip_number: string | null;
  plate_no: string | null;
  assigned_bay_id: number | null;
}

/**
 * For a signed-in operator: approved trips for the week (bookings_select lets any signed-in
 * user read approved trips) and its own approved vehicles with their seat count. Null when
 * nothing can be read (signed out, or the tables refuse).
 */
async function operatorFeed(from: string, to: string): Promise<{ trips: FeedTrip[]; vehicles: FeedVehicle[]; capacityOf: Map<string, number> } | null> {
  const token = portalAccessToken();
  if (!token) return null;
  const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` };
  const get = async <T,>(path: string): Promise<T[] | null> => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers });
      return res.ok ? ((await res.json()) as T[]) : null;
    } catch {
      return null;
    }
  };
  const [bookings, bays, vehicles] = await Promise.all([
    get<BookingRow>(
      `bookings?select=id,booking_date,slot,route,operator_id,operator_name,trade_name,trip_number,plate_no,assigned_bay_id` +
        `&status=eq.approved&booking_date=gte.${from}&booking_date=lte.${to}&order=booking_date,slot&limit=5000`,
    ),
    get<{ id: number; name: string | null }>("bays?select=id,name"),
    get<{ plate_no: string | null; operator_id: string | null; trade_name: string | null; body_number: string | null; bus_type: string | null; seating_capacity: number | null }>(
      "vehicles?select=plate_no,operator_id,trade_name,body_number,bus_type,seating_capacity&status=eq.approved",
    ),
  ]);
  if (!bookings) return null;
  const bayName = new Map((bays ?? []).map((b) => [b.id, b.name]));
  const capacityOf = new Map<string, number>();
  for (const v of vehicles ?? []) if (v.plate_no && v.seating_capacity) capacityOf.set(plateKey(v.plate_no), v.seating_capacity);
  return {
    trips: bookings.map((b) => ({
      booking_id: b.id,
      booking_date: b.booking_date,
      slot: b.slot,
      route: b.route ?? "",
      operator_id: b.operator_id,
      operator_name: b.operator_name,
      trade_name: b.trade_name,
      trip_number: b.trip_number,
      plate_no: b.plate_no?.trim() ? b.plate_no : null,
      bay_name: b.assigned_bay_id != null ? (bayName.get(b.assigned_bay_id) ?? null) : null,
    })),
    vehicles: (vehicles ?? [])
      .filter((v) => v.plate_no)
      .map((v) => ({ plate_no: v.plate_no as string, operator_id: v.operator_id, operator_name: null, trade_name: v.trade_name, body_number: v.body_number, bus_type: v.bus_type })),
    capacityOf,
  };
}

export interface LiveResult {
  db: Db;
  trips: number;
  staffFeed: boolean;
}

/**
 * Builds the demo's data from real PITX trips and vehicles. Keeps the demo's own
 * counters, settings and session, and the tickets already sold on those same
 * trips. Returns null when nothing real could be read.
 */
export async function loadLive(base: Db): Promise<LiveResult | null> {
  const today = todayManila();
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(today, i));

  const [feeds, seatTrips, vehicles, logos] = await Promise.all([
    Promise.all(dates.map((d) => rpc<FeedTrip>("tos_trip_feed", { p_date: d }))),
    Promise.all(dates.map((d) => rpc<FeedTrip>("list_seat_trips", { p_date: d }))),
    rpc<FeedVehicle>("tos_vehicle_masterfile"),
    loadOperatorLogos(),
  ]);
  const staffFeed = feeds.some((f) => f && f.length > 0);
  const seatRows = seatTrips.flatMap((r) => r ?? []);
  const capacityOf = new Map(seatRows.map((r) => [r.booking_id, r.capacity ?? null]));
  // Staff see every approved trip. An operator login (genesis.ops) gets nothing from the
  // staff feed, so it reads approved bookings and its own vehicles as Trip Scheduling's
  // own pages do (entry 114): every trip shows, with or without a bus yet.
  const own = staffFeed ? null : await operatorFeed(dates[0], dates[dates.length - 1]);
  const rows: FeedTrip[] = staffFeed
    ? feeds.flatMap((r) => r ?? [])
    : own && own.trips.length
      ? own.trips
      : seatRows.map((r) => ({ ...r, operator_id: null }));
  if (rows.length === 0) return null;

  // Companies: one per operator. Keyed by operator id, or by name when the feed hides it.
  const companies = new Map<string, Company>();
  const usedCodes = new Set<string>();
  const companyFor = (operatorId: string | null, operatorName: string | null, tradeName: string | null): Company => {
    const name = (tradeName || operatorName || "Unknown operator").trim();
    const key = operatorId ?? name.toUpperCase();
    let company = companies.get(key);
    if (!company) {
      const sample = SAMPLE_OPERATORS.find((o) => o.name === name.toUpperCase() || o.name === (operatorName ?? "").toUpperCase());
      const base = sample?.code ?? baseCode(name.toUpperCase());
      let code = base;
      for (let n = 2; usedCodes.has(code); n++) code = `${base}${n}`;
      usedCodes.add(code);
      company = {
        id: operatorId ? companyIdForOperator(operatorId) : `op-${slug(key)}`,
        code,
        name,
        description: operatorName && operatorName !== name ? operatorName : undefined,
        logo:
          (operatorId ? logos.byId.get(operatorId) : undefined) ??
          logos.byName.get(name.toUpperCase()) ??
          (operatorName ? logos.byName.get(operatorName.toUpperCase()) : undefined) ??
          sample?.logo,
        registrationNo: "Not set",
        ptuNo: "Not set",
        tin: "Not set",
        ticketCode: code,
        address: "Not set",
        contactPerson: "Not set",
        mobileNo: "Not set",
        status: "Active",
      };
      companies.set(key, company);
    }
    return company;
  };

  // Bus types: one per company and seat count, plus "seat map not set".
  const busTypes = new Map<string, BusType>();
  const busTypeFor = (company: Company, capacity: number | null | undefined): BusType => {
    const layoutId = capacity && getLayout(String(capacity)) ? String(capacity) : "";
    const id = `bt-${company.id}-${layoutId || "unset"}`;
    let type = busTypes.get(id);
    if (!type) {
      type = {
        id,
        companyId: company.id,
        code: layoutId ? `S${layoutId}` : "UNSET",
        description: layoutId ? `${layoutId} seater` : "Seat count to follow",
        layoutId,
        remark: layoutId ? undefined : "Set the seating capacity in Trip Scheduling, or pick a layout here.",
        status: "Active",
      };
      busTypes.set(id, type);
    }
    return type;
  };

  const buses = new Map<string, Bus>();
  // The vehicle's bus type in Trip Scheduling is the operator's own class name (entry 39).
  const busFor = (
    company: Company,
    plate: string,
    capacity: number | null | undefined,
    body?: string | null,
    busClass?: string | null,
  ): Bus => {
    const key = plateKey(plate);
    const existing = buses.get(key);
    const type = busTypeFor(company, capacity);
    if (existing) {
      if (type.layoutId) existing.busTypeId = type.id; // a trip told us the seat count
      return existing;
    }
    const bus: Bus = {
      id: `bus-${key}`,
      companyId: company.id,
      plateNo: plate,
      bodyNo: body?.trim() || undefined,
      busClass: busClass?.trim() || undefined,
      description: body ? `Body no. ${body}` : "",
      busTypeId: type.id,
      aircon: true,
      charter: "Not Chartered",
      status: "Active",
    };
    buses.set(key, bus);
    return bus;
  };

  // The approved booking names the company first (entry 81): a vehicle registered under
  // another trade name (DNW9008 as "Saulog Transit") no longer renames Genesis.
  for (const r of rows) companyFor(r.operator_id, r.operator_name, r.trade_name);
  for (const v of [...(vehicles ?? []), ...(own?.vehicles ?? [])]) {
    if (v.plate_no) busFor(companyFor(v.operator_id, v.operator_name, v.trade_name), v.plate_no, null, v.body_number, v.bus_type);
  }

  // One route per company and Trip Scheduling destination. The booking's route is the
  // destination ("NAGA CITY"); its trip number starts with the destination's code
  // ("NAG1530"), which becomes the route code. Each destination is also a town, so the
  // POS destination filter works.
  const routes = new Map<string, Route>();
  const towns = new Map<string, Town>();
  const routeFor = (company: Company, text: string, tripNo: string | null): Route => {
    const destination = (text.trim() || routeOfTripNo(tripNo) || "Route not set").toUpperCase();
    const code = codeOfTripNo(tripNo) ?? tripCode(destination) ?? slug(destination);
    const id = `rt-${company.id}-${code}`;
    let route = routes.get(id);
    if (!route) {
      const townId = `town-${code}`;
      if (!towns.has(townId)) {
        towns.set(townId, { id: townId, code, description: destination, provinceId: "prov-NS", status: "Active" });
      }
      const gate = gateOf(destination);
      route = {
        id,
        companyId: company.id,
        operatorRouteId: `${company.code}-${code}`,
        code,
        description: `PITX to ${destination}`,
        denomination: gate,
        provinceId: "prov-NS",
        townId,
        mileage: 0,
        price: placeholderFare(destination),
        message: "Placeholder fare: the real fare is not in Trip Scheduling yet.",
        seatConfirm: true,
        status: "Active",
      };
      routes.set(id, route);
    }
    return route;
  };

  const now = Date.now();
  const trips: Trip[] = rows.map((r) => {
    const company = companyFor(r.operator_id, r.operator_name, r.trade_name);
    const capacity = r.capacity ?? capacityOf.get(r.booking_id) ?? own?.capacityOf.get(plateKey(r.plate_no));
    const bus = r.plate_no ? busFor(company, r.plate_no, capacity) : undefined;
    const time = slotTime(r.slot);
    const departs = Date.parse(`${r.booking_date}T${time}:00+08:00`);
    return {
      id: `live-${r.booking_id}`,
      tripNo: r.trip_number || `BK-${r.booking_id.slice(0, 8).toUpperCase()}`,
      date: r.booking_date,
      time,
      routeId: routeFor(company, r.route, r.trip_number).id,
      busId: bus?.id ?? "",
      bay: r.bay_name ?? "",
      status: departs < now ? "Departed" : "Scheduled",
    };
  });

  // Seats passengers requested through Trip Scheduling are held here too.
  await Promise.all(
    seatRows
      .filter((r) => (r.seats_taken ?? 0) > 0)
      .map(async (r) => {
        const held = (await rpc<{ seat_no: number; state: string }>("get_trip_seats", { p_booking_id: r.booking_id })) ?? [];
        const trip = trips.find((t) => t.id === `live-${r.booking_id}`);
        if (!trip) return;
        const until = new Date(Date.parse(`${trip.date}T${trip.time}:00+08:00`)).toISOString();
        trip.seatMarks = held.map(
          (h): SeatMark => ({ id: `req-${r.booking_id}-${h.seat_no}`, seatNo: h.seat_no, type: "Temporary Block", until }),
        );
      }),
  );

  const tripIds = new Set(trips.map((t) => t.id));
  // Only sales made in this browser stay: no sample tickets on real trips (entry 80).
  const tickets = base.tickets.filter((t) => tripIds.has(t.tripId) && !t.id.startsWith("demo-") && !isOldDemoTicket(t.id));
  const ticketIds = new Set(tickets.map((t) => t.id));
  const db: Db = {
    ...base,
    source: "pitx",
    loadedAt: new Date().toISOString(),
    provinces: [{ id: "prov-NS", code: "NS", description: "Not set", status: "Active" }],
    towns: [...towns.values()].sort((a, b) => a.description.localeCompare(b.description)),
    companies: [...companies.values()].sort((a, b) => a.name.localeCompare(b.name)),
    busTypes: [...busTypes.values()],
    buses: [...buses.values()],
    routes: [...routes.values()],
    trips: trips.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)),
    tickets,
    requests: base.requests.filter((r) => ticketIds.has(r.ticketId)),
    audit: base.audit.filter((a) => (!a.tripId || tripIds.has(a.tripId)) && !(a.ticketId && isOldDemoTicket(a.ticketId))),
  };
  return { db, trips: trips.length, staffFeed };
}
