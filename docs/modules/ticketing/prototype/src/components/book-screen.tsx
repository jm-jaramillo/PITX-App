"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { dismissAlert, seenAlerts, tripAlerts } from "@/lib/trip-alerts";
import {
  accountById,
  accountName,
  GUEST_PASS,
  showMobile,
  useAccounts,
} from "@/lib/accounts";
import { BusSeatPlan, seatSide } from "@/components/bus-seat-plan";
import { GUEST_NOTICE } from "@/components/passenger-account";
import { useIsPhone } from "@/lib/use-phone";
import { getLayout } from "@/lib/seat-layouts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CompanyLogo, CompanyMark } from "@/components/company-logo";
import { BusIcon, CalendarIcon, PassengerIcon, PinIcon } from "@/components/icons";
import { PageTitle } from "@/components/page-title";
import { InfoTip } from "@/components/info-tip";
import { peso, properCase, seatLabel, todayManila } from "@/lib/format";
import { groupHref, ticketHref } from "@/lib/paths";
import { provinceOf, regionOf, REGIONS, type Region } from "@/lib/places";
import { boothServes, floorShort } from "@/lib/booths";
import {
  bookOnline,
  cancelBooking,
  cancelReservation,
  reservationState,
  reserveBlock,
  reserveOnline,
  reservePayBy,
  computeFare,
  BASE_SEATS,
  heldByOthers,
  holdSeat,
  myHolds,
  passengerCancelPlan,
  releaseSeats,
  sellingBlock,
  sellingClosed,
  seatCapacity,
  takenSeats,
  ticketAvailability,
  tripCompanyId,
  tripSeating,
  useDb,
  verifiedDiscount,
  type PassengerInput,
} from "@/lib/store";
import { paymentLabel, type Db, type FareType, type Reservation, type Trip } from "@/lib/types";

// The passenger's own booking, laid out like buying a cinema ticket:
//   1 Route: where to and when      2 Trip: the departure (like a screening time)
//   3 Seats: on the bus seat plan   4 Passengers: names and discounts
//   5 Payment: QR Ph (entry 121, card by EMV coming soon), then the e-ticket. No cash online (entry 81): a passenger
//     who wants to pay cash buys at the booth. Cash reservations made before still show.
// Entry 43: a month calendar for the date, passenger types picked first (rows 1 and 2 are
// for senior citizens and PWDs only), no "from" prices or cheapest sort (fares are the same
// across operators), names in proper case, and cash payment.
// Seats picked in step 3 are held for the passenger until they pay (System Parameters,
// seat hold minutes), so nobody else can take them meanwhile.

const STEPS = ["Route", "Trip", "Seats", "Passengers", "Payment"] as const;
/** Steps shown in the bar. Seats is back online (entry 120); it was skipped in entry 115. */
const SHOWN_STEPS = [0, 1, 2, 3, 4];
const DAYS_AHEAD = 31; // book up to a month ahead
// How many seats one booking can take (demo cap, like the bus lines' online booking limits).
const MAX_SEATS = 10;
const SORTS = ["Earliest", "Most seats"] as const;
type Sort = (typeof SORTS)[number];

// Online payment (entry 121): one generic QR Ph, no named e-wallets. Cards (EMV) come later.
// QR Ph is stored as "E-Wallet" so older demo tickets and reports still add up. Shown as "QR Ph".
type Wallet = "QRPh" | "Card" | "Cash";
const WALLETS: { id: Wallet; label: string; note: string; soon?: boolean }[] = [
  { id: "QRPh", label: "QR Ph", note: "Scan with any bank or e-wallet app that supports QR Ph" },
  { id: "Card", label: "Debit or credit card (EMV)", note: "Coming soon", soon: true },
];

const FARE_INFO: Record<FareType, { label: string; note: string; idLabel?: string; law?: string }> = {
  Adult: { label: "Regular", note: "Full fare" },
  Student: { label: "Student", note: "School ID", idLabel: "School ID no.", law: "RA 11314" },
  Senior: { label: "Senior citizen", note: "Senior or OSCA ID", idLabel: "Senior citizen or OSCA ID no.", law: "RA 9994" },
  PWD: { label: "PWD", note: "PWD ID", idLabel: "PWD ID no.", law: "RA 10754" },
};

const TIMES = ["Any time", "Morning", "Afternoon", "Evening"] as const;
type TimeOfDay = (typeof TIMES)[number];
const timeOfDay = (time: string): TimeOfDay => {
  const hour = Number(time.slice(0, 2));
  return hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
};

const placeOf = (description = "") => properCase(description.replace(/^PITX to /, ""));


function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00+08:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(d);
}

function dayLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", ...options }).format(new Date(`${date}T12:00:00+08:00`));
}

function time12(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const JUST_RESERVED = "pitx-just-reserved";

/** Trips a passenger can still book on a date: confirmed and selling hasn't closed (entry 115: bus may follow). */
function openTrips(db: Db, date: string): Trip[] {
  return db.trips
    .filter((t) => t.date === date && !t.stopSelling && !sellingClosed(db, t) && (t.status === "Scheduled" || t.status === "Boarding"))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Book a Trip and My trips: one screen, two pages in the menu (entry 85). */
export function BookScreen({ mode }: { mode: "book" | "mine" }) {
  const db = useDb();
  const router = useRouter();
  const today = todayManila();
  const tab = mode;
  const [step, setStep] = useState(0);
  // Opens on the first day with trips still open (entry 54): late at night today may have none left.
  const [date, setDate] = useState(() => {
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const day = addDays(today, i);
      if (openTrips(db, day).length) return day;
    }
    return today;
  });
  const [search, setSearch] = useState("");
  // Bus company filter beside the destination search (entry 82). "" = all companies.
  const [company, setCompany] = useState("");
  const [destination, setDestination] = useState("");
  const [province, setProvince] = useState("");
  const [region, setRegion] = useState<Region | "All">("All");
  const [when, setWhen] = useState<TimeOfDay>("Any time");
  const [operator, setOperator] = useState("");
  const [busClass, setBusClass] = useState("");
  const [sort, setSort] = useState<Sort>("Earliest");
  // One passenger count (entry 121). The discount comes from the verified Discount ID only.
  const [count, setCount] = useState(1);
  // A guest (entry 120) books without an account: regular fares only, details typed each time.
  const guest = !!db.session?.guest;
  // Who's travelling (entry 120): the account holder picks "me" (passenger 1, their own name)
  // or "others" (not on the booking, no owner discount). No default.
  const [travel, setTravel] = useState<"" | "me" | "others">("");
  // Online discounts: the verified account owner only, one seat (entry 117), and only when travelling.
  const owned = guest ? undefined : verifiedDiscount(db, date);
  // Passenger 1's fare when the verified holder travels (entry 121). Everyone else pays regular.
  const myFare: FareType = travel === "me" && owned ? owned.fareType : "Adult";
  const [tripId, setTripId] = useState("");
  // Seats picked on the seat map, in the order picked (entry 120). Passenger 1 gets the first.
  const [picked, setPicked] = useState<number[]>([]);
  const [passengers, setPassengers] = useState<PassengerInput[]>([]);
  // Contact details from the passenger's last booking, like a saved profile.
  // The passenger's account fills these in first (entry 119), then the last booking.
  const account = useAccounts().find((a) => a.id === db.session?.passengerId);
  const [contact, setContact] = useState(() => {
    // A guest starts blank: other guests on this browser share the "Guest" name (entry 120).
    if (db.session?.guest) return { mobile: "", email: "", address: "" };
    const last = db.tickets.filter((t) => t.bookedBy === db.session?.name && t.contactNo).at(-1);
    const me = accountById(db.session?.passengerId);
    if (me) return { mobile: me.mobile, email: me.email, address: last?.address ?? "" };
    const email = last?.email ?? "";
    // Shown after the +63 prefix (entry 54): "0917..." becomes "917...".
    return { mobile: nationalMobile(last?.contactNo ?? ""), email, address: last?.address ?? "" };
  });
  // Names split like an ID (entry 54): first, middle, last per seat.
  const [names, setNames] = useState<Record<number, Name>>({});
  // Search bar pickers (entry 54): the calendar or the passenger counts, opened under the bar.
  const [panel, setPanel] = useState<"" | "date" | "pax" | "to" | "filters">("");
  // Phone view (entry 122): the search rows open sheets, passengers fold into cards.
  const phone = useIsPhone();
  const [openSeat, setOpenSeat] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  // Booking steps on a phone: the step header and total bar replace the top bar and tabs (globals.css).
  useEffect(() => {
    const on = mode === "book" && step >= 1;
    document.documentElement.toggleAttribute("data-pax-booking", on);
    return () => document.documentElement.removeAttribute("data-pax-booking");
  }, [mode, step]);
  // The date strip keeps the picked day in view.
  useEffect(() => {
    stripRef.current?.querySelector("[data-on]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [date, step, phone]);
  const [searchNote, setSearchNote] = useState("");
  // The cash reservation just made: shown on top of My trips with its reference (entry 55).
  // Kept for the trip after the move to My trips (entry 85).
  const [justReserved, setJustReserved] = useState(() => {
    try {
      return (typeof window !== "undefined" && sessionStorage.getItem(JUST_RESERVED)) || "";
    } catch {
      return "";
    }
  });
  // Dismissed trip alerts, this browser only (entry 57). No localStorage on the server.
  const [seen, setSeen] = useState<Set<string>>(() => (typeof window === "undefined" ? new Set() : seenAlerts()));
  const [wallet, setWallet] = useState<Wallet>("QRPh");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // The hold countdown ticks every second.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Leaving the page lets go of seats picked but not paid for.
  const heldTrip = useRef("");
  useEffect(() => {
    heldTrip.current = tripId;
  }, [tripId]);
  useEffect(() => () => {
    if (heldTrip.current) releaseSeats(heldTrip.current);
  }, []);

  const routeOf = (id: string) => db.routes.find((r) => r.id === id);
  const companyOf = (t: Trip) => db.companies.find((c) => c.id === tripCompanyId(db, t));
  const busOf = (t: Trip) => db.buses.find((b) => b.id === t.busId);
  const busTypeOf = (t: Trip) => db.busTypes.find((b) => b.id === busOf(t)?.busTypeId);
  // The operator's own class name (entry 39), else the bus type.
  const classOf = (t: Trip) => busOf(t)?.busClass ?? busTypeOf(t)?.description ?? "";

  const byCompany = (t: Trip) => !company || tripCompanyId(db, t) === company;
  const allDayTrips = openTrips(db, date);
  // The date's trips, of the picked bus company only (entry 82).
  const dayTrips = allDayTrips.filter(byCompany);
  const placeOfTrip = (t: Trip) => placeOf(routeOf(t.routeId)?.description);
  const windowDays = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
  const windowTrips = windowDays.flatMap((d) => openTrips(db, d));
  // Every place with an open trip in the booking window, for the calendar filter (entry 55).
  const allPlaces = [...new Set(windowTrips.map(placeOfTrip))].filter(Boolean);
  /** The town typed in To: in full, or the only town that matches (entry 83). */
  const placeFor = (text: string) => {
    const q = text.trim().toLowerCase();
    if (!q) return "";
    const exact = allPlaces.find((p) => p.toLowerCase() === q);
    const some = allPlaces.filter((p) => p.toLowerCase().includes(q));
    return exact ?? (some.length === 1 ? some[0] : "");
  };
  // A town typed in To: the calendar shows only its trip days, the company list only its operators.
  const routePlace = placeFor(search);
  const serves = (t: Trip, place: string, co: string) => (!place || placeOfTrip(t) === place) && (!co || tripCompanyId(db, t) === co);
  const tripsOnDay = (d: string, place: string, co: string) => openTrips(db, d).filter((t) => serves(t, place, co)).length;
  /** Keeps the date on a day with a trip for the town and company picked (entry 83). */
  function keepTripDay(place: string, co: string) {
    if (!(place || co) || tripsOnDay(date, place, co)) return;
    const next = windowDays.find((d) => tripsOnDay(d, place, co));
    if (next) setDate(next);
  }
  // Bus companies with an open trip in the booking window, to the town typed if any (entries 82, 83).
  const companies = [...new Set(windowTrips.filter((t) => serves(t, routePlace, "")).map((t) => tripCompanyId(db, t) ?? ""))]
    .map((id) => db.companies.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))
    .sort((a, b) => properCase(a.name).localeCompare(properCase(b.name)));
  const companyName = properCase(db.companies.find((c) => c.id === company)?.name);

  // Step 1: destinations open on the date. No "from" fare: fares are the same across operators.
  const places = [...new Set(dayTrips.map((t) => placeOf(routeOf(t.routeId)?.description)))]
    .filter(Boolean)
    .map((place) => {
      const trips = dayTrips.filter((t) => placeOf(routeOf(t.routeId)?.description) === place);
      return {
        place,
        trips: trips.length,
        operators: new Set(trips.map((t) => tripCompanyId(db, t))).size,
        first: trips[0].time,
        province: provinceOf(place),
      };
    })
    .sort((a, b) => a.place.localeCompare(b.place));
  // Provinces first, grouped by region, so the passenger isn't faced with every town at once.
  const provinces = [...new Set(places.map((p) => p.province))]
    .map((name) => {
      const inside = places.filter((p) => p.province === name);
      return {
        name,
        region: regionOf(name),
        places: inside,
        trips: inside.reduce((sum, p) => sum + p.trips, 0),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const regions = REGIONS.filter((r) => provinces.some((p) => p.region === r));
  const query = search.trim().toLowerCase();
  const found = query
    ? places.filter((p) => p.place.toLowerCase().includes(query) || p.province.toLowerCase().includes(query))
    : [];
  const openProvince = provinces.find((p) => p.name === province);
  // Shortcuts above the provinces: where this passenger went before, then the busiest routes.
  const recent = [
    ...new Set(
      db.tickets
        .filter((t) => !guest && t.bookedBy === db.session?.name && t.source === "Online")
        .reverse()
        .map((t) => placeOf(routeOf(db.trips.find((x) => x.id === t.tripId)?.routeId ?? "")?.description)),
    ),
  ]
    .map((name) => places.find((p) => p.place === name))
    .filter((p): p is PlaceCard => Boolean(p))
    .slice(0, 4);

  // Step 2: departures to the destination.
  const toPlace = dayTrips.filter((t) => placeOf(routeOf(t.routeId)?.description) === destination);
  const operators = [...new Set(toPlace.map((t) => tripCompanyId(db, t) ?? ""))];
  const classes = [...new Set(toPlace.map(classOf))].filter(Boolean).sort();
  const departures = toPlace
    .filter(
      (t) =>
        (when === "Any time" || timeOfDay(t.time) === when) &&
        (!operator || tripCompanyId(db, t) === operator) &&
        (!busClass || classOf(t) === busClass),
    )
    .sort((a, b) =>
      sort === "Most seats"
          ? ticketAvailability(db, b).left - ticketAvailability(db, a).left || a.time.localeCompare(b.time)
          : a.time.localeCompare(b.time),
    );

  const trip = db.trips.find((t) => t.id === tripId);
  const route = trip ? routeOf(trip.routeId) : undefined;
  const block = trip ? sellingBlock(db, trip, today) : null;
  const holdUntil = trip ? myHolds(db, trip).at(0)?.until : undefined;
  // Cash is a reservation paid to the teller at the booth (entries 44 and 45).
  const boothText = trip ? boothsFor(db, trip) : "the ticket booths";
  const reserveProblem = trip ? reserveBlock(db, trip, now) : null;
  const payByText = trip ? clockText(reservePayBy(db, trip, now)) : "";
  const secondsLeft = holdUntil ? Math.max(0, Math.floor((Date.parse(holdUntil) - now) / 1000)) : 0;
  const holdExpired = picked.length > 0 && step >= 2 && !holdUntil;
  // The seat map: the bus's own, or the 36-seat plan until the plate is set (entries 115 and 120).
  const seating = trip ? tripSeating(db, trip) : null;
  const seatPlan = seating?.layout ?? getLayout(String(BASE_SEATS));
  const seatList = picked.slice().sort((a, b) => a - b);
  // The holder picked who's travelling (entry 120). Guests and staff don't have to.
  const needsTravel = !guest && !!account && !travel;

  const insurance = db.settings.insurancePrice;
  const regular = route ? computeFare(route, "Adult") : 0;
  const fareOf = (p: PassengerInput) => (route ? computeFare(route, p.fareType) : 0);
  const fares = passengers.reduce((sum, p) => sum + fareOf(p), 0);
  const savings = passengers.length * regular - fares;
  const total = fares + passengers.length * insurance;
  // What still stops the passengers step (entry 54): the next button stays grey until it's null.
  const passengerProblem = step === 3 ? checkPassengers() : null;

  function go(next: number) {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function pickPlace(place: string) {
    if (needsTravel) {
      setPanel("pax");
      setSearchNote("First choose who's travelling: Including me, or Others only.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setPanel("");
    setDestination(place);
    setWhen("Any time");
    // The bus company filter carries over; the passenger can still pick All operators.
    setOperator(company);
    setBusClass("");
    go(1);
  }

  /** The search bar's Search: the place typed, or the only match. */
  function searchTrips() {
    const by = company ? ` by ${companyName}` : "";
    if (!query) return setSearchNote("Type where you're going, or browse the provinces below.");
    const exact = places.find((p) => p.place.toLowerCase() === query);
    const pick = exact ?? (found.length === 1 ? found[0] : undefined);
    if (!pick) {
      return setSearchNote(
        found.length ? `${found.length} places match "${search.trim()}". Pick one below.` : `No trips to "${search.trim()}"${by} on this date. Try another day.`,
      );
    }
    setSearchNote("");
    setPanel("");
    pickPlace(pick.place);
  }

  /** To typed or changed (entries 83, 84): no town, or one the company doesn't go to, means All bus companies. */
  function onSearch(value: string) {
    setSearch(value);
    setSearchNote("");
    const place = placeFor(value);
    const co = !place || (company && !windowTrips.some((t) => serves(t, place, company))) ? "" : company;
    if (co !== company) setCompany(co);
    keepTripDay(place, co);
  }

  /** A place picked from the list. On a phone it fills To and Search goes on (entry 122). */
  function choosePlace(place: string) {
    if (!phone) return pickPlace(place);
    onSearch(place);
    setProvince("");
    setPanel("");
  }

  /** The phone's date strip (entry 122): another day, same destination, back on the trip list. */
  function shiftDate(next: string) {
    changeTrip("");
    setDate(next);
    setStep(1);
  }

  function setName(seatNo: number, part: keyof Name, value: string) {
    const next = { ...(names[seatNo] ?? { first: "", middle: "", last: "" }), [part]: value };
    setNames((current) => ({ ...current, [seatNo]: next }));
    edit(seatNo, { passengerName: fullName(next) });
  }

  function pickDate(next: string) {
    setDate(next);
    setDestination("");
    changeTrip("");
    go(0);
  }

  function changeTrip(next: string) {
    if (tripId) releaseSeats(tripId);
    setTripId(next);
    setPicked([]);
    setPassengers([]);
    setError(null);
  }

  /** Closes the seat pop-up and lets go of the seats picked in it. */
  function closeSeats() {
    changeTrip("");
    setStep(1);
  }

  /** Choosing a trip opens its seat map (entry 120, back from entry 115). */
  function chooseTrip(id: string) {
    if (tripId && tripId !== id) releaseSeats(tripId);
    setTripId(id);
    setPicked([]);
    setPassengers([]);
    go(2);
  }

  /** Picking a seat holds it (seat hold minutes); tapping it again lets it go. */
  function toggleSeat(seatNo: number) {
    setError(null);
    if (picked.includes(seatNo)) {
      releaseSeats(tripId, [seatNo]);
      setPicked((current) => current.filter((n) => n !== seatNo));
      return;
    }
    if (picked.length >= count) {
      return setError(`You're booking for ${count} passenger${count === 1 ? "" : "s"}. Tap a picked seat to let it go, or go back to Route to add a passenger.`);
    }
    const problem = holdSeat(tripId, seatNo);
    if (problem) return setError(problem);
    setPicked((current) => [...current, seatNo]);
  }

  /** The holder's own name, as on their account (entry 120). */
  const myName = (): Name => (account ? { first: account.first, middle: account.middle, last: account.last } : splitName(db.session?.name ?? ""));

  /**
   * Seats picked: one passenger per seat, in the order picked. With "Including me" passenger 1
   * is the holder, named as on the account and locked (entry 120).
   */
  function confirmSeats() {
    const blank = { first: "", middle: "", last: "" };
    const nextNames: Record<number, Name> = {};
    const list = picked.map((seatNo, i) => {
      const me = i === 0 && travel === "me";
      const kept = names[seatNo];
      // A name typed before stays, except the holder's own name on a seat that isn't passenger 1.
      const keep = kept && !(account && !me && fullName(kept) === accountName(account)) ? kept : blank;
      const name = me ? myName() : keep;
      nextNames[seatNo] = name;
      return { seatNo, passengerName: fullName(name), contactNo: "", email: "", fareType: me ? myFare : ("Adult" as FareType), idNo: "" };
    });
    setNames(nextNames);
    setPassengers(list);
    // Phone (entry 122): the first passenger still to fill in opens first.
    const todo = list.find((p, i) => !(i === 0 && travel === "me") && !(nextNames[p.seatNo].first.trim() && nextNames[p.seatNo].last.trim()));
    setOpenSeat((todo ?? list[0])?.seatNo ?? null);
    go(3);
  }

  /** Who's travelling (entry 120). Others only: no owner discount, so every seat is regular. */
  function chooseTravel(next: "me" | "others") {
    setTravel(next);
    setSearchNote("");
  }

  function edit(seatNo: number, changes: Partial<PassengerInput>) {
    setPassengers((current) => current.map((p) => (p.seatNo === seatNo ? { ...p, ...changes } : p)));
  }

  function checkPassengers(): string | null {
    for (const p of passengers) {
      const n = names[p.seatNo];
      if (!n?.first.trim() || !n?.last.trim()) return `Enter the first and last name of passenger ${passengers.indexOf(p) + 1}.`;
      // Others only: the holder isn't on this booking (entry 120).
      if (travel === "others" && account && sameName(fullName(n), accountName(account))) {
        return `You picked Others only, so you're not on this booking. Change passenger ${passengers.indexOf(p) + 1}, or go back and pick Including me.`;
      }
    }
    // A guest gives no contact details (entry 121): the ticket and the booth don't need them.
    if (guest) return null;
    if (!/^9\d{9}$/.test(nationalMobile(contact.mobile))) return "Enter a mobile number like 917 123 4567, for trip updates.";
    if (contact.email && !/^\S+@\S+\.\S+$/.test(contact.email.trim())) return "That email address doesn't look right.";
    return null;
  }

  function pay() {
    const problem = checkPassengers();
    if (problem) return setError(problem);
    setPaying(true);
    setError(null);
    // Demo: stands in for the QR Ph payment page. No real money moves.
    setTimeout(() => {
      const ref = `DEMO-${wallet.toUpperCase()}-${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
      const result = bookOnline(
        {
          tripId,
          passengers: passengers
            .slice()
            .sort((a, b) => a.seatNo - b.seatNo)
            .map((p) =>
              guest
                ? { ...p, contactNo: "", email: "", address: "" }
                : { ...p, contactNo: `0${nationalMobile(contact.mobile)}`, email: contact.email.trim(), address: contact.address.trim() },
            ),
          paymentMethod: wallet === "Card" ? "Card" : wallet === "Cash" ? "Cash" : "E-Wallet",
          paymentRef: ref,
        },
        today,
      );
      setPaying(false);
      if (result.error) return setError(result.error);
      heldTrip.current = "";
      // A guest sees the pass once, on the confirmation screen, this tab only (entry 121).
      if (guest) {
        try {
          sessionStorage.setItem(GUEST_PASS, result.tickets![0].groupId!);
        } catch {}
      }
      router.push(groupHref(result.tickets![0].groupId!));
    }, 1200);
  }

  /** Cash: reserve the held seats, pay the teller at the booth (entry 45). */
  function reserve() {
    const problem = checkPassengers();
    if (problem) return setError(problem);
    const result = reserveOnline(
      {
        tripId,
        passengers: passengers
          .slice()
          .sort((a, b) => a.seatNo - b.seatNo)
          .map((p) => ({ ...p, contactNo: `0${nationalMobile(contact.mobile)}`, email: contact.email.trim(), address: contact.address.trim() })),
      },
      today,
    );
    if (result.error) return setError(result.error);
    heldTrip.current = "";
    setJustReserved(result.reservation?.id ?? "");
    try {
      sessionStorage.setItem(JUST_RESERVED, result.reservation?.id ?? "");
    } catch {}
    setTripId("");
    setPassengers([]);
    setStep(0);
    router.push("/my-trips");
  }

  // Own bookings: online, and reservations paid at the booth (entry 45).
  // A guest keeps no trips (entry 121).
  const mine = db.tickets
    .filter((t) => !guest && t.bookedBy === db.session?.name)
    .map((t) => ({ ticket: t, trip: db.trips.find((x) => x.id === t.tripId) }))
    .sort((a, b) => `${a.trip?.date}${a.trip?.time}`.localeCompare(`${b.trip?.date}${b.trip?.time}`));
  const upcoming = mine.filter((m) => m.ticket.status === "Ticketed" && m.trip && m.trip.status !== "Departed" && m.trip.status !== "Cancelled");
  const past = mine.filter((m) => !upcoming.includes(m)).reverse();
  const myReservations = (db.reservations ?? [])
    .filter((r) => !guest && r.bookedBy === db.session?.name && reservationState(r, now) !== "Paid")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const openReservations = myReservations.filter((r) => reservationState(r, now) === "Open");
  const myTripIds = new Set(mine.map((m) => m.ticket.tripId));
  const alerts = tripAlerts(db, now).filter((a) => !seen.has(a.id) && (!guest || myTripIds.has(a.tripId)));

  // The search card's pieces (entry 122): inline on a desktop, in sheets on a phone.
  const dateBody = (
    <>
                    {(routePlace || company) && (
                      <p className="mb-2 text-xs text-slate-500">
                        Trip days{routePlace && <> to <b>{routePlace}</b></>}
                        {company && <> by <b>{companyName}</b></>}. Grey days say &quot;No trip&quot;.
                      </p>
                    )}
                    <MonthCalendar
                      today={today}
                      last={addDays(today, DAYS_AHEAD - 1)}
                      value={date}
                      hideEmpty={Boolean(routePlace || company)}
                      tripsOn={(d) => tripsOnDay(d, routePlace, company)}
                      onPick={(d) => {
                        pickDate(d);
                        setPanel("");
                      }}
                    />
    </>
  );
  const paxBody = (
    <>
                  {/* The holder isn't always a passenger (entry 120). No default: they pick one. */}
                  {account && !guest && (
                    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Are you travelling?">
                      {([
                        ["me", "Including me", `You (${accountName(account)}) are passenger 1. A verified Discount ID applies to you.`],
                        ["others", "Others only", "You book and pay, but don't travel. Every name is typed, regular fares."],
                      ] as const).map(([v, label, note]) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={travel === v}
                          onClick={() => chooseTravel(v)}
                          className={`rounded-xl border p-3 text-left ${travel === v ? "border-brand bg-brand-tint ring-1 ring-brand" : "border-slate-300 bg-white hover:border-brand"}`}
                        >
                          <span className="block font-semibold">{label}</span>
                          <span className="block text-xs text-slate-600">{note}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>
                      <span className="block text-sm font-semibold">How many passengers?</span>
                      <span className="block text-xs text-slate-500">Up to {MAX_SEATS} per booking.</span>
                    </span>
                    <span className="flex items-center rounded-lg border border-slate-300 bg-white">
                      <button
                        type="button"
                        aria-label="One passenger less"
                        disabled={count <= 1}
                        onClick={() => setCount((c) => Math.max(1, c - 1))}
                        className="px-3 py-1 text-lg font-bold text-brand disabled:text-slate-300"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-bold" aria-live="polite">
                        {count}
                      </span>
                      <button
                        type="button"
                        aria-label="One passenger more"
                        disabled={count >= MAX_SEATS}
                        onClick={() => setCount((c) => Math.min(MAX_SEATS, c + 1))}
                        className="px-3 py-1 text-lg font-bold text-brand disabled:text-slate-300"
                      >
                        +
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {!guest && !owned && (
                        <Link href="/discount-id" className="text-brand underline">
                          Student, senior or PWD? Discount ID
                        </Link>
                      )}
                    </p>
                    <button type="button" onClick={() => setPanel("")} className="rounded-lg border border-brand px-3 py-1 text-sm font-semibold text-brand">
                      Done
                    </button>
                  </div>
    </>
  );
  const browseBody = (
    <>
                {query ? (
                  // Searching skips the provinces and lists the matching towns.
                  <>
                    <PlaceGrid places={found} showProvince onPick={(p) => choosePlace(p)} />
                    {found.length === 0 && (
                      <p className="text-sm text-slate-500">
                        No trips to &quot;{search}&quot;{company && <> by {companyName}</>} on this date.
                      </p>
                    )}
                  </>
                ) : province ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setProvince("")}
                        className="rounded-full border border-slate-300 px-3 py-1 text-sm font-semibold hover:border-brand"
                      >
                        <span aria-hidden>←</span> All provinces
                      </button>
                      <p className="font-semibold">
                        {province}
                        <span className="ml-2 text-sm font-normal text-slate-500">{regionOf(province)}</span>
                      </p>
                    </div>
                    {openProvince ? (
                      <PlaceGrid places={openProvince.places} onPick={choosePlace} />
                    ) : (
                      <p className="text-sm text-slate-500">No trips to {province} open on this date. Try another day or province.</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recent.length > 0 && (
                      <div className="space-y-2 rounded-lg bg-brand-tint p-3">
                        <QuickRow label="Book again" places={recent} onPick={choosePlace} />
                      </div>
                    )}
                    {regions.length > 1 && (
                      <div className="flex flex-wrap gap-2">
                        {(["All", ...regions] as const).map((r) => (
                          <Chip key={r} on={region === r} onClick={() => setRegion(r)}>
                            {r}
                          </Chip>
                        ))}
                      </div>
                    )}
                    {regions
                      .filter((r) => region === "All" || region === r)
                      .map((r) => (
                        <div key={r} className="space-y-2">
                          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-brand">
                            <span className="h-3.5 w-1 rounded-full bg-brand" aria-hidden />
                            {r}
                          </p>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                            {provinces
                              .filter((p) => p.region === r)
                              .map((p) => (
                                <button
                                  key={p.name}
                                  type="button"
                                  onClick={() => (p.places.length === 1 ? choosePlace(p.places[0].place) : setProvince(p.name))}
                                  className="group flex min-w-0 items-start gap-2.5 rounded-xl border border-brand/15 bg-gradient-to-br from-brand-tint to-white p-3 text-left transition hover:border-brand hover:shadow-sm"
                                >
                                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                                    <PinIcon />
                                  </span>
                                  <span className="flex min-w-0 flex-col">
                                  <span className="truncate font-semibold text-slate-900">{p.name}</span>
                                  <span className="truncate text-xs text-slate-600">
                                    {p.places.length === 1
                                      ? p.places[0].place
                                      : `${p.places.length} destinations`}{" "}
                                    · {p.trips} trip{p.trips === 1 ? "" : "s"}
                                  </span>
                                  </span>
                                </button>
                              ))}
                          </div>
                        </div>
                      ))}
                    {provinces.length === 0 && <p className="text-sm text-slate-500">No trips open for booking on this date. Try another day.</p>}
                  </div>
                )}
    </>
  );
  const filterBody = (
    <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold tracking-wide text-slate-500">Sort</span>
                {SORTS.map((s) => (
                  <Chip key={s} on={sort === s} onClick={() => setSort(s)}>
                    {s}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {TIMES.map((t) => (
                  <Chip key={t} on={when === t} onClick={() => setWhen(t)}>
                    {t}
                  </Chip>
                ))}
                {operators.length > 1 && (
                  <select
                    aria-label="Bus operator"
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="!mt-0 !w-auto rounded-full text-sm"
                  >
                    <option value="">All operators</option>
                    {operators.map((id) => (
                      <option key={id} value={id}>
                        {properCase(db.companies.find((c) => c.id === id)?.name)}
                      </option>
                    ))}
                  </select>
                )}
                {classes.length > 1 && (
                  <select
                    aria-label="Bus class"
                    value={busClass}
                    onChange={(e) => setBusClass(e.target.value)}
                    className="!mt-0 !w-auto rounded-full text-sm"
                  >
                    <option value="">All bus classes</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

    </>
  );
  /** Back on the phone step header (entry 122): one step back, like the stepper. */
  function stepBack() {
    if (step === 1) {
      changeTrip("");
      go(0);
    } else if (step === 2) closeSeats();
    else go(step - 1);
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Phone step header (entry 122): Back, the step and progress. The top bar and tabs hide meanwhile. */}
      {phone && tab !== "mine" && step >= 1 && (
        <div className="sticky top-0 z-30 -mx-3 -mt-3 bg-brand text-white shadow-sm">
          <div className="flex items-center gap-1 py-1 pl-1 pr-3">
            <button type="button" aria-label="Back" onClick={stepBack} className="flex h-11 w-11 shrink-0 items-center justify-center text-3xl leading-none">
              ‹
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] opacity-80">
                Step {step + 1} of {STEPS.length}
              </p>
              <p className="truncate text-base font-semibold leading-tight">
                {STEPS[step]}
                {destination ? ` · ${destination}` : ""}
              </p>
            </div>
            {holdUntil && picked.length > 0 && step >= 3 && <HoldPill seconds={secondsLeft} />}
          </div>
          <div className="h-1 bg-white/20">
            <div className="h-full bg-white" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>
      )}
      {tab === "mine" ? (
        <PageTitle sub="Your upcoming and past trips. Your e-ticket's QR code is your boarding pass.">
          My Trips ({upcoming.length + openReservations.length})
        </PageTitle>
      ) : (
        <PageTitle className={step >= 1 ? "max-sm:hidden" : ""} sub={guest ? "Booking as a guest: regular fares only, and nothing is saved for next time. Pick where you're going, your departure and seats, then pay online." : "Pick where you're going, choose your departure and seats, then pay online. Your e-ticket's QR code is your boarding pass."}>
          Book a Trip
        </PageTitle>
      )}

      {/* Trip changes since booking: bay, time, cancelled (entry 57). In the app only, no SMS. */}
      {alerts.length > 0 && (
        <section role="status" aria-label="Trip alerts" className="space-y-2">
          {alerts.map((a) => (
            <div
              key={a.id}
              className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${
                a.kind === "Cancelled" ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-950"
              }`}
            >
              <span aria-hidden className="text-lg leading-none">
                {a.kind === "Cancelled" ? "⛔" : "🔔"}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block">{a.kind === "Cancelled" ? "Trip cancelled" : a.kind === "Bay" ? "Bay changed" : "Departure time changed"}</b>
                {a.text}
              </span>
              <button
                type="button"
                aria-label="Dismiss alert"
                onClick={() => {
                  dismissAlert(a.id);
                  setSeen(seenAlerts());
                }}
                className="shrink-0 rounded px-2 text-lg leading-none opacity-60 hover:opacity-100"
              >
                ×
              </button>
            </div>
          ))}
        </section>
      )}

      {tab === "mine" ? (
        <>
          {(() => {
            const r = myReservations.find((x) => x.id === justReserved && reservationState(x, now) === "Open");
            const t = r && db.trips.find((x) => x.id === r.tripId);
            return r && t ? (
              <div role="status" className="flex flex-wrap items-center gap-4 rounded-xl border border-green-300 bg-green-50 p-4">
                <RefQr value={r.ref} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-green-800">Reserved. Pay in cash at the booth.</p>
                  <p className="mt-1 text-xs text-slate-600">Show this reference no. to the teller</p>
                  <p className="font-mono text-xl font-black tracking-wide">{r.ref}</p>
                  <p className="mt-1">
                    At <b>{boothsFor(db, t)}</b> by <b>{clockText(Date.parse(r.payBy))}</b>. The teller finds your booking, takes the cash
                    and prints your ticket.
                  </p>
                </div>
              </div>
            ) : null;
          })()}
          <MyTrips db={db} upcoming={upcoming} past={past} reservations={myReservations} now={now} onBook={() => router.push("/book")} />
        </>
      ) : (
        <>
          <div className="max-sm:hidden">
            <Stepper
              step={step}
              onGo={(i) => {
                if (i < 2) changeTrip("");
                go(i);
              }}
            />
          </div>

          {/* Phone sheets (entry 122). */}
          {phone && panel === "to" && (
            <Sheet title="Where to?" full onClose={() => setPanel("")}>
              <label className="block">
                Town or province
                <input autoFocus placeholder="Type a town or province" value={search} onChange={(e) => onSearch(e.target.value)} />
              </label>
              <div className="mt-4">{browseBody}</div>
            </Sheet>
          )}
          {phone && panel === "date" && (
            <Sheet title="Departure date" onClose={() => setPanel("")}>
              {dateBody}
            </Sheet>
          )}
          {phone && panel === "pax" && (
            <Sheet title="Who's travelling" onClose={() => setPanel("")}>
              {searchNote && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{searchNote}</p>}
              <div className="space-y-3">{paxBody}</div>
            </Sheet>
          )}
          {phone && panel === "filters" && (
            <Sheet
              title="Sort and filter"
              onClose={() => setPanel("")}
              footer={
                <button type="button" onClick={() => setPanel("")} className="w-full rounded-xl bg-brand py-3 text-base font-semibold text-white">
                  Show {departures.length} trip{departures.length === 1 ? "" : "s"}
                </button>
              }
            >
              <div className="space-y-3">{filterBody}</div>
            </Sheet>
          )}

          {/* Step 1 on a phone (entry 122): one booking card, From and To as tap rows, then date,
              passengers and one Search button. */}
          {step === 0 && phone && (
            <section className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <BlueHead icon={<BusIcon className="h-5 w-5" />} title="Book your bus from PITX" note="Where to, when, and who's travelling" />
                <div className="divide-y divide-slate-100">
                  <TapRow icon={<BusIcon className="h-4 w-4" />} label="From" value="PITX, Parañaque" />
                  <TapRow
                    icon={<PinIcon className="h-4 w-4" />}
                    label="To"
                    value={routePlace || "Where are you going?"}
                    muted={!routePlace}
                    onClick={() => setPanel("to")}
                  />
                  <TapRow
                    icon={<CalendarIcon className="h-4 w-4" />}
                    label="Departure"
                    value={dayLabel(date, { weekday: "short", month: "short", day: "numeric" })}
                    onClick={() => setPanel("date")}
                  />
                  <TapRow
                    icon={<PassengerIcon type="Adult" className="h-4 w-4" />}
                    label="Passengers"
                    value={`${count} passenger${count === 1 ? "" : "s"}${account && !guest ? (travel === "me" ? ", incl. you" : travel === "others" ? ", not you" : ", who's travelling?") : ""}`}
                    muted={needsTravel}
                    onClick={() => setPanel("pax")}
                  />
                </div>
                <div className="space-y-2 p-4">
                  <button
                    type="button"
                    onClick={() => (routePlace ? searchTrips() : setPanel("to"))}
                    className="w-full rounded-xl bg-brand py-3.5 text-base font-semibold text-white hover:bg-brand-dark"
                  >
                    Search trips
                  </button>
                  {searchNote && panel === "" && <p className="text-sm text-red-700">{searchNote}</p>}
                </div>
              </div>
              {recent.length > 0 && (
                <div className="space-y-2 rounded-xl bg-brand-tint p-3">
                  <QuickRow label="Book again" places={recent} onPick={choosePlace} />
                </div>
              )}
            </section>
          )}

          {/* Step 1: route */}
          {step === 0 && !phone && (
            <section className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <BlueHead icon={<BusIcon className="h-5 w-5" />} title="Book your bus from PITX" note="Where to, when, and who's travelling" />
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchTrips();
                  }}
                  className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
                >
                  <label className="min-w-0">
                    To
                    <input
                      list="book-places"
                      placeholder="Town or province"
                      value={search}
                      onChange={(e) => onSearch(e.target.value)}
                    />
                    <datalist id="book-places">
                      {places.map((p) => (
                        <option key={p.place} value={p.place}>
                          {p.province}
                        </option>
                      ))}
                    </datalist>
                  </label>
                  <label className="min-w-0">
                    Bus company
                    {/* Locked until a town is picked in To (entry 84). */}
                    <select
                      value={company}
                      disabled={!routePlace}
                      title={routePlace ? undefined : "Pick a town first"}
                      className="disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                      onChange={(e) => {
                        setCompany(e.target.value);
                        setProvince("");
                        setSearchNote("");
                        keepTripDay(routePlace, e.target.value);
                      }}
                    >
                      <option value="">{routePlace ? "All bus companies" : "Pick a town first"}</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {properCase(c.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-0">
                    Departure
                    <button
                      type="button"
                      aria-expanded={panel === "date"}
                      onClick={() => setPanel(panel === "date" ? "" : "date")}
                      className={`mt-1 flex w-full items-center gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm ${panel === "date" ? "border-brand ring-1 ring-brand" : "border-slate-300"}`}
                    >
                      <CalendarIcon className="h-4 w-4 shrink-0 text-brand" />
                      <span className="truncate">{dayLabel(date, { weekday: "short", month: "short", day: "numeric" })}</span>
                    </button>
                  </label>
                  <label className="min-w-0">
                    Passengers
                    <button
                      type="button"
                      aria-expanded={panel === "pax"}
                      onClick={() => setPanel(panel === "pax" ? "" : "pax")}
                      className={`mt-1 flex w-full items-center gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm ${panel === "pax" ? "border-brand ring-1 ring-brand" : "border-slate-300"}`}
                    >
                      <PassengerIcon type="Adult" className="h-4 w-4 shrink-0 text-brand" />
                      <span className="truncate">
                        {count} passenger{count === 1 ? "" : "s"}
                        {account && !guest ? (travel === "me" ? ", incl. you" : travel === "others" ? ", not you" : ", who?") : ""}
                      </span>
                    </button>
                  </label>
                  <button type="submit" className="rounded-lg bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark">
                    Search
                  </button>
                  {searchNote && <p className="text-sm text-red-700 sm:col-span-2 lg:col-span-5">{searchNote}</p>}
                </form>
                {panel === "date" && !phone && (
                  <div className="border-t border-slate-100 p-4">
{dateBody}
                  </div>
                )}
                {panel === "pax" && !phone && (
                <div className="space-y-2 border-t border-slate-100 p-4">
{paxBody}
                </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-brand to-brand-dark px-4 py-3 text-white">
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
                      <PinIcon className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block font-semibold">Browse destinations</span>
                      <span className="block text-xs opacity-80">
                        From PITX, Parañaque · {dayLabel(date, { weekday: "long", month: "long", day: "numeric" })}
                      </span>
                    </span>
                  </span>
                </div>
                <div className="p-4">

{browseBody}
                </div>
              </div>
            </section>
          )}

          {/* Step 2: trip */}
          {(step === 1 || step === 2) && (
            <section className="space-y-3">
              <TripHeader destination={destination} date={date} count={count} onChange={() => go(0)} />
              {/* Phone (entry 122): a date strip to swipe, and sort and filters in a sheet. */}
              {phone && (
                <div ref={stripRef} className="-mx-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
                  <div className="flex w-max gap-2">
                    {windowDays.map((d) => {
                      const n = tripsOnDay(d, destination, "");
                      const on = d === date;
                      return (
                        <button
                          key={d}
                          type="button"
                          data-on={on || undefined}
                          aria-pressed={on}
                          disabled={!n && !on}
                          onClick={() => shiftDate(d)}
                          className={`flex w-[4.25rem] flex-col items-center rounded-xl border px-1 py-1.5 text-center ${
                            on ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-slate-700 disabled:opacity-40"
                          }`}
                        >
                          <span className="text-[11px] font-semibold uppercase">{dayLabel(d, { weekday: "short" })}</span>
                          <span className="text-lg font-bold leading-tight">{dayLabel(d, { day: "numeric" })}</span>
                          <span className="text-[10px]">{n ? `${n} trip${n === 1 ? "" : "s"}` : "None"}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {phone ? (
                <button
                  type="button"
                  onClick={() => setPanel("filters")}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 py-2 text-left text-sm font-semibold"
                >
                  <span>Sort and filter</span>
                  <span className="truncate text-xs font-normal text-slate-500">
                    {[sort, when !== "Any time" && when, operator && "1 company", busClass].filter(Boolean).join(" · ")}
                  </span>
                </button>
              ) : (
                filterBody
              )}
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {departures.map((t) => {
                  const a = ticketAvailability(db, t);
                  const r = routeOf(t.routeId);
                  const c = companyOf(t);
                  const capacity = seatCapacity(db, t);
                  const soldOut = a.status !== "Available" && a.status !== "Last Few Seats";
                  const short = !soldOut && a.left < count;
                  const fill = capacity ? Math.round(((capacity - a.left) / capacity) * 100) : 0;
                  const arrangement = t.busId ? tripSeating(db, t).layout?.label.match(/\d+x\d+/)?.[0] : undefined;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={soldOut || short}
                      onClick={() => chooseTrip(t.id)}
                      className={`relative flex w-full min-w-0 gap-3 overflow-hidden rounded-xl border p-3 text-left disabled:cursor-not-allowed ${
                        a.status === "Sold Out"
                          ? "border-slate-300 bg-slate-200 text-slate-500"
                          : "border-slate-200 bg-white hover:border-brand disabled:opacity-50"
                      }`}
                    >
                      {/* Sold out: grey card with a red stamp, like Victory Liner's (entry 56). */}
                      {a.status === "Sold Out" && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 -rotate-12 whitespace-nowrap rounded-md border-[3px] border-red-700 px-3 py-0.5 font-mono text-xl font-black tracking-[0.2em] text-red-700 opacity-85 outline outline-1 outline-offset-2 outline-red-700"
                        >
                          FULLY BOOKED
                        </span>
                      )}
                      <span className="w-20 shrink-0 border-r border-slate-100 pr-3 max-sm:w-[5.75rem]">
                        <span className="block text-lg font-bold leading-tight text-slate-900 max-sm:whitespace-nowrap max-sm:text-xl">{time12(t.time)}</span>
                        <span className="block font-mono text-[11px] text-slate-500">{t.tripNo}</span>
                        {t.status === "Boarding" && <span className="mt-1 inline-block rounded bg-green-100 px-1.5 text-[11px] font-semibold text-green-800">Boarding</span>}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="flex items-center gap-2">
                          <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white p-1 max-sm:h-8 max-sm:w-11">
                            <CompanyLogo company={c} className="h-full w-full text-xs font-bold text-slate-500" />
                          </span>
                          <span className="truncate text-sm font-semibold">{properCase(c?.name)}</span>
                        </span>
                        <span className="block text-xs text-slate-600">
                          {classOf(t)}
                          {arrangement ? ` (${arrangement} seats)` : ""} · {t.busId ? "" : "Bus to follow · "}
                          {t.bay || "Bay to follow"}
                        </span>
                        <span className="flex items-center gap-2 text-xs">
                          <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-slate-200 max-sm:w-10">
                            <span className={`block h-full ${a.status === "Last Few Seats" ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${fill}%` }} />
                          </span>
                          <span className={short ? "font-semibold text-red-700" : a.status === "Last Few Seats" ? "font-semibold text-amber-700" : "text-slate-600"}>
                            {a.status === "Sold Out"
                              ? "0 seats left"
                              : soldOut
                              ? a.status
                              : short
                                ? `Only ${a.left} left, you need ${count}`
                                : a.status === "Last Few Seats"
                                  ? `Only ${a.left} left`
                                  : `${a.left} seats left`}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-bold text-brand">{r ? peso(computeFare(r, "Adult")) : ""}</span>
                        <span className="block text-[11px] text-slate-500">per seat</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {departures.length === 0 && <p className="text-sm text-slate-500">No departures match. Try another time of day, operator or bus class.</p>}
            </section>
          )}

          {/* Step 3: seats, in a pop-up over the trip list (entry 54; back in entry 120) */}
          {step === 2 && trip && (
            <div
              className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-900/50 max-sm:!m-0 sm:items-center sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Pick seats"
              onClick={(e) => {
                if (e.target === e.currentTarget) closeSeats();
              }}
            >
              <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl max-sm:h-[100dvh] max-sm:max-h-none max-sm:rounded-none sm:rounded-2xl">
                <div className="flex items-start gap-3 bg-gradient-to-r from-brand to-brand-dark px-4 py-3 text-white">
                  <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-md bg-white p-1">
                    <CompanyLogo company={companyOf(trip)} className="h-full w-full text-xs font-bold text-brand" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      PITX <span aria-hidden>→</span> {placeOf(route?.description)} · {time12(trip.time)}
                    </p>
                    <p className="truncate text-xs opacity-80">
                      {dayLabel(trip.date, { weekday: "short", month: "short", day: "numeric" })} · {properCase(companyOf(trip)?.name)} ·{" "}
                      {classOf(trip)} · {trip.bay || "Bay to follow"}
                    </p>
                  </div>
                  {/* The hold timer sits in the header so the seat map never jumps (entry 105). */}
                  {holdUntil && picked.length > 0 && <HoldPill seconds={secondsLeft} />}
                  <button type="button" aria-label="Close" onClick={closeSeats} className="px-1 text-2xl leading-none text-white/80 hover:text-white max-sm:h-11 max-sm:w-11">
                    ×
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <p className="mb-1 text-center text-sm font-semibold">
                    <span className={picked.length === count ? "text-green-700" : "text-slate-700"}>
                      {picked.length} / {count} seat{count === 1 ? "" : "s"} picked
                    </span>
                  </p>
                  <p className="mb-3 text-center text-xs text-slate-500">
                    Tap a seat to pick it, tap again to let it go.{" "}
                    {travel === "me" ? "Your first pick is your seat (passenger 1)." : "Seats go to passengers in the order you pick them."}
                  </p>
                  {!trip.busId && (
                    <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-900">
                      Bus to follow: this is the {BASE_SEATS}-seat plan. Your seat number stays when the bus is set, but its spot may differ on a bigger bus.
                    </p>
                  )}
                  {block && <p className="mb-3 text-center text-sm text-red-700">{block}</p>}
                  {error && (
                    <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                      {error}
                    </p>
                  )}
                  {seatPlan ? (
                    <BusSeatPlan
                      layout={seatPlan}
                      taken={takenSeats(db, trip.id)}
                      blocked={seating?.blocked ?? new Set<number>()}
                      held={heldByOthers(db, trip)}
                      selected={picked}
                      onSelect={toggleSeat}
                    />
                  ) : (
                    <p className="text-sm text-slate-500">This bus&apos;s seat plan isn&apos;t set up yet.</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {seatList.length ? (
                      seatList.map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-label={`Let go of seat ${n}`}
                          onClick={() => toggleSeat(n)}
                          className="tap-auto rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-brand-dark"
                        >
                          Seat {n} <span aria-hidden>×</span>
                        </button>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">No seats picked yet</span>
                    )}
                  </div>
                  <button type="button" onClick={closeSeats} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold">
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={picked.length < count || Boolean(block)}
                    onClick={confirmSeats}
                    className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
                  >
                    {picked.length < count
                      ? `Pick ${count - picked.length} more seat${count - picked.length === 1 ? "" : "s"}`
                      : "Confirm seats →"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: passengers and discounts */}
          {step >= 3 && holdUntil && passengers.length > 0 && (
            <div className="max-sm:hidden">
              <HoldBanner seconds={secondsLeft} rounded />
            </div>
          )}

          {step === 3 && trip && route && (
            <section
              className="space-y-3"
              onFocusCapture={(e) => setTyping(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)}
              onBlurCapture={() => setTyping(false)}
            >
              <TripSummary db={db} trip={trip} />
              <p className="rounded-lg bg-brand-tint px-3 py-2 text-sm text-brand">
                {myFare !== "Adult"
                  ? `Your ${FARE_INFO[myFare].label} fare is applied to you, passenger 1, from your verified Discount ID. Companions pay the regular fare.`
                  : "Everyone on this booking pays the regular fare online. Students, seniors and PWDs without a verified Discount ID get the discount at the ticket booth with their ID."}
              </p>
              {/* In the order picked, so passenger 1 is the holder under "Including me" (entry 121 fix). */}
              {passengers.map((p, index) => {
                const n = names[p.seatNo];
                const mine = index === 0 && travel === "me";
                const complete = mine || !!(n?.first.trim() && n?.last.trim());
                // Phone (entry 122): one card per passenger, folded, with a done or to-do mark.
                const open = !phone || openSeat === p.seatNo;
                const next = passengers[index + 1];
                return (
                  <fieldset key={p.seatNo} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                    <legend className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">
                      Passenger {index + 1} · Seat {p.seatNo}
                      {seatSide(seatPlan, p.seatNo) ? ` (${seatSide(seatPlan, p.seatNo)})` : ""}
                      {mine ? " · You" : ""}
                    </legend>
                    {phone && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setOpenSeat(open ? null : p.seatNo)}
                        className="flex w-full items-center justify-between gap-2 text-left"
                      >
                        <span className={`truncate font-semibold ${n && fullName(n) ? "text-slate-900" : "text-slate-400"}`}>{(n && fullName(n)) || "Name to fill in"}</span>
                        <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${complete ? "text-green-700" : "text-amber-700"}`}>
                          {complete ? "✓ Done" : "To fill in"}
                          <span aria-hidden className="text-slate-400">{open ? "▲" : "▼"}</span>
                        </span>
                      </button>
                    )}
                    {open && (
                      <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label>
                        First name <span className="text-red-600">*</span>
                        <input disabled={index === 0 && travel === "me"} value={names[p.seatNo]?.first ?? ""} onChange={(e) => setName(p.seatNo, "first", e.target.value)} />
                      </label>
                      <label>
                        Middle name <span className="text-xs text-slate-500">(optional)</span>
                        <input disabled={index === 0 && travel === "me"} value={names[p.seatNo]?.middle ?? ""} onChange={(e) => setName(p.seatNo, "middle", e.target.value)} />
                      </label>
                      <label>
                        Last name <span className="text-red-600">*</span>
                        <input disabled={index === 0 && travel === "me"} value={names[p.seatNo]?.last ?? ""} onChange={(e) => setName(p.seatNo, "last", e.target.value)} />
                      </label>
                      <p className="-mt-1 text-xs text-slate-500 sm:col-span-3">
                        {index === 0 && travel === "me"
                          ? "Your name as on your account. It can't be changed here."
                          : "As on the ID. It prints on the ticket and the manifest."}
                      </p>
                    </div>
                    {p.fareType !== "Adult" && owned ? (
                      <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
                        <span className="font-semibold">{FARE_INFO[p.fareType].label} fare applied (ID verified by PITX)</span> · {peso(computeFare(route, p.fareType))}, valid until{" "}
                        {owned.expiry} ({FARE_INFO[p.fareType].law}). Bring your ID: it&apos;s checked at boarding.
                      </p>
                    ) : (
                      <p className="text-sm text-slate-600">Regular fare · {peso(regular)}</p>
                    )}
                        {phone && next && complete && (
                          <button
                            type="button"
                            onClick={() => setOpenSeat(next.seatNo)}
                            className="w-full rounded-lg border border-brand py-2 text-sm font-semibold text-brand"
                          >
                            Next: passenger {index + 2}
                          </button>
                        )}
                      </>
                    )}
                  </fieldset>
                );
              })}
              {guest ? (
                <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{GUEST_NOTICE}</p>
              ) : (
              <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
                <legend className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">Booker contact (you)</legend>
                <label>
                  Mobile number <span className="text-red-600">*</span>
                  <span className="mt-1 flex items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
                    <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">+63</span>
                    <input
                      inputMode="tel"
                      placeholder="917 123 4567"
                      className="!mt-0 !rounded-none !border-0 !shadow-none !ring-0"
                      value={contact.mobile}
                      onChange={(e) => setContact((c) => ({ ...c, mobile: e.target.value }))}
                    />
                  </span>
                </label>
                <label>
                  Email (optional, for the e-ticket)
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={contact.email}
                    onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
                  />
                </label>
                <label className="block sm:col-span-2">
                  Address <span className="text-xs text-slate-500">(optional)</span>
                  <textarea
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    rows={2}
                    placeholder="House / unit no., street, barangay, city"
                    value={contact.address}
                    onChange={(e) => setContact((c) => ({ ...c, address: e.target.value }))}
                  />
                </label>
                <p className="text-xs text-slate-500 sm:col-span-2">If your trip changes bay, time or is cancelled, you&apos;ll see an alert here on Book a Trip.</p>
                {account && (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm sm:col-span-2">
                    <span className="font-semibold">Emergency contact:</span> {account.emergency.name} ({account.emergency.relationship}) ·{" "}
                    {showMobile(account.emergency.mobile)}.{" "}
                    <Link href="/account" className="text-brand underline">
                      Change in My Account
                    </Link>
                  </p>
                )}
              </fieldset>
              )}
            </section>
          )}

          {/* Step 5: payment */}
          {step === 4 && trip && route && (
            <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="section-head normal-case mb-3">Pay with</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {WALLETS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        aria-pressed={wallet === w.id}
                        disabled={w.soon}
                        onClick={() => setWallet(w.id)}
                        className={`rounded-lg border p-3 text-left disabled:cursor-not-allowed disabled:opacity-50 ${wallet === w.id ? "border-brand bg-brand-tint ring-1 ring-brand" : "border-slate-200 hover:border-brand"}`}
                      >
                        <span className="block font-semibold">{w.label}</span>
                        <span className="block text-xs text-slate-500">{w.note}</span>
                      </button>
                    ))}
                  </div>
                  {wallet === "Cash" ? (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      {reserveProblem ? (
                        <p className="text-red-700">{reserveProblem}</p>
                      ) : (
                        <>
                          <p>
                            Reserve now, then pay {peso(total)} in cash to the teller at <b>{boothText}</b> at PITX by{" "}
                            <b>{payByText}</b>.
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Give the teller your reservation number. Not paid by then, the seats go back on sale.
                          </p>
                        </>
                      )}
                    </div>
                  ) : (
                  <p className="mt-3">
                    <InfoTip
                      label="Demo payment"
                      note={
                        `Demo: no real payment. In the live system you scan a QR Ph code for ${peso(total)} with your bank or e-wallet app, then come back here for your e-ticket.`
                      }
                    />
                  </p>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="section-head normal-case mb-2">Before you travel</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                    <li>Your e-ticket&apos;s QR code is your boarding pass. No need to swap it at a ticket counter.</li>
                    <li>Check your bay on the e-ticket or the PITX departure screens. If the bay or time changes, an alert shows here on Book a Trip.</li>
                    {passengers.some((p) => p.fareType !== "Adult") && (
                      <li>Bring your verified discount ID. It&apos;s checked at boarding, and without it you pay the difference at the booth.</li>
                    )}
                    <li>For refunds or changes, go to the operator&apos;s ticket counter at PITX with your e-ticket.</li>
                  </ul>
                </div>
                <p className="text-xs text-slate-500">By paying you agree to the operator&apos;s terms of carriage.</p>
              </div>
              {/* Phone (entry 122): the trip summary first, then how to pay. */}
              <div className="max-sm:order-first">
                <OrderSummary
                  db={db}
                  trip={trip}
                  passengers={passengers}
                  fareOf={fareOf}
                  regular={regular}
                  insurance={insurance}
                  savings={savings}
                  total={total}
                />
              </div>
            </section>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </p>
          )}

          {holdExpired && (
            <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Your seat hold ran out, so the seats went back on sale.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  setPicked([]);
                  setPassengers([]);
                  go(2);
                }}
              >
                Pick seats again
              </button>
            </div>
          )}

          {/* Basket bar, like a cinema's: picked seats, total, time left and the next step. */}
          {step >= 3 && trip && (
            <div
              className={`sticky bottom-0 z-20 rounded-t-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur max-sm:-mx-3 max-sm:rounded-none max-sm:border-x-0 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                typing ? "max-sm:hidden" : ""
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 text-sm sm:basis-auto">
                  <p className="flex justify-between gap-2 font-semibold">
                    <span className="truncate">
                      {passengers.length === 0 ? "No seats picked yet" : `Seat${seatList.length === 1 ? "" : "s"} ${seatList.join(", ")}`}
                    </span>
                    {passengers.length > 0 && (
                      <span className="shrink-0">
                        <span className="mr-1 text-xs font-normal text-slate-500 max-sm:hidden">Fare subtotal</span>
                        <span className="text-brand">{peso(total)}</span>
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {step === 3 && passengerProblem ? (
                      <span className="text-amber-700">{passengerProblem}</span>
                    ) : holdUntil && passengers.length > 0 ? (
                      <span className={secondsLeft < 120 ? "font-semibold text-red-700" : ""}>
                        Seats held for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                      </span>
                    ) : (
                      `${placeOf(route?.description)} · ${time12(trip.time)}, ${dayLabel(trip.date, { month: "short", day: "numeric" })}`
                    )}
                    {savings > 0 && <span className="ml-2 font-semibold text-green-700">You save {peso(savings)}</span>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    // Back from Passengers opens the seat map again, seats still held (entry 120).
                    go(step - 1);
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold max-sm:hidden">
                  Back
                </button>
                {step < 4 ? (
                  <button
                    type="button"
                    disabled={passengers.length === 0 || (step === 3 && Boolean(passengerProblem)) || Boolean(block) || holdExpired}
                    onClick={() => {
                      if (step === 3) {
                        const problem = checkPassengers();
                        if (problem) return setError(problem);
                      }
                      go(step + 1);
                    }}
                    className="flex-1 rounded-lg bg-brand px-5 py-2.5 max-sm:flex-none sm:flex-none text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
                  >
                    Go to payment
                  </button>
                ) : (
                  wallet === "Cash" ? (
                  <button
                    type="button"
                    disabled={paying || passengers.length === 0 || Boolean(block) || Boolean(reserveProblem) || holdExpired}
                    onClick={reserve}
                    className="flex-1 rounded-lg bg-brand px-5 py-2.5 max-sm:flex-none sm:flex-none text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
                  >
                    Reserve, pay at the booth
                  </button>
                  ) : (
                  <button
                    type="button"
                    disabled={paying || passengers.length === 0 || Boolean(block) || holdExpired}
                    onClick={pay}
                    className="flex-1 rounded-lg bg-brand px-5 py-2.5 max-sm:flex-none sm:flex-none text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
                  >
                    {paying ? "Paying with QR Ph…" : `Pay ${peso(total)}`}
                  </button>
                  )
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** A large row of the phone search card (entry 122). Without onClick it's fixed (From: PITX). */
function TapRow({ icon, label, value, muted = false, onClick }: { icon: ReactNode; label: string; value: string; muted?: boolean; onClick?: () => void }) {
  const inner = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className={`block truncate text-base font-semibold ${muted ? "text-slate-400" : "text-slate-900"}`}>{value}</span>
      </span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left">
      {inner}
      <span aria-hidden className="text-xl text-slate-400">
        ›
      </span>
    </button>
  ) : (
    <div className="flex items-center gap-3 px-4 py-3">{inner}</div>
  );
}

/** A phone sheet (entry 122): from the bottom, or the full screen for the destination list. */
function Sheet({ title, full = false, onClose, footer, children }: { title: string; full?: boolean; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[210] !m-0 flex items-end bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`flex w-full flex-col overflow-hidden bg-white ${full ? "h-[100dvh]" : "max-h-[88dvh] rounded-t-2xl"}`}>
        <div className="flex items-center gap-2 border-b border-slate-200 py-1 pl-4 pr-1">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-11 w-11 items-center justify-center text-2xl text-slate-500">
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

function Stepper({ step, onGo }: { step: number; onGo: (i: number) => void }) {
  return (
    <ol className="flex items-center gap-1 overflow-x-auto text-xs sm:text-sm">
      {SHOWN_STEPS.map((i, shown) => ({ i, shown, label: STEPS[i] })).map(({ i, shown, label }) => (
        <li key={label} className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={i >= step}
            onClick={() => onGo(i)}
            aria-current={i === step ? "step" : undefined}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${
              i === step ? "bg-brand text-white" : i < step ? "text-brand hover:bg-brand-tint" : "text-slate-400"
            }`}
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                i === step ? "bg-white text-brand" : i < step ? "bg-brand text-white" : "bg-slate-200 text-slate-500"
              }`}
            >
              {i < step ? "✓" : shown + 1}
            </span>
            {label}
          </button>
          {shown < SHOWN_STEPS.length - 1 && <span className="h-px w-3 bg-slate-300 sm:w-6" />}
        </li>
      ))}
    </ol>
  );
}

type PlaceCard = { place: string; province: string; trips: number; operators: number; first: string };

function PlaceGrid({ places, showProvince = false, onPick }: { places: PlaceCard[]; showProvince?: boolean; onPick: (place: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {places.map((p) => (
        <button
          key={p.place}
          type="button"
          onClick={() => onPick(p.place)}
          className="flex min-w-0 items-center gap-3 rounded-xl border border-brand/15 bg-gradient-to-br from-brand-tint to-white p-3 text-left transition hover:border-brand hover:shadow-sm"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-white">
            <BusIcon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-slate-900">{p.place}</span>
            {showProvince && <span className="block text-xs text-slate-500">{p.province}</span>}
            <span className="block text-xs text-slate-600">
              {p.trips} trip{p.trips === 1 ? "" : "s"} · {p.operators} operator{p.operators === 1 ? "" : "s"} · first {time12(p.first)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

type Name = { first: string; middle: string; last: string };

const sameName = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

const fullName = (n: Name) => [n.first, n.middle, n.last].map((x) => x.trim()).filter(Boolean).join(" ");

/** "Juan dela Cruz" -> first "Juan", last "dela Cruz" is too clever: last word is the last name. */
function splitName(name: string): Name {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { first: words[0] ?? "", middle: "", last: "" };
  return { first: words.slice(0, -1).join(" "), middle: "", last: words.at(-1)! };
}

/** The 10 digits after +63, from "0917 123 4567", "+63 917...", "917..." or "63917...". */
function nationalMobile(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits.startsWith("63") && digits.length === 12) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) return digits.slice(1);
  return digits;
}

/** Seats held countdown (entry 54), like Victory Liner's. Red in the last 2 minutes. */
function HoldBanner({ seconds, rounded = false }: { seconds: number; rounded?: boolean }) {
  const low = seconds < 120;
  return (
    <div
      role="status"
      className={`flex items-center gap-3 px-4 py-2.5 text-white ${low ? "bg-red-600" : "bg-green-700"} ${rounded ? "rounded-xl" : ""}`}
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9.5 2.5h5" />
      </svg>
      <span className="text-sm">
        Your seats are held for{" "}
        <b className="text-lg tabular-nums">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </b>
        . Finish your booking before time runs out.
      </span>
    </div>
  );
}

/** Compact seats-held timer for the seat picker header (entry 105). Red in the last 2 minutes. */
function HoldPill({ seconds }: { seconds: number }) {
  const low = seconds < 120;
  return (
    <span
      role="timer"
      aria-label={`Seats held for ${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`}
      title="Your seats are held. Finish your booking before time runs out."
      className={`flex shrink-0 items-center gap-1.5 self-center rounded-full px-2.5 py-1 text-sm font-bold tabular-nums text-white ${low ? "bg-red-600" : "bg-green-600"}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9.5 2.5h5" />
      </svg>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

/** QR of a reservation reference, for the teller to scan or read (entry 55). */
function RefQr({ value }: { value: string }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(value, { width: 140, margin: 1 }).then(setQr);
  }, [value]);
  // eslint-disable-next-line @next/next/no-img-element
  return qr ? <img src={qr} alt={`QR code for reference ${value}`} className="h-28 w-28 rounded bg-white p-1" /> : <span className="h-28 w-28" />;
}

/** Blue card heading, like the trip step's (entry 50). */
function BlueHead({ icon, title, note }: { icon: ReactNode; title: string; note?: string }) {
  return (
    <div className="flex items-center gap-3 bg-gradient-to-r from-brand to-brand-dark px-4 py-3 text-white">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">{icon}</span>
      <span>
        <span className="block font-semibold">{title}</span>
        {note && <span className="block text-xs opacity-80">{note}</span>}
      </span>
    </div>
  );
}

function QuickRow({ label, places, onPick }: { label: string; places: PlaceCard[]; onPick: (place: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-full text-xs font-bold uppercase tracking-wide text-brand sm:w-32">{label}</span>
      {places.map((p) => (
        <button
          key={p.place}
          type="button"
          onClick={() => onPick(p.place)}
          className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm hover:border-brand hover:bg-brand-tint"
        >
          <span className="font-semibold">{p.place}</span>
        </button>
      ))}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white hover:border-brand"}`}
    >
      {children}
    </button>
  );
}

function TripHeader({ destination, date, count, onChange }: { destination: string; date: string; count: number; onChange: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-3 text-white">
      <p className="font-semibold">
        PITX <span aria-hidden>→</span> {destination}
        <span className="ml-2 font-normal opacity-80">
          {dayLabel(date, { weekday: "short", month: "short", day: "numeric" })} · {count} passenger{count === 1 ? "" : "s"}
        </span>
      </p>
      <button type="button" onClick={onChange} className="rounded border border-white/40 px-2 py-0.5 text-xs font-semibold hover:bg-white/10">
        Change
      </button>
    </div>
  );
}

function TripSummary({ db, trip, onChange }: { db: Db; trip: Trip; onChange?: () => void }) {
  const route = db.routes.find((r) => r.id === trip.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const bus = db.buses.find((b) => b.id === trip.busId);
  const busType = db.busTypes.find((b) => b.id === bus?.busTypeId);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-3 text-white">
      <span className="flex h-11 w-[4.5rem] items-center justify-center rounded-md bg-white p-1">
        <CompanyLogo company={company} className="h-full w-full text-xs font-bold text-brand" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          PITX <span aria-hidden>→</span> {placeOf(route?.description)} · {time12(trip.time)}
        </p>
        <p className="text-xs opacity-80">
          {dayLabel(trip.date, { weekday: "short", month: "short", day: "numeric" })} · {properCase(company?.name)} · {trip.tripNo} ·{" "}
          {bus?.busClass ?? busType?.description ?? ""} · {trip.bay || "Bay to follow"}
        </p>
      </div>
      {onChange && (
        <button type="button" onClick={onChange} className="rounded border border-white/40 px-2 py-0.5 text-xs font-semibold hover:bg-white/10">
          Change trip
        </button>
      )}
    </div>
  );
}

function OrderSummary({
  db,
  trip,
  passengers,
  fareOf,
  regular,
  insurance,
  savings,
  total,
}: {
  db: Db;
  trip: Trip;
  passengers: PassengerInput[];
  fareOf: (p: PassengerInput) => number;
  regular: number;
  insurance: number;
  savings: number;
  total: number;
}) {
  return (
    <aside className="h-fit space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <p className="section-head normal-case">Your booking</p>
      <TripSummary db={db} trip={trip} />
      <ul className="divide-y divide-slate-100 text-sm">
        {passengers
          .slice()
          .sort((a, b) => a.seatNo - b.seatNo)
          .map((p) => (
            <li key={p.seatNo} className="py-2">
              <div className="flex justify-between">
                <span className="font-semibold">
                  Seat {p.seatNo} · {p.passengerName || "No name yet"}
                </span>
                <span>{peso(regular)}</span>
              </div>
              {fareOf(p) < regular && (
                <div className="flex justify-between text-xs text-green-700">
                  <span>{FARE_INFO[p.fareType].label} fare applied (ID verified by PITX)</span>
                  <span>−{peso(regular - fareOf(p))}</span>
                </div>
              )}
              {insurance > 0 && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Passenger insurance</span>
                  <span>{peso(insurance)}</span>
                </div>
              )}
            </li>
          ))}
      </ul>
      <div className="flex justify-between text-xs text-slate-500">
        <span>Seats</span>
        <span className="font-semibold text-slate-700">
          {passengers
            .map((p) => p.seatNo)
            .sort((a, b) => a - b)
            .join(", ")}
        </span>
      </div>
      {savings > 0 && (
        <div className="flex justify-between text-sm font-semibold text-green-700">
          <span>Total discount</span>
          <span>−{peso(savings)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
        <span className="text-sm">Total to pay</span>
        <span className="text-2xl font-bold text-brand">{peso(total)}</span>
      </div>
    </aside>
  );
}

type Booked = { ticket: Db["tickets"][number]; trip?: Trip };

/** The PITX booths that sell a trip's route, e.g. "TB1 (2F) or TB4 (2F)". */
function boothsFor(db: Db, trip: Trip): string {
  const route = db.routes.find((r) => r.id === trip.routeId);
  const bus = db.buses.find((b) => b.id === trip.busId);
  const booths = route
    ? db.counters.filter((c) => !c.kiosk && c.status === "Active" && boothServes(c, route.description.replace(/^PITX to /, ""), bus))
    : [];
  return booths.length ? booths.map((c) => `${c.code}${c.floor ? ` (${floorShort(c.floor)})` : ""}`).join(" or ") : "the ticket booths";
}

/** "Fri, Nov 27, 2:30 PM" in Manila time. */
function clockText(ms: number): string {
  return new Date(ms).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Cash reservations in My trips (entry 45): open ones to pay at the booth, then expired or cancelled. */
function ReservationCard({ db, r, now }: { db: Db; r: Reservation; now: number }) {
  const trip = db.trips.find((t) => t.id === r.tripId);
  const route = db.routes.find((x) => x.id === trip?.routeId);
  const company = db.companies.find((c) => c.id === route?.companyId);
  const state = reservationState(r, now);
  const total = route
    ? r.passengers.reduce((sum, p) => sum + computeFare(route, p.fareType) + db.settings.insurancePrice, 0)
    : 0;
  const tone = state === "Open" ? "bg-amber-100 text-amber-900" : "bg-slate-200 text-slate-700";
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex gap-3 p-3">
        <span className="w-16 shrink-0 border-r border-dashed border-slate-300 pr-3 text-center">
          <span className="block text-[11px] font-semibold text-slate-500">{trip ? dayLabel(trip.date, { month: "short" }) : ""}</span>
          <span className="block text-2xl font-bold leading-none">{trip ? dayLabel(trip.date, { day: "numeric" }) : ""}</span>
          <span className="block text-[11px] text-slate-500">{trip ? time12(trip.time) : ""}</span>
        </span>
        {/* The bus company's logo on each trip (entry 98). */}
        <span className="shrink-0 self-center">
          <CompanyMark company={company} size={48} />
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate font-semibold">PITX → {placeOf(route?.description)}</span>
            <span className={`shrink-0 rounded px-1.5 text-[11px] font-semibold ${tone}`}>
              {state === "Open" ? "Pay at the booth" : state}
            </span>
          </span>
          <span className="block truncate text-xs text-slate-600">
            {properCase(company?.name)} · Pax No. {r.passengers.map((p) => p.seatNo).join(", ")} ·{" "}
            {r.passengers.map((p) => p.passengerName).join(", ")}
          </span>
          <span className="block text-xs text-slate-500">
            Reference no. <b className="font-mono text-slate-800">{r.ref}</b> · {peso(total)} cash
          </span>
          {state === "Open" && <span className="block text-[11px] text-slate-500">Show this to the teller. They take the cash and print your ticket.</span>}
          {state === "Open" && trip && (
            <span className="mt-1 block text-xs text-slate-700">
              Pay at <b>{boothsFor(db, trip)}</b> by <b>{clockText(Date.parse(r.payBy))}</b>. Not paid by then, the seats go back on sale.
            </span>
          )}
        </span>
      </div>
      {state === "Open" && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs">
          <span className="text-slate-500">Nothing paid yet, so nothing to refund.</span>
          <button
            type="button"
            className="rounded border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
            onClick={() => {
              if (!window.confirm(`Cancel reservation ${r.ref}? The seats go back on sale.`)) return;
              const problem = cancelReservation(r.id);
              if (problem) window.alert(problem);
            }}
          >
            Cancel reservation
          </button>
        </div>
      )}
    </div>
  );
}

function MyTrips({
  db,
  upcoming,
  past,
  reservations,
  onBook,
  now,
}: {
  db: Db;
  upcoming: Booked[];
  past: Booked[];
  reservations: Reservation[];
  onBook: () => void;
  now: number;
}) {
  const phone = useIsPhone();
  const [tab, setTab] = useState<"up" | "past">("up");
  const open = reservations.filter((r) => reservationState(r, now) === "Open");
  const closed = reservations.filter((r) => reservationState(r, now) !== "Open");
  const ticketCard = ({ ticket, trip }: Booked, isUpcoming: boolean) => {
    const route = db.routes.find((r) => r.id === trip?.routeId);
    const company = db.companies.find((c) => c.id === route?.companyId);
    const tone =
      ticket.status === "Ticketed"
        ? "bg-green-100 text-green-800"
        : ticket.status === "Boarded"
          ? "bg-slate-200 text-slate-700"
          : "bg-red-100 text-red-800";
    // Cancel from My trips (entry 43), before the refund cutoff.
    const cancel = isUpcoming ? passengerCancelPlan(db, ticket, now) : null;
    return (
      <div key={ticket.id} className="rounded-xl border border-slate-200 bg-white hover:border-brand">
        <Link href={ticketHref(ticket.id)} className="flex gap-3 p-3">
          <span className="w-16 shrink-0 border-r border-dashed border-slate-300 pr-3 text-center">
            <span className="block text-[11px] font-semibold text-slate-500">{trip ? dayLabel(trip.date, { month: "short" }) : ""}</span>
            <span className="block text-2xl font-bold leading-none">{trip ? dayLabel(trip.date, { day: "numeric" }) : ""}</span>
            <span className="block text-[11px] text-slate-500">{trip ? time12(trip.time) : ""}</span>
          </span>
          {/* The bus company's logo on each trip (entry 98). */}
          <span className="shrink-0 self-center max-sm:hidden">
            <CompanyMark company={company} size={48} />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold">PITX → {placeOf(route?.description)}</span>
              <span className={`shrink-0 rounded px-1.5 text-[11px] font-semibold ${tone}`}>{ticket.status === "Voided" ? "Refunded" : ticket.status}</span>
            </span>
            <span className="flex items-center gap-2 truncate text-xs text-slate-600">
              {/* Phone (entry 122): the logo sits small beside the operator name. */}
              <span className="shrink-0 sm:hidden">
                <CompanyMark company={company} size={24} />
              </span>
              <span className="truncate">
                {properCase(company?.name)} · {seatLabel(ticket)} {ticket.seatNo} · {ticket.passengerName}
              </span>
            </span>
            <span className="block text-xs text-slate-500">
              {ticket.bookingRef ?? ticket.ticketNo} · {trip?.bay || "Bay to follow"} · {peso(ticket.fare)}{" "}
              {ticket.fareType !== "Adult" ? `(${ticket.fareType})` : ""}
            </span>
            {ticket.status === "Voided" && (
              <span className="block text-xs text-red-700">
                {ticket.refundCategory ?? "Refunded"}: {peso(ticket.refundAmount ?? ticket.fare)} back to your{" "}
                {paymentLabel(ticket.refundMethod ?? ticket.paymentMethod)}
              </span>
            )}
            <span className="mt-1 block text-xs font-semibold text-brand">View e-ticket</span>
          </span>
        </Link>
        {cancel && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs">
            {cancel.block ? (
              <span className="text-slate-500">{cancel.block}</span>
            ) : (
              <>
                <span className="text-slate-600">
                  {ticket.paymentMethod === "Cash" ? `Refund ${peso(cancel.amount)} in cash at the booth` : `Refund ${peso(cancel.amount)} to your ${paymentLabel(ticket.paymentMethod)}`}
                </span>
                <button
                  type="button"
                  className="rounded border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                  onClick={() => {
                    if (!window.confirm(`Cancel seat ${ticket.seatNo} for ${ticket.passengerName}? You get ${peso(cancel.amount)} back and the seat is released.`)) return;
                    const problem = cancelBooking(ticket.id);
                    if (problem) window.alert(problem);
                  }}
                >
                  Cancel trip
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  // Phone (entry 122): Upcoming and Past tabs on a tinted panel, each with its own empty state.
  if (phone) {
    const upCount = open.length + upcoming.length;
    const pastCount = past.length + closed.length;
    const count = tab === "up" ? upCount : pastCount;
    return (
      <div>
        <div role="tablist" aria-label="My trips" className="grid grid-cols-2 gap-1">
          {(
            [
              ["up", "Upcoming", upCount],
              ["past", "Past", pastCount],
            ] as const
          ).map(([key, label, n]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-t-xl border-2 px-3 text-sm font-bold ${
                tab === key ? "border-brand border-b-0 bg-slate-100 text-brand" : "border-transparent text-slate-500"
              }`}
            >
              {label}
              {n > 0 && <span className="ml-1 text-xs font-semibold">({n})</span>}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="space-y-2 rounded-b-2xl rounded-tr-2xl bg-slate-100 p-3 [&>div]:rounded-2xl">
          {count === 0 ? (
            <div className="flex flex-col items-center rounded-2xl bg-white px-4 py-8 text-center">
              <BusArt />
              <p className="mt-3 text-lg font-bold text-slate-900">{tab === "up" ? "No upcoming trips" : "No past trips"}</p>
              <p className="mb-4 text-sm text-slate-500">
                {tab === "up" ? "Book a bus from PITX and your e-tickets show up here." : "Trips you've taken, cancelled or had refunded show up here."}
              </p>
              <button type="button" onClick={onBook} className="w-full rounded-xl bg-brand px-4 py-3 text-base font-bold text-white">
                Book a trip
              </button>
            </div>
          ) : tab === "up" ? (
            <>
              {open.map((r) => (
                <ReservationCard key={r.id} db={db} r={r} now={now} />
              ))}
              {upcoming.map((b) => ticketCard(b, true))}
            </>
          ) : (
            <>
              {past.map((b) => ticketCard(b, false))}
              {closed.map((r) => (
                <ReservationCard key={r.id} db={db} r={r} now={now} />
              ))}
            </>
          )}
        </div>
      </div>
    );
  }

  if (upcoming.length + past.length + reservations.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="font-semibold">No trips yet</p>
        <p className="mb-3 text-sm text-slate-500">Your e-tickets show up here once you book.</p>
        <button type="button" onClick={onBook} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">
          Book a trip
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {open.length > 0 && (
        <section className="space-y-2">
          <p className="section-head normal-case">Reserved, pay in cash at the booth</p>
          <div className="grid grid-cols-1 gap-2">
            {open.map((r) => (
              <ReservationCard key={r.id} db={db} r={r} now={now} />
            ))}
          </div>
        </section>
      )}
      {upcoming.length > 0 && (
        <section className="space-y-2">
          <p className="section-head normal-case">Upcoming</p>
          <div className="grid grid-cols-1 gap-2">{upcoming.map((b) => ticketCard(b, true))}</div>
        </section>
      )}
      {past.length > 0 && (
        <section className="space-y-2">
          <p className="section-head normal-case">Past and cancelled</p>
          <div className="grid grid-cols-1 gap-2">{past.map((b) => ticketCard(b, false))}</div>
        </section>
      )}
      {closed.length > 0 && (
        <section className="space-y-2">
          <p className="section-head normal-case">Expired and cancelled reservations</p>
          <div className="grid grid-cols-1 gap-2">
            {closed.map((r) => (
              <ReservationCard key={r.id} db={db} r={r} now={now} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** A simple PITX-blue bus for the My Trips empty state (entry 122). Our own drawing. */
function BusArt() {
  return (
    <svg width="120" height="84" viewBox="0 0 120 84" aria-hidden="true">
      <ellipse cx="60" cy="78" rx="46" ry="4" fill="#e2e8f0" />
      <rect x="14" y="10" width="92" height="58" rx="12" fill="#002060" />
      <rect x="22" y="18" width="76" height="24" rx="5" fill="#dbeafe" />
      <line x1="47" y1="18" x2="47" y2="42" stroke="#002060" strokeWidth="3" />
      <line x1="73" y1="18" x2="73" y2="42" stroke="#002060" strokeWidth="3" />
      <rect x="14" y="48" width="92" height="5" fill="#e11d2e" />
      <circle cx="24" cy="59" r="3" fill="#fde68a" />
      <circle cx="96" cy="59" r="3" fill="#fde68a" />
      <circle cx="34" cy="70" r="8" fill="#0f172a" />
      <circle cx="34" cy="70" r="3" fill="#94a3b8" />
      <circle cx="86" cy="70" r="8" fill="#0f172a" />
      <circle cx="86" cy="70" r="3" fill="#94a3b8" />
    </svg>
  );
}

/**
 * "When are you leaving?": a month calendar from today up to a month ahead (entry 43). Days
 * before today, past the last day or with no trips open for booking can't be picked.
 */
function MonthCalendar({
  today,
  last,
  value,
  tripsOn,
  onPick,
  hideEmpty = false,
}: {
  today: string;
  last: string;
  value: string;
  tripsOn: (date: string) => number;
  onPick: (date: string) => void;
  /** A place is picked: the note under the calendar says grey days have no trip there (entry 56). */
  hideEmpty?: boolean;
}) {
  // Every month from today's to the last day's (31 days can touch three months).
  const months: string[] = [];
  for (let d = today; d <= last; d = addDays(d, 1)) if (!months.includes(d.slice(0, 7))) months.push(d.slice(0, 7));
  const [shown, setShown] = useState(() => (months.includes(value.slice(0, 7)) ? value.slice(0, 7) : months[0]));
  const [year, month] = shown.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = first.getUTCDay(); // Sunday first
  const cells = [
    ...Array.from({ length: lead }, () => ""),
    ...Array.from({ length: daysInMonth }, (_, i) => `${shown}-${String(i + 1).padStart(2, "0")}`),
  ];
  const index = months.indexOf(shown);
  const title = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return (
    <div className="max-w-md">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          disabled={index <= 0}
          onClick={() => setShown(months[index - 1])}
          className="rounded px-2 py-1 text-lg font-bold text-brand disabled:text-slate-300"
        >
          ‹
        </button>
        <p className="font-semibold">{title}</p>
        <button
          type="button"
          aria-label="Next month"
          disabled={index >= months.length - 1}
          onClick={() => setShown(months[index + 1])}
          className="rounded px-2 py-1 text-lg font-bold text-brand disabled:text-slate-300"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-slate-500">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <span key={d} className="py-1 font-semibold">
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`blank-${i}`} />;
          const inRange = d >= today && d <= last;
          const trips = inRange ? tripsOn(d) : 0;
          const on = d === value;
          // No trip that day: grey cell marked "No trip" (entry 56; entry 55 hid them).
          const noTrip = inRange && trips === 0;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={`${dayLabel(d, { weekday: "long", month: "long", day: "numeric" })}${inRange ? (trips ? `, ${trips} trips` : ", no trip") : ""}`}
              disabled={!inRange || trips === 0}
              onClick={() => onPick(d)}
              className={`flex h-10 flex-col items-center justify-center rounded-lg border text-sm disabled:cursor-not-allowed ${
                noTrip
                  ? "border-slate-200 bg-slate-100 text-slate-400 opacity-70"
                  : !inRange
                    ? "border-transparent text-slate-300"
                    : on
                      ? "border-brand bg-brand font-bold text-white"
                      : "border-slate-200 bg-white hover:border-brand"
              }`}
            >
              <span className={`leading-none ${noTrip ? "line-through" : ""}`}>{Number(d.slice(8))}</span>
              {noTrip ? (
                <span className="text-[9px] font-semibold leading-none">No trip</span>
              ) : (
                d === today && <span className={`text-[9px] leading-none ${on ? "text-white" : "text-brand"}`}>Today</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">Up to a month ahead. {hideEmpty ? "Grey days have no trip to this place." : "Grey days have no trips open for booking."}</p>
    </div>
  );
}
