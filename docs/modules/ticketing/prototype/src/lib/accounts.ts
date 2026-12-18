import { useSyncExternalStore } from "react";

// Passenger accounts (entry 119). A passenger creates an account once, then signs in to book.
// Their name, mobile, email and emergency contact fill in every booking from then on.
// Demo only: kept in this browser under its own key, so a data reset or a switch between
// live and sample data never deletes accounts. No password yet: the real sign-in will be the
// PITX App's own (Supabase Auth), see migration 202612171000_ticketing_passenger_accounts.sql.
// Privacy: the emergency contact is shown to the passenger only. It never goes on a boarding
// pass, manifest, report or export.

const KEY = "pitx-ticketing-passenger-accounts";

export interface EmergencyContact {
  name: string;
  relationship: string;
  mobile: string; // 10 digits after +63, e.g. 9171234567
}

export interface PassengerAccount {
  id: string;
  first: string;
  middle: string;
  last: string;
  mobile: string; // 10 digits after +63
  email: string; // optional
  emergency: EmergencyContact;
  createdAt: string; // ISO
  updatedAt?: string;
}

export type AccountInput = Omit<PassengerAccount, "id" | "createdAt" | "updatedAt">;

export const RELATIONSHIPS = ["Parent", "Spouse or partner", "Child", "Sibling", "Relative", "Friend", "Guardian", "Other"];

let cache: PassengerAccount[] | null = null;
const listeners = new Set<() => void>();
const EMPTY: PassengerAccount[] = [];

function read(): PassengerAccount[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) ?? "[]") as PassengerAccount[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: PassengerAccount[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the account lasts until the page reloads.
  }
  listeners.forEach((l) => l());
}

export function useAccounts(): PassengerAccount[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => EMPTY,
  );
}

export function accountById(id: string | undefined): PassengerAccount | undefined {
  return id ? read().find((a) => a.id === id) : undefined;
}

export const accountName = (a: Pick<PassengerAccount, "first" | "middle" | "last">) =>
  [a.first, a.middle, a.last].map((x) => x.trim()).filter(Boolean).join(" ");

/** The 10 digits after +63, from "0917 123 4567", "+63 917...", "917..." or "63917...". */
export function nationalMobile(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (digits.startsWith("63") && digits.length === 12) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) return digits.slice(1);
  return digits;
}

/** "9171234567" as "0917 123 4567". */
export function showMobile(national: string): string {
  return national ? `0${national.slice(0, 3)} ${national.slice(3, 6)} ${national.slice(6)}` : "";
}

const MOBILE = /^9\d{9}$/;
const EMAIL = /^\S+@\S+\.\S+$/;

function clean(input: AccountInput): AccountInput {
  return {
    first: input.first.trim(),
    middle: input.middle.trim(),
    last: input.last.trim(),
    mobile: nationalMobile(input.mobile),
    email: input.email.trim().toLowerCase(),
    emergency: {
      name: input.emergency.name.trim(),
      relationship: input.emergency.relationship.trim(),
      mobile: nationalMobile(input.emergency.mobile),
    },
  };
}

/** What's wrong with the details, or null when they're fine. */
function problem(a: AccountInput, selfId?: string): string | null {
  if (!a.first || !a.last) return "Enter your first and last name.";
  if (!MOBILE.test(a.mobile)) return "Enter your mobile number like 917 123 4567.";
  if (a.email && !EMAIL.test(a.email)) return "That email address doesn't look right.";
  const others = read().filter((x) => x.id !== selfId);
  if (others.some((x) => x.mobile === a.mobile)) return "An account already uses this mobile number. Sign in instead.";
  if (a.email && others.some((x) => x.email === a.email)) return "An account already uses this email. Sign in instead.";
  if (!a.emergency.name) return "Enter your emergency contact's name.";
  if (!a.emergency.relationship) return "Pick how your emergency contact is related to you.";
  if (!MOBILE.test(a.emergency.mobile)) return "Enter your emergency contact's mobile number like 917 123 4567.";
  if (a.emergency.mobile === a.mobile) return "Your emergency contact needs a different mobile number from yours.";
  return null;
}

export function createAccount(input: AccountInput): { account?: PassengerAccount; error?: string } {
  const a = clean(input);
  const error = problem(a);
  if (error) return { error };
  const account: PassengerAccount = { ...a, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  write([...read(), account]);
  return { account };
}

export function updateAccount(id: string, input: AccountInput): { account?: PassengerAccount; error?: string } {
  const current = accountById(id);
  if (!current) return { error: "Account not found. Sign in again." };
  const a = clean(input);
  const error = problem(a, id);
  if (error) return { error };
  const account: PassengerAccount = { ...current, ...a, updatedAt: new Date().toISOString() };
  write(read().map((x) => (x.id === id ? account : x)));
  return { account };
}

/** The account with this mobile number or email (demo sign-in, no password yet). */
export function findAccount(mobileOrEmail: string): PassengerAccount | undefined {
  const text = mobileOrEmail.trim().toLowerCase();
  if (!text) return undefined;
  if (text.includes("@")) return read().find((a) => a.email === text);
  const mobile = nationalMobile(text);
  return read().find((a) => a.mobile === mobile);
}

// Guest bookings (entry 120): no account, so the emergency contact is typed at booking and kept
// by booking ref, under its own key, never on the tickets. Same privacy rule as accounts.
const GUEST_KEY = "pitx-ticketing-guest-emergency";
// Booking refs this guest found or made, this browser tab only.
const GUEST_REFS = "pitx-ticketing-guest-refs";

/** What's wrong with a guest's emergency contact, or null. */
export function emergencyProblem(e: EmergencyContact, ownMobile: string): string | null {
  const name = e.name.trim();
  const mobile = nationalMobile(e.mobile);
  if (!name) return "Enter your emergency contact's name.";
  if (!e.relationship) return "Pick how your emergency contact is related to you.";
  if (!MOBILE.test(mobile)) return "Enter your emergency contact's mobile number like 917 123 4567.";
  if (mobile === nationalMobile(ownMobile)) return "Your emergency contact needs a different mobile number from yours.";
  return null;
}

export function saveGuestEmergency(bookingRef: string, e: EmergencyContact) {
  try {
    const all = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}") as Record<string, EmergencyContact>;
    all[bookingRef] = { name: e.name.trim(), relationship: e.relationship, mobile: nationalMobile(e.mobile) };
    localStorage.setItem(GUEST_KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the booking still goes through.
  }
}

export function guestRefs(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(GUEST_REFS) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function addGuestRef(ref: string): string[] {
  const next = [...new Set([...guestRefs(), ref])];
  try {
    sessionStorage.setItem(GUEST_REFS, JSON.stringify(next));
  } catch {}
  return next;
}

/** A new guest starts with no found bookings. */
export function clearGuestRefs() {
  try {
    sessionStorage.removeItem(GUEST_REFS);
  } catch {}
}
