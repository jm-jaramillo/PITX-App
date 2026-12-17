import type { Role } from "./types";

// Five users (team review, 9 Nov; roles reset in entry 70):
//   PITX Admin     runs the module: reports, ticket availability, manifest
//   PITX Cashier   monitors the tellers' counters (open, selling, closed, remitted). No sales data
//   Operator Admin the bus company's admin: sets what its tellers may do, gives the close code,
//                  receives and counts its tellers' cash, decides its tellers' refund and reprint
//                  requests, sets the bus for each trip (entry 71). Does not sell
//   Teller         sells at the company's counter, closes sales and remits to its Operator Admin
//   Passenger      buys online: holds seats, pays, gets the e-ticket
const OPS: Role[] = ["Operator Admin", "Teller"];

// Entry 35: Tickets Sold and Daily Trips are in Reports. Boarding (queue count, gate test),
// Unit Assignment, Master Data and System Parameters are gone: trips, operators, routes and
// vehicles come from Trip Scheduling. Old links redirect (MOVED).
export const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/", label: "Overview", roles: [...OPS, "PITX Admin"] },
  { href: "/book", label: "Book a Trip", roles: ["Passenger"] },
  // Booked trips on their own page (entry 85).
  { href: "/my-trips", label: "My Trips", roles: ["Passenger"] },
  // Discount ID: requested in the app, checked on site by PITX staff, then the owner books discounted online (entries 117, 118).
  { href: "/discount-id", label: "Discount ID", roles: ["Passenger"] },
  // Name, mobile, email and emergency contact, filled in on every booking (entry 119).
  { href: "/account", label: "My Account", roles: ["Passenger"] },
  { href: "/id-review", label: "Discount ID Check", roles: ["PITX Admin", "PITX Cashier"] },
  { href: "/pos", label: "Onsite Ticketing", roles: ["Teller"] },
  // The teller's own sold seats, to refund, reprint or move (entry 103).
  { href: "/my-sales", label: "My Sales", roles: ["Teller"] },
  // Passengers see the same live board, view only (entry 43).
  { href: "/availability", label: "Ticket Availability", roles: [...OPS, "PITX Admin", "PITX Cashier", "Passenger"] },
  { href: "/close", label: "Close Sales", roles: ["Teller"] },
  { href: "/tellers", label: "Teller Access", roles: ["Operator Admin"] },
  // Staff clock in and out with Start and End shift; the operator's time log (entry 107).
  { href: "/timekeeping", label: "Timekeeping", roles: ["Operator Admin"] },
  // Scan boarding pass QRs with a phone camera at the gate (entry 108).
  { href: "/scan", label: "Scan Boarding Pass", roles: ["PITX Cashier"] },
  { href: "/monitor", label: "Teller Monitoring", roles: ["PITX Cashier"] },
  // PITX makes each operator's teller profiles, one per booth account (entry 99).
  { href: "/teller-profiles", label: "Ticket Booth Monitoring", roles: ["PITX Admin"] },
  { href: "/manifest", label: "Manifest", roles: [...OPS, "PITX Admin"] },
  { href: "/reports", label: "Reports", roles: [...OPS, "PITX Admin"] },
  // Terminal Fee Collection (entry 47): the operator's own wallet and dispatch fees.
  { href: "/fees", label: "Terminal Fees", roles: ["Operator Admin", "PITX Admin"] },
];

/** Old pages merged into others, and where they open now. */
export const MOVED: Record<string, string> = {
  "/trips": "/reports",
  "/tickets": "/reports",
  "/boarding": "/manifest",
  "/queue": "/manifest",
  "/validate": "/manifest",
  "/master": "/",
  "/settings": "/",
  "/collection": "/reports",
  // Bus Assignment (entry 95): the unit comes from Trip Scheduling.
  "/units": "/",
  // Rules (entry 95): refunds, reprints and closing follow fixed rules, and cash reservations stopped in entry 81.
  "/approvals": "/",
};

/** Bus company staff only see their own company's data. */
export function isCompanyRole(role: Role): boolean {
  return role === "Operator Admin" || role === "Teller";
}

/** Sells, refunds and reprints at a counter. Tellers only (entry 70). */
export function sells(role: Role | undefined): boolean {
  return role === "Teller";
}

/** Sets the unit (bus) for a trip. */
export function setsUnits(role: Role | undefined): boolean {
  return role === "Operator Admin";
}

export function canAccess(role: Role, pathname: string): boolean {
  const trimmed = pathname.replace(/\/$/, "") || "/";
  // Passes are opened from POS, Tickets and Manifest, so they follow the Manifest roles.
  // A passenger opens their own e-tickets (the ticket page checks it is theirs).
  if ((trimmed === "/ticket" || trimmed === "/ticket-group") && role === "Passenger") return true;
  const path = trimmed === "/ticket" || trimmed === "/ticket-group" ? "/manifest" : trimmed;
  const item = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
  return item ? item.roles.includes(role) : true;
}

export function homeFor(role: Role): string {
  return NAV.find((n) => n.roles.includes(role))?.href ?? "/";
}
