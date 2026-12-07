"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { InfoTip } from "@/components/info-tip";
import { OpenCounter } from "@/components/open-counter";
import { SeatMap } from "@/components/seat-map";
import { prioritySeats } from "@/lib/seat-layouts";
import { peso, todayManila } from "@/lib/format";
import { addDays } from "@/lib/seed";

// Touch screen labels (entry 101).
const time12 = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const onDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", ...opts });
const dayName = (d: string) => onDay(d, { weekday: "long" });
const shortDate = (d: string) => onDay(d, { weekday: "short", month: "short", day: "numeric" });
import { routeName } from "@/lib/reports";
import { groupHref } from "@/lib/paths";
import {
  computeFare,
  counterOpenedToday,
  findReservation,
  heldByOthers,
  holdSeat,
  issueTickets,
  myHolds,
  releaseSeats,
  scopedTrips,
  seatCapacity,
  sellingBlock,
  sellingClosed,
  tellerBlock,
  takenSeats,
  ticketAvailability,
  tripSeating,
  useDb,
  type PassengerInput,
} from "@/lib/store";
import { FARE_TYPES, PAYMENT_METHODS, type FareType, type PaymentMethod, type Reservation, fareLabel } from "@/lib/types";
import { PageTitle } from "@/components/page-title";

const TIME_RANGES = {
  All: () => true,
  Morning: (hour: number) => hour < 12,
  Afternoon: (hour: number) => hour >= 12 && hour < 18,
  Evening: (hour: number) => hour >= 18,
};

function Pos() {
  const db = useDb();
  const router = useRouter();
  const params = useSearchParams();
  const today = todayManila();
  const reachable = scopedTrips(db);
  const [date, setDate] = useState(() => {
    const fromUrl = reachable.find((t) => t.id === params.get("trip"));
    return fromUrl && fromUrl.date > today ? fromUrl.date : today;
  });
  const [tripId, setTripId] = useState(params.get("trip") ?? "");
  const [passengers, setPassengers] = useState<PassengerInput[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [tendered, setTendered] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [error, setError] = useState<string | null>(null);
  // KPI 11: the transaction starts when the Teller picks the first seat.
  const [startedAt, setStartedAt] = useState<string | undefined>();
  // Destination filter by route (entry 68): full names, not province and town or first letters.
  const [dest, setDest] = useState("");
  // One contact no. and email for the whole booking (entry 68); the invoice goes to that email.
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [timeRange, setTimeRange] = useState<keyof typeof TIME_RANGES>("All");
  // Collecting a cash reservation made online (entry 45).
  const [resRef, setResRef] = useState("");
  const [showRes, setShowRes] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(null);

  const openTrips = reachable
    .filter((t) => t.date === date && !sellingClosed(db, t) && (t.status === "Scheduled" || t.status === "Boarding"))
    .sort((a, b) => a.time.localeCompare(b.time));
  const routeOf = (routeId: string) => db.routes.find((r) => r.id === routeId);
  const destinationOf = (routeId: string) => {
    const route = routeOf(routeId);
    return routeName(route?.description ?? "");
  };
  const openRoutes = [...new Set(openTrips.map((t) => t.routeId))];
  const destinations = openRoutes.map((id) => ({ id, name: destinationOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
  const trips = openTrips
    .filter((t) => !dest || t.routeId === dest)
    .filter((t) => TIME_RANGES[timeRange](Number(t.time.slice(0, 2))));
  const trip = trips.find((t) => t.id === tripId);
  const route = db.routes.find((r) => r.id === trip?.routeId);
  const seating = trip ? tripSeating(db, trip) : null;
  const capacity = trip ? seatCapacity(db, trip) : 0;
  const taken = trip ? takenSeats(db, trip.id) : new Set<number>();
  const block = trip ? sellingBlock(db, trip, today) : null;
  const reservedSeats = new Set(reservation?.passengers.map((p) => p.seatNo) ?? []);
  const held = trip ? new Set([...heldByOthers(db, trip)].filter((n) => !reservedSeats.has(n))) : new Set<number>();
  const holdUntil = trip ? myHolds(db, trip).at(0)?.until : undefined;
  const counterId = db.session?.counterId;
  const insurance = db.settings.insurancePrice;
  const total = route ? passengers.reduce((sum, p) => sum + computeFare(route, p.fareType, counterId) + insurance, 0) : 0;
  const received = Number(tendered);
  const change = tendered && received >= total ? received - total : null;
  const canCharge = Boolean(db.session?.counterId);
  // Rows 1 and 2 are for senior citizens and PWDs (entry 44), same as online.
  const priority = prioritySeats(seating?.layout ?? undefined);

  // Picking a seat holds it for everyone else (other tellers, online buyers) until paid.
  function toggleSeat(seatNo: number) {
    setError(null);
    if (reservation) {
      setError(`These seats are from reservation ${reservation.ref}. Clear the reservation to pick other seats.`);
      return;
    }
    if (passengers.some((p) => p.seatNo === seatNo)) {
      releaseSeats(tripId, [seatNo]);
      setPassengers((current) => current.filter((p) => p.seatNo !== seatNo));
      return;
    }
    const problem = holdSeat(tripId, seatNo);
    if (problem) {
      setError(problem);
      return;
    }
    if (passengers.length === 0) setStartedAt(new Date().toISOString());
    const fareType: FareType = priority.has(seatNo) ? "Senior" : "Adult";
    setPassengers((current) => [...current, { seatNo, passengerName: "", contactNo: "", email: "", fareType, idNo: "" }]);
  }

  /** Loads a cash reservation: its trip, seats and passengers, ready to collect. */
  function loadReservation() {
    const found = findReservation(db, resRef);
    if (!found.reservation) return setError(found.error ?? "Reservation not found.");
    const r = found.reservation;
    const resTrip = db.trips.find((t) => t.id === r.tripId);
    if (tripId) releaseSeats(tripId);
    setDest("");
    setContact(r.passengers.find((p) => p.contactNo)?.contactNo ?? "");
    setEmail(r.passengers.find((p) => p.email)?.email ?? "");
    setTimeRange("All");
    if (resTrip) setDate(resTrip.date);
    setTripId(r.tripId);
    setPassengers(r.passengers.map((p) => ({ ...p })));
    setReservation(r);
    setPaymentMethod("Cash");
    setStartedAt(new Date().toISOString());
    setError(null);
  }

  function changeTrip(next: string) {
    setReservation(null);
    if (tripId) releaseSeats(tripId);
    setTripId(next);
    setPassengers([]);
    setContact("");
    setEmail("");
    setStartedAt(undefined);
    setError(null);
  }

  function editPassenger(seatNo: number, changes: Partial<PassengerInput>) {
    setPassengers((current) => current.map((p) => (p.seatNo === seatNo ? { ...p, ...changes } : p)));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = issueTickets(
      { tripId, passengers: passengers.map((p) => ({ ...p, contactNo: contact.trim(), email: email.trim() })), paymentMethod, tendered: received, paymentRef, startedAt, reservationId: reservation?.id },
      today,
    );
    if (result.error) {
      setError(result.error);
      return;
    }
    router.push(groupHref(result.tickets![0].groupId!));
  }

  return (
    <div className="space-y-4">
      <PageTitle>Onsite Ticketing</PageTitle>
      {/* Set by the Operator Admin in Teller Access (entry 70). */}
      {tellerBlock(db, "sell") && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {tellerBlock(db, "sell")} Ask your Operator Admin.
        </p>
      )}
      {!canCharge && (
        <p>
          <InfoTip label="No counter" note="Sign in with a counter (ticket booth) to sell tickets." />
        </p>
      )}
      {canCharge && !counterOpenedToday(db, today) ? (
        <OpenCounter today={today} />
      ) : (
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-4">
          {/* Touch screen (entry 101): days and trips are big buttons, not a dropdown. */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-end gap-2" role="group" aria-label="Day">
              {[0, 1, 2].map((n) => {
                const d = addDays(today, n);
                const on = date === d;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setDate(d);
                      changeTrip("");
                    }}
                    className={`min-w-28 rounded-xl border-2 px-4 py-2.5 text-left ${on ? "border-brand bg-brand text-white" : "border-slate-200 bg-white"}`}
                  >
                    <span className="block text-base font-bold">{n === 0 ? "Today" : n === 1 ? "Tomorrow" : dayName(d)}</span>
                    <span className={`block text-xs ${on ? "text-white/80" : "text-slate-500"}`}>{shortDate(d)}</span>
                  </button>
                );
              })}
              <label className="min-w-40">
                Other date
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value || today);
                    changeTrip("");
                  }}
                />
              </label>
            </div>
            {trip && (
              <p className="flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700 sm:col-span-3">
                {(() => {
                  const bus = db.buses.find((b) => b.id === trip.busId);
                  return bus ? (
                    <>
                      <span>
                        Bus no. <b>{bus.bodyNo || "-"}</b>
                      </span>
                      <span>
                        Plate <b>{bus.plateNo}</b>
                      </span>
                      {bus.busClass && <span>{bus.busClass}</span>}
                      <span>{capacity} seats</span>
                      <span>{trip.bay || "Bay to follow"}</span>
                      <span>Trip {trip.tripNo}</span>
                    </>
                  ) : (
                    <span>Bus not set yet. The operator sets the unit in Trip Scheduling.</span>
                  );
                })()}
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Destination">
              <span className="mr-1 text-xs font-semibold text-slate-600">Destination</span>
              {[{ id: "", name: "All" }, ...destinations].map((d) => (
                <button
                  key={d.id || "all"}
                  type="button"
                  aria-pressed={dest === d.id}
                  onClick={() => setDest(d.id)}
                  className={`rounded-full border-2 px-4 py-2 text-base ${dest === d.id ? "border-brand bg-brand font-semibold text-white" : "border-slate-200 bg-white"}`}
                >
                  {d.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Time of day">
              <span className="mr-1 text-xs font-semibold text-slate-600">Time</span>
              {(Object.keys(TIME_RANGES) as (keyof typeof TIME_RANGES)[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  aria-pressed={timeRange === range}
                  onClick={() => setTimeRange(range)}
                  className={`rounded-full border-2 px-4 py-2 text-base ${timeRange === range ? "border-brand bg-brand font-semibold text-white" : "border-slate-200 bg-white"}`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">Trip · tap one</h2>
            {trips.length === 0 ? (
              <p className="text-sm text-slate-500">No upcoming trips for your company on this date.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" role="group" aria-label="Trip">
                {trips.map((t) => {
                  const on = trip?.id === t.id;
                  const a = t.busId ? ticketAvailability(db, t) : null;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => changeTrip(on ? "" : t.id)}
                      className={`rounded-xl border-2 p-3 text-left transition ${on ? "border-brand bg-brand text-white shadow" : "border-slate-200 bg-white hover:border-brand"}`}
                    >
                      <span className="block text-2xl font-bold tabular-nums leading-tight">{time12(t.time)}</span>
                      <span className="block truncate text-sm font-semibold">{destinationOf(t.routeId)}</span>
                      <span className={`block text-xs ${on ? "text-white/80" : a && a.status !== "Available" ? "font-semibold text-amber-700" : "text-slate-500"}`}>
                        {a ? `${a.left} seats left${a.status === "Available" ? "" : ` · ${a.status}`}` : "Seat plan not set"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {block && (
            <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
              {block}
            </p>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold">
              Seat map {trip && trip.busId ? `· ${capacity - taken.size} of ${capacity} open` : ""} · pick one or more
              seats
            </h2>
            {seating?.layout ? (
              <SeatMap
                touch
                layout={seating.layout}
                taken={taken}
                blocked={seating.blocked}
                held={held}
                priority={priority}
                selected={passengers.map((p) => p.seatNo)}
                onSelect={toggleSeat}
              />
            ) : (
              <p className="text-sm text-slate-500">
                {trip ? "The seat map appears once the operator sets the unit in Trip Scheduling." : "Select a trip to see its seats."}
              </p>
            )}
          </div>

          {/* New cash reservations stopped in entry 81. The lookup for older ones is hidden until asked for (entry 92). */}
          {!showRes && !reservation ? (
            <button
              type="button"
              onClick={() => setShowRes(true)}
              className="self-start text-xs font-semibold text-slate-500 underline hover:text-brand"
            >
              Collect an old cash reservation
            </button>
          ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              loadReservation();
            }}
            className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-4"
          >
            {reservation ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  Collecting cash reservation <b>{reservation.ref}</b> for {reservation.bookedBy}, seat{" "}
                  {reservation.passengers.map((p) => p.seatNo).join(", ")}. Check the IDs, then take the cash.
                </span>
                <button
                  type="button"
                  onClick={() => changeTrip("")}
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                >
                  Clear
                </button>
              </div>
            ) : (
              <>
                <label className="min-w-48 flex-1">
                  Cash reservation no. (paid at the booth)
                  <input value={resRef} placeholder="e.g. JAM-261201-TUG0530-01" onChange={(e) => setResRef(e.target.value)} />
                </label>
                <button type="submit" className="rounded border border-brand px-3 py-2 text-sm font-semibold text-brand">
                  Find
                </button>
                <button type="button" onClick={() => setShowRes(false)} className="px-2 py-2 text-sm text-slate-500 hover:text-slate-800">
                  Hide
                </button>
              </>
            )}
          </form>
          )}
        </div>

        <form noValidate onSubmit={submit} className="h-fit space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          {passengers.length === 0 && <p className="text-sm text-slate-500">Select a seat to start.</p>}
          {passengers.length > 0 && holdUntil && (
            <p className="text-xs text-slate-600">
              Seats held for you until {new Date(holdUntil).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" })}.
              Nobody else can pick them until then.
            </p>
          )}
          {passengers.length > 0 && (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <label>
                  Contact no. (optional)
                  <input inputMode="tel" value={contact} onChange={(e) => setContact(e.target.value)} />
                </label>
                <label>
                  Email for the invoice (optional)
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
              </div>
              <div className="rounded border border-slate-200">
                <div className="grid grid-cols-[3rem_1fr_6.5rem_5rem] gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span>Seat</span>
                  <span>Passenger name</span>
                  <span>Fare type</span>
                  <span className="text-right">Fare</span>
                </div>
                {passengers.map((p) => (
                  <div key={p.seatNo} className="border-b border-slate-100 px-2 py-1.5 last:border-b-0">
                    <div className="grid grid-cols-[3rem_1fr_6.5rem_5rem] items-center gap-2">
                      <span className="text-sm font-bold" title={priority.has(p.seatNo) ? "Priority seating (senior / PWD)" : undefined}>
                        {p.seatNo}
                        {priority.has(p.seatNo) ? <span className="ml-0.5 text-violet-700">★</span> : null}
                      </span>
                      <input
                        aria-label={`Seat ${p.seatNo} passenger name`}
                        className="!py-1.5"
                        value={p.passengerName}
                        onChange={(e) => editPassenger(p.seatNo, { passengerName: e.target.value })}
                      />
                      <select
                        aria-label={`Seat ${p.seatNo} fare type`}
                        className="!py-1.5"
                        value={p.fareType}
                        onChange={(e) => editPassenger(p.seatNo, { fareType: e.target.value as FareType })}
                      >
                        {FARE_TYPES.filter((ft) => !priority.has(p.seatNo) || ft === "Senior" || ft === "PWD").map((ft) => (
                          <option key={ft} value={ft}>
                            {fareLabel(ft)}
                          </option>
                        ))}
                      </select>
                      <span className="text-right text-sm tabular-nums">{route ? peso(computeFare(route, p.fareType, counterId)) : ""}</span>
                    </div>
                    {p.fareType !== "Adult" && (
                      <div className="mt-1 grid grid-cols-[3rem_1fr] gap-2">
                        <span />
                        <input
                          aria-label={`Seat ${p.seatNo} ${p.fareType} ID no.`}
                          placeholder={`${p.fareType} ID no.`}
                          className="!py-1.5"
                          value={p.idNo}
                          onChange={(e) => editPassenger(p.seatNo, { idNo: e.target.value })}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {passengers.some((p) => priority.has(p.seatNo)) && <p className="text-[11px] text-slate-500">★ Priority seating (senior / PWD)</p>}
            </>
          )}
          <label>
            Payment
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {paymentMethod === "Cash" ? (
            <div className="space-y-2">
              <label>
                Cash received
                <input type="number" inputMode="decimal" min={0} step="any" value={tendered} onChange={(e) => setTendered(e.target.value)} />
              </label>
              {/* Tap the bill the passenger hands over (entry 101). */}
              <div className="grid grid-cols-4 gap-2" role="group" aria-label="Quick cash">
                {[
                  { label: "Exact", value: total },
                  ...[100, 500, 1000].map((v) => ({ label: peso(v).replace(".00", ""), value: v })),
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    disabled={!total}
                    onClick={() => setTendered(String(q.label === "Exact" ? q.value : Math.max(q.value, Math.ceil(total / q.value) * q.value)))}
                    className="rounded-xl border-2 border-slate-200 bg-white py-3 text-base font-semibold hover:border-brand disabled:opacity-40"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <label>
              {paymentMethod} reference no.
              <input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
            </label>
          )}
          <div className="space-y-1 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between">
              <span>
                {passengers.length} ticket{passengers.length === 1 ? "" : "s"}
                {insurance > 0 && passengers.length > 0 ? `, including ${peso(insurance)} insurance each` : ""}
              </span>
              <span className="text-lg font-semibold">{peso(total)}</span>
            </div>
            {paymentMethod === "Cash" && change !== null && (
              <div className="flex justify-between font-semibold text-green-800">
                <span>Change</span>
                <span>{peso(change)}</span>
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            disabled={!trip || passengers.length === 0 || Boolean(block) || !canCharge}
            className="w-full rounded-xl bg-accent py-4 text-lg font-semibold text-white hover:bg-accent-dark disabled:opacity-40"
          >
            Record payment and reserve {passengers.length > 1 ? `${passengers.length} seats` : "seat"}
          </button>
        </form>
      </div>
      )}
    </div>
  );
}

export default function PosPage() {
  return (
    <Suspense>
      <Pos />
    </Suspense>
  );
}
