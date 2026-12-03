// In-app trip alerts for passengers (entry 57). No SMS: the passenger sees them on Book a Trip.
// A ticket or cash reservation keeps the bay and time it was sold with (bookedBay, bookedTime).
// When Trip Scheduling moves the bay or time, or the trip is cancelled, an alert shows until
// the passenger dismisses it. Older tickets without the snapshot only get the cancellation alert.
import type { Db, Trip } from "./types";

export interface TripAlert {
  id: string; // ticket or reservation id + what changed + new value, so a second change alerts again
  tripId: string;
  tripNo: string;
  date: string;
  kind: "Cancelled" | "Time" | "Bay";
  text: string;
}

const SEEN_KEY = "pitx-trip-alerts-seen";

function time12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return hhmm;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function day(date: string): string {
  const ms = Date.parse(`${date}T12:00:00+08:00`);
  return Number.isNaN(ms) ? date : new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" }).format(ms);
}

function alertsFor(key: string, trip: Trip, bookedBay: string | undefined, bookedTime: string | undefined): TripAlert[] {
  const base = { tripId: trip.id, tripNo: trip.tripNo, date: trip.date };
  if (trip.status === "Cancelled") {
    return [{ ...base, id: `${key}|Cancelled`, kind: "Cancelled", text: `Trip ${trip.tripNo} on ${day(trip.date)} is cancelled. Ask the operator's booth about a refund or a new trip.` }];
  }
  if (trip.status === "Departed") return [];
  const out: TripAlert[] = [];
  if (bookedTime && trip.time !== bookedTime) {
    out.push({ ...base, id: `${key}|Time|${trip.time}`, kind: "Time", text: `Trip ${trip.tripNo} on ${day(trip.date)} now leaves at ${time12(trip.time)} (was ${time12(bookedTime)}).` });
  }
  if (bookedBay !== undefined && (trip.bay || "") !== bookedBay) {
    out.push({
      ...base,
      id: `${key}|Bay|${trip.bay}`,
      kind: "Bay",
      text: trip.bay
        ? `Trip ${trip.tripNo} on ${day(trip.date)} now boards at ${trip.bay}${bookedBay ? ` (was ${bookedBay})` : ""}.`
        : `Trip ${trip.tripNo} on ${day(trip.date)}: the bay is being changed. Check the PITX departure screens.`,
    });
  }
  return out;
}

/** Alerts for the signed-in passenger's tickets and open cash reservations, newest trip first. */
export function tripAlerts(db: Db, now = Date.now()): TripAlert[] {
  const name = db.session?.name;
  if (!name) return [];
  const tripOf = (id: string) => db.trips.find((t) => t.id === id);
  // One alert per trip, even with several seats or a ticket plus a reservation on it. Use a
  // booking that kept its bay and time when there is one: an older ticket without them must not
  // hide another booking's change on the same trip (entry 76).
  const pick = new Map<string, { bay?: string; time?: string }>();
  const offer = (tripId: string, bay: string | undefined, time: string | undefined) => {
    const had = pick.get(tripId);
    const snap = bay !== undefined || !!time;
    if (!had || (snap && had.bay === undefined && !had.time)) pick.set(tripId, { bay, time });
  };
  for (const t of db.tickets) {
    if (t.bookedBy === name && t.status === "Ticketed") offer(t.tripId, t.bookedBay, t.bookedTime);
  }
  for (const r of db.reservations ?? []) {
    if (r.bookedBy === name && r.status === "Open" && Date.parse(r.payBy) >= now) offer(r.tripId, r.bookedBay, r.bookedTime);
  }
  const out: TripAlert[] = [];
  for (const [tripId, b] of pick) {
    const trip = tripOf(tripId);
    if (trip) out.push(...alertsFor(`trip:${trip.id}`, trip, b.bay, b.time));
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Dismissed alert ids, kept in this browser only. */
export function seenAlerts(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function dismissAlert(id: string): void {
  try {
    const seen = seenAlerts();
    seen.add(id);
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200)));
  } catch {
    // Storage blocked: the alert shows again next visit.
  }
}
