import type { Role } from "./types";

// Five users (team review, 9 Nov; roles reset in entry 70):
//   PITX Admin     runs the module: approvals, reports, ticket availability, manifest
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
  { href: "/pos", label: "POS Ticketing", roles: ["Teller"] },
  // Passengers see the same live board, view only (entry 43).
  { href: "/availability", label: "Ticket Availability", roles: [...OPS, "PITX Admin", "Passenger"] },
  { href: "/close", label: "Close Sales", roles: ["Teller"] },
  // The teller's cash goes to their own Operator Admin (entry 70).
  { href: "/collection", label: "Teller Remittance", roles: ["Operator Admin"] },
  { href: "/tellers", label: "Teller Access", roles: ["Operator Admin"] },
  { href: "/monitor", label: "Teller Monitor", roles: ["PITX Cashier"] },
  { href: "/manifest", label: "Manifest", roles: [...OPS, "PITX Admin"] },
  // Operators decide their own tellers' requests; PITX Admin sees them and sets the rules (entry 71).
  { href: "/approvals", label: "Approvals", roles: ["Operator Admin", "PITX Admin"] },
  { href: "/units", label: "Bus Assignment", roles: ["Operator Admin"] },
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
