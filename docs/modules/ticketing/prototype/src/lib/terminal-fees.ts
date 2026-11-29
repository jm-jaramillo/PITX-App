import { provinceOf } from "./places";
import type { Db, Trip, WalletTopUp } from "./types";

// Terminal Fee Collection (entry 47).
//   1 Dispatch  the exit camera reads the plate of each bus that leaves
//   2 Record    plate, time and bay are logged (TOS in the real system, the trip here)
//   3 Payment   the fee comes out of the operator's wallet at once. The gateway charge
//               (about 2%) is carried by PITX: it may not be passed to the operator.
//   4 Report    dispatch totals match the plate reads
//   5 Audit     each fee is tied to one plate read and one payment
// A fee the wallet can't cover is owed, and is paid from the next top-up, oldest first.

// PITX terminal fee per dispatch, by vehicle type (entry 48).
export const VEHICLE_TYPES = ["Modern Jeep", "Cavite Bus", "Provincial Bus", "City Bus", "PUJ", "Taxi"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];
export const DEFAULT_RATES: Record<VehicleType, number> = {
  "Modern Jeep": 11,
  "Cavite Bus": 20,
  "Provincial Bus": 100,
  "City Bus": 20,
  PUJ: 10,
  Taxi: 10,
};
export const DEFAULT_GATEWAY_PERCENT = 2;
export const FEE_RANGE = [1, 10_000] as const;
export const GATEWAY_PERCENT_RANGE = [0, 10] as const;
export const TOP_UP_RANGE = [100, 500_000] as const;

export function feeRules(db: Db): { rates: Record<VehicleType, number>; percent: number } {
  const saved = db.settings.terminalRates ?? {};
  const rates = { ...DEFAULT_RATES };
  for (const type of VEHICLE_TYPES) if (typeof saved[type] === "number") rates[type] = saved[type];
  return { rates, percent: db.settings.gatewayPercent ?? DEFAULT_GATEWAY_PERCENT };
}

/**
 * The vehicle type of a ticketed trip, from its destination: Cavite is a Cavite bus, Metro
 * Manila a city bus, the rest provincial. Modern jeeps, PUJs and taxis aren't ticketed trips:
 * their dispatches come from the TOS commuter lanes once that feed is connected.
 */
export function vehicleTypeOf(routeDescription: string): VehicleType {
  const province = provinceOf(routeDescription.replace(/^PITX to /, ""));
  if (province === "Cavite") return "Cavite Bus";
  if (province === "Metro Manila") return "City Bus";
  return "Provincial Bus";
}

export interface DispatchFee {
  readId: string; // PR-######: the plate read
  payRef?: string; // TF-######: the wallet payment, once paid
  tripId: string;
  tripNo: string;
  routeId: string;
  companyId: string;
  vehicleType: VehicleType;
  plate: string;
  bodyNo: string;
  bay: string;
  readAt: number;
  fee: number;
  gatewayCharge: number; // PITX's cost, never shown to the operator
  status: "Paid" | "Owed";
  paidAt?: number;
  fundedBy?: string; // The top-up whose money paid it
}

export interface Wallet {
  companyId: string;
  balance: number;
  owed: number;
  topUps: WalletTopUp[];
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const six = (text: string, salt: string) => String(100000 + (hash(text + salt) % 900000));

/** When the exit camera read the bus leaving: 0 to 5 minutes after its departure time. */
export function plateReadAt(trip: Trip): number {
  return Date.parse(`${trip.date}T${trip.time}:00+08:00`) + (hash(trip.id) % 6) * 60_000;
}

/** Manila date (YYYY-MM-DD) of a moment. */
export function manilaDate(ms: number): string {
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Every dispatch up to now with its fee, and each operator's wallet. Trips that left with no
 * unit set have no plate to read, so no fee: they are listed for follow-up instead.
 */
export function terminalFees(db: Db, now: number): { fees: DispatchFee[]; wallets: Map<string, Wallet>; noPlate: Trip[] } {
  const { rates, percent } = feeRules(db);
  const routes = new Map(db.routes.map((r) => [r.id, r]));
  const buses = new Map(db.buses.map((b) => [b.id, b]));
  const byCompany = new Map<string, DispatchFee[]>();
  const noPlate: Trip[] = [];

  for (const trip of db.trips) {
    if (trip.status === "Cancelled") continue;
    const departs = Date.parse(`${trip.date}T${trip.time}:00+08:00`);
    if (trip.status !== "Departed" && departs > now) continue;
    const route = routes.get(trip.routeId);
    if (!route) continue;
    const bus = buses.get(trip.busId);
    if (!bus) {
      noPlate.push(trip);
      continue;
    }
    const readAt = Math.min(plateReadAt(trip), Math.max(now, departs));
    const vehicleType = vehicleTypeOf(route.description);
    const fee = rates[vehicleType];
    const list = byCompany.get(route.companyId) ?? [];
    list.push({
      readId: `PR-${six(trip.id, "read")}`,
      tripId: trip.id,
      tripNo: trip.tripNo,
      routeId: route.id,
      companyId: route.companyId,
      vehicleType,
      plate: bus.plateNo,
      bodyNo: bus.bodyNo ?? "",
      bay: trip.bay,
      readAt,
      fee,
      gatewayCharge: cents((fee * percent) / 100),
      status: "Owed",
    });
    byCompany.set(route.companyId, list);
  }

  const topUpsBy = new Map<string, WalletTopUp[]>();
  for (const t of db.walletTopUps ?? []) {
    topUpsBy.set(t.companyId, [...(topUpsBy.get(t.companyId) ?? []), t]);
  }

  const wallets = new Map<string, Wallet>();
  const fees: DispatchFee[] = [];
  for (const companyId of new Set([...byCompany.keys(), ...topUpsBy.keys()])) {
    const topUps = (topUpsBy.get(companyId) ?? []).slice().sort((a, b) => a.at.localeCompare(b.at));
    const list = (byCompany.get(companyId) ?? []).sort((a, b) => a.readAt - b.readAt);
    // Walk the wallet in time order: top-ups add money, each dispatch takes its fee.
    const events = [
      ...topUps.map((t) => ({ at: Date.parse(t.at), topUp: t, fee: undefined as DispatchFee | undefined })),
      ...list.map((f) => ({ at: f.readAt, topUp: undefined as WalletTopUp | undefined, fee: f })),
    ].sort((a, b) => a.at - b.at || (a.topUp ? -1 : 1));
    let balance = 0;
    let lastRef = "";
    const owed: DispatchFee[] = [];
    const pay = (f: DispatchFee, at: number) => {
      balance = cents(balance - f.fee);
      f.status = "Paid";
      f.paidAt = at;
      f.fundedBy = lastRef;
      f.payRef = `TF-${f.readId.slice(3)}`;
    };
    for (const e of events) {
      if (e.topUp) {
        balance = cents(balance + e.topUp.amount);
        lastRef = e.topUp.ref;
        while (owed.length && balance >= owed[0].fee) pay(owed.shift()!, e.at);
      } else if (e.fee) {
        if (!owed.length && balance >= e.fee.fee) pay(e.fee, e.at);
        else owed.push(e.fee);
      }
    }
    wallets.set(companyId, { companyId, balance, owed: cents(owed.reduce((s, f) => s + f.fee, 0)), topUps });
    fees.push(...list);
  }
  fees.sort((a, b) => b.readAt - a.readAt);
  return { fees, wallets, noPlate };
}
