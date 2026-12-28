import { useSyncExternalStore } from "react";
import { ASK_FOR_PASSWORDS } from "./sign-in";

// Passenger accounts (entry 119). A passenger creates an account once, then signs in to book.
// Their name, mobile, email and emergency contact fill in every booking from then on.
// Demo only: kept in this browser under its own key, so a data reset or a switch between
// live and sample data never deletes accounts. No password yet: the real sign-in will be the
// PITX App's own (Supabase Auth), see migration 202612171000_ticketing_passenger_accounts.sql.
// Privacy: the emergency contact is shown to the passenger only. It never goes on a boarding
// pass, manifest, report or export.
// Passwords (entry 121): demo only. Never kept as typed: a PBKDF2-SHA256 hash with a random salt
// (WebCrypto). The real sign-in is Supabase Auth, which keeps the password, not our tables.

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
  // Entry 121. Accounts made before have none and set one at their next sign-in.
  passwordHash?: string; // base64 PBKDF2-SHA256
  passwordSalt?: string; // base64, 16 random bytes
}

export type AccountInput = Omit<PassengerAccount, "id" | "createdAt" | "updatedAt" | "passwordHash" | "passwordSalt">;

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

const PBKDF2_ROUNDS = 150_000;
const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: PBKDF2_ROUNDS }, key, 256);
  return b64(bits);
}

async function newHash(password: string): Promise<{ passwordHash: string; passwordSalt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { passwordHash: await hashPassword(password, salt), passwordSalt: b64(salt) };
}

async function passwordMatches(a: PassengerAccount, password: string): Promise<boolean> {
  if (!a.passwordHash || !a.passwordSalt) return false;
  const hash = await hashPassword(password, unb64(a.passwordSalt));
  // Same length always (base64 of 32 bytes); compare every character.
  let diff = hash.length ^ a.passwordHash.length;
  for (let i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ a.passwordHash.charCodeAt(i);
  return diff === 0;
}

/** What's wrong with a new password, or null: 8 or more characters, a letter and a number. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 8) return "Use at least 8 characters for your password.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Your password needs at least one letter and one number.";
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}

export async function createAccount(input: AccountInput, password: string, confirm: string): Promise<{ account?: PassengerAccount; error?: string }> {
  const a = clean(input);
  const error = problem(a) ?? (ASK_FOR_PASSWORDS ? passwordProblem(password, confirm) : null);
  if (error) return { error };
  const account: PassengerAccount = { ...a, ...(ASK_FOR_PASSWORDS ? await newHash(password) : {}), id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  write([...read(), account]);
  return { account };
}

/** Made-up account for trying the passenger pages while no password is asked (entry 124). */
export function openSampleAccount(): PassengerAccount {
  const id = "sample-passenger";
  const existing = accountById(id);
  if (existing) return existing;
  const account: PassengerAccount = {
    id,
    first: "Sample",
    middle: "",
    last: "Passenger",
    mobile: "9170000001",
    email: "",
    emergency: { name: "Sample Contact", relationship: "Relative", mobile: "9170000002" },
    createdAt: new Date().toISOString(),
  };
  write([...read(), account]);
  return account;
}

const WRONG = "Mobile, email or password is incorrect.";

/**
 * Sign in with mobile or email and password (entry 121). One message for an unknown account
 * and a wrong password. An account from before 121 has no password: it must set one first.
 */
export async function signInAccount(mobileOrEmail: string, password: string): Promise<{ account?: PassengerAccount; setPassword?: PassengerAccount; error?: string }> {
  const account = findAccount(mobileOrEmail);
  if (!account) return { error: WRONG };
  if (!account.passwordHash) return { setPassword: account };
  return (await passwordMatches(account, password)) ? { account } : { error: WRONG };
}

/** Sets the first password of an account made before entry 121. */
export async function setFirstPassword(id: string, password: string, confirm: string): Promise<{ account?: PassengerAccount; error?: string }> {
  const current = accountById(id);
  if (!current) return { error: "Account not found." };
  if (current.passwordHash) return { error: "This account already has a password. Sign in with it." };
  const error = passwordProblem(password, confirm);
  if (error) return { error };
  const account = { ...current, ...(await newHash(password)), updatedAt: new Date().toISOString() };
  write(read().map((x) => (x.id === id ? account : x)));
  return { account };
}

/** Change password on My Account: the current one first. */
export async function changePassword(id: string, currentPassword: string, password: string, confirm: string): Promise<string | null> {
  const current = accountById(id);
  if (!current) return "Account not found. Sign in again.";
  if (!(await passwordMatches(current, currentPassword))) return "Your current password is incorrect.";
  const error = passwordProblem(password, confirm);
  if (error) return error;
  const account = { ...current, ...(await newHash(password)), updatedAt: new Date().toISOString() };
  write(read().map((x) => (x.id === id ? account : x)));
  return null;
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

// Guests keep no history (entry 121): no emergency contact, no My Trips. Removes what entry 120
// kept in this browser for guests, so nothing about a past guest stays.
const OLD_GUEST_KEYS = ["pitx-ticketing-guest-emergency", "pitx-ticketing-guest-refs"];
export const GUEST_PASS = "pitx-ticketing-guest-pass"; // The group just paid, this tab only, until they leave it

export function forgetGuestData() {
  try {
    OLD_GUEST_KEYS.forEach((k) => {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    });
    sessionStorage.removeItem(GUEST_PASS);
  } catch {}
}
