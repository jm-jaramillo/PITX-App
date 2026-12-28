"use client";

/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CompanyMark } from "@/components/company-logo";
import { DataSource, DemoNotice } from "@/components/page-title";
import { ShiftBadge, ShiftGate, ShiftLock, useShiftLock } from "@/components/shift-gate";
import { dateTimeManila, properCase } from "@/lib/format";
import { companyIdForOperator, loadLive, loadOperatorLogos } from "@/lib/live";
import { asset } from "@/lib/paths";
import { SAMPLE_OPERATORS } from "@/lib/operator-routes";
import { moduleHomeUrl, onPortalSite, portalUrl, portalUser, type PortalUser } from "@/lib/portal";
import { ASK_FOR_PASSWORDS } from "@/lib/sign-in";
import { BoardSlicer } from "@/components/board-slicer";
import { PassengerAccess } from "@/components/passenger-account";
import { accountName, forgetGuestData, useAccounts } from "@/lib/accounts";
import { usePhoneTables } from "@/lib/phone-tables";
import { canAccess, homeFor, isCompanyRole, NAV, sells } from "@/lib/roles";
import {
  applyCompanyLogos,
  companyTellers,
  openShift,
  getDb,
  replaceData,
  resetDemoData,
  restoreSampleData,
  saveRecord,
  signIn,
  signOut,
  storageFull,
  topUpSessionCompany,
  tellerLabel,
  tellerShort,
  tripCompanyId,
  useDb,
  useHydrated,
} from "@/lib/store";
import { ROLES, type Db, type Role, type Session } from "@/lib/types";
import PITX_ICONS from "@/lib/pitx-icons.json";

// Same sidebar icons as Trip Scheduling and TOS (docs/shared/platform.js ICONS).
type IconName = keyof typeof PITX_ICONS;
/** Pages a guest passenger doesn't get: no discount ID or saved details (entry 120), no trip history (entry 121). */
const GUEST_HIDDEN = ["/discount-id", "/account", "/my-trips"];

const NAV_ICONS: Record<string, IconName> = {
  "/": "overview",
  "/book": "bus",
  "/my-trips": "check",
  "/discount-id": "user",
  "/account": "user",
  "/id-review": "users",
  "/pos": "bus",
  "/my-sales": "check",
  "/close": "check",
  "/collection": "chart",
  "/tellers": "user",
  "/timekeeping": "calendar",
  "/scan": "check",
  "/teller-profiles": "user",
  "/monitor": "bays",
  "/manifest": "users",
  "/availability": "calendar",
  "/reports": "chart",
  "/fees": "building",
};

function Icon({ name }: { name: IconName }) {
  return <span className="icon" dangerouslySetInnerHTML={{ __html: PITX_ICONS[name] }} />;
}

/** Short labels for the passenger tab bar on phones (entry 122). */
const TAB_LABELS: Record<string, string> = {
  "/book": "Book",
  "/my-trips": "My Trips",
  "/discount-id": "Discount ID",
  "/account": "Account",
  "/availability": "Availability",
};

/**
 * Passenger tab bar, phones only (entry 122): in place of the side menu. Guests get only the
 * pages they can open. Hidden during booking steps, where the total bar sits (globals.css).
 */
function PassengerTabs({ session, pathname }: { session: Session; pathname: string }) {
  const items = NAV.filter((item) => item.roles.includes("Passenger") && !(session.guest && GUEST_HIDDEN.includes(item.href)));
  return (
    <nav className="pax-tabs no-print" aria-label="Passenger menu">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={pathname.startsWith(item.href) ? "page" : undefined}>
          <Icon name={NAV_ICONS[item.href] ?? "overview"} />
          {TAB_LABELS[item.href] ?? item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Short labels for the staff tab bar on phones (entry 123). */
const STAFF_TAB_LABELS: Record<string, string> = {
  "/id-review": "ID Check",
  "/pos": "Ticketing",
  "/availability": "Availability",
  "/scan": "Scan",
  "/monitor": "Monitoring",
  "/teller-profiles": "Booths",
};

/**
 * Staff tab bar, phones only (entry 123): the role's first pages, and "More" for the full
 * menu. The look is .phone-tabs in docs/shared/styles.css, the same as Trip Scheduling and TOS.
 */
function StaffTabs({ role, pathname, onMore }: { role: Role; pathname: string; onMore: () => void }) {
  const items = NAV.filter((item) => item.roles.includes(role));
  const shown = items.length > 5 ? items.slice(0, 4) : items;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <nav className="phone-tabs no-print" aria-label="Main">
      {shown.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}>
          <Icon name={NAV_ICONS[item.href] ?? "overview"} />
          {STAFF_TAB_LABELS[item.href] ?? item.label}
        </Link>
      ))}
      {shown.length < items.length && (
        <button type="button" onClick={onMore} aria-current={shown.some((item) => isActive(item.href)) ? undefined : "page"}>
          <span className="icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </span>
          More
        </button>
      )}
    </nav>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length ? (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase() : "?";
}

// Real PITX data: read once per page load, and again on "Refresh from PITX".
type LiveState = "idle" | "loading" | "loaded" | "empty";
let liveState: LiveState = "idle";

// Which data everyone works with, Passenger included (entry 96): Trip Scheduling's approved
// trips by default. The data tag beside each page title switches this browser to the demo data
// (the sample month, with sales and passengers to test with) and back.
const DATA_KEY_V = "pitx-tms-data-96"; // a choice made before entry 96 starts over on live data
function dataChoice(): "sample" | "pitx" {
  try {
    return localStorage.getItem(DATA_KEY_V) === "sample" ? "sample" : "pitx";
  } catch {
    return "pitx";
  }
}
function setDataChoice(choice: "sample" | "pitx") {
  try {
    localStorage.setItem(DATA_KEY_V, choice);
  } catch {
    // Storage blocked: the choice lasts this page only.
  }
}

// Operator logos from Trip Scheduling, read once per page load (entry 50).
let logosRead = false;

async function refreshLive(setState: (state: LiveState) => void, user: PortalUser | null) {
  liveState = "loading";
  setState(liveState);
  const result = await loadLive(getDb());
  // An operator with no approved trips of its own gets the sample month, where its company
  // has trips to test with, never another operator's trips (entry 81).
  const company = result && user && isOperator(user) ? operatorCompanyId(result.db, user, false) : undefined;
  const own = !result || !user || !isOperator(user) || (!!company && result.db.trips.some((t) => tripCompanyId(result.db, t) === company));
  if (result && own) {
    replaceData(result.db);
    liveState = "loaded";
  } else {
    // Nothing approved to read: back to the sample month, not data an earlier sign-in left here.
    if (getDb().source === "pitx") restoreSampleData();
    liveState = "empty";
  }
  setState(liveState);
}

// An operator account on the portal (profiles.role = operator, e.g. genesis-ops) is a bus
// company: Operator Admin (or Teller, to see the counter view), for its own company only.
const isOperator = (user: PortalUser | null) => user?.role === "operator";

const letters = (text: string | undefined) => (text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * The operator's own company: by operator id (real PITX data), else by name, else by the
 * Trip Scheduling account ("dltb.ops" is DLTB), else by the distinctive words in the name.
 */
// No name guessing on approved trips (entry 81): a near match could be another operator.
function operatorCompanyId(db: Db, user: PortalUser, guess = db.source !== "pitx"): string | undefined {
  const byId = user.operatorId ? companyIdForOperator(user.operatorId) : "";
  const name = letters(user.name);
  const account = SAMPLE_OPERATORS.find(
    (o) => letters(o.name) === name || letters(o.username.replace(/\.ops$/, "")) === name.replace(/OPS$/, ""),
  );
  return (
    db.companies.find((c) => c.id === byId) ??
    db.companies.find((c) => letters(c.name) === name || letters(c.description) === name) ??
    db.companies.find((c) => !!account && c.id === `co-${account.code}`) ??
    (guess ? bestNameMatch(db.companies, user.name) : undefined)
  )?.id;
}

const GENERIC = new Set(["INC", "CORP", "CORPORATION", "COMPANY", "TRANSPORT", "TRANSPORTATION", "TRANSIT", "LINER", "LINES", "LINE", "BUS", "TOURS", "TRAVEL", "EXPRESS", "SERVICE", "SERVICES", "PHILS", "AUTO", "THE", "AND"]);
const words = (text: string | undefined) =>
  new Set((text ?? "").toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w.length >= 4 && !GENERIC.has(w)));

/** The one company sharing the most distinctive words with the name, if there is exactly one. */
function bestNameMatch(companies: Db["companies"], name: string) {
  const mine = words(name);
  const scored = companies
    .map((c) => ({ c, score: [...words(c.name)].filter((w) => mine.has(w)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.length && (scored.length === 1 || scored[0].score > scored[1].score) ? scored[0].c : undefined;
}

/** A session for the portal user in the given demo role, with the first active counter/company. */
function portalSession(db: Db, user: PortalUser, role: Role): Session {
  const operator = isOperator(user);
  // An operator login works as its own Operator Admin, its own Teller, or a Passenger (entry 78),
  // so one account can book online and then see and issue that booking at the booth.
  const sessionRole: Role = operator && !OPERATOR_VIEWS.includes(role) ? "Operator Admin" : role;
  const companyId = !isCompanyRole(sessionRole)
    ? undefined
    : operator
      ? operatorCompanyId(db, user)
      : db.companies.find((c) => c.status === "Active")?.id;
  const counters = countersFor(db, companyId);
  // A Teller works under a name on the company's teller list, e.g. "GNSIS Teller 1".
  const teller = sessionRole === "Teller" && companyId ? companyTellers(db, companyId).find((t) => t.active && !t.closed)?.name : undefined;
  return {
    name: teller ?? user.name,
    account: user.name,
    role: sessionRole,
    counterId: sells(sessionRole)
      ? (counters.find((c) => c.id === db.settings.defaultCounterId) ?? counters[0])?.id
      : undefined,
    companyId,
  };
}

const OPERATOR_VIEWS: Role[] = ["Operator Admin", "Teller", "Passenger"];

/** Active counters a company's Teller may use: those assigned to it, or open to any company. */
function countersFor(db: Db, companyId?: string) {
  return db.counters.filter(
    (c) => c.status === "Active" && (!c.companyIds?.length || !companyId || c.companyIds.includes(companyId)),
  );
}

/** An operator with no company yet in this data gets one, so it never sees other companies. */
function addOperatorCompany(user: PortalUser) {
  const code = user.name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "OPER";
  saveRecord("companies", {
    id: user.operatorId ? companyIdForOperator(user.operatorId) : `op-${code}`,
    code,
    name: user.name,
    registrationNo: "Not set",
    ptuNo: "Not set",
    tin: "Not set",
    ticketCode: code,
    address: "Not set",
    contactPerson: "Not set",
    mobileNo: "Not set",
    status: "Active",
  });
}

/** On the site: which demo role to view as. Replaces the demo's own sign-in. */
function ViewAs({ db, session, user }: { db: Db; session: Session; user: PortalUser }) {
  const router = useRouter();
  return (
    <label style={{ margin: "8px 0" }}>
      View as
      <select
        value={session.role}
        onChange={(e) => {
          // A new role opens on its own home page (entry 79), e.g. Passenger on Book a Trip.
          const next = portalSession(db, user, e.target.value as Role);
          signIn(next);
          router.push(homeFor(next.role));
        }}
      >
        {/* An operator's portal login: its own Operator Admin, Teller or a Passenger (entry 78). */}
        {ROLES.filter((r) => !isOperator(user) || OPERATOR_VIEWS.includes(r)).map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
    </label>
  );
}

/** A passenger without an account (entry 120): regular fares, and no history kept (entry 121). */
function guestSession(base?: Session): Session {
  forgetGuestData();
  return { ...base, name: "Guest", role: "Passenger", passengerId: undefined, guest: true };
}

function SignIn() {
  const db = useDb();
  // The opening screen is the passenger sign-in (entry 120). Staff open their sign-in from the link below it.
  const [staff, setStaff] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Teller");
  const needsCounter = sells(role);
  const needsCompany = isCompanyRole(role);
  const companies = db.companies.filter((c) => c.status === "Active");
  const [companyId, setCompanyId] = useState("");
  const counters = countersFor(db, companyId || undefined);
  const [picked, setCounterId] = useState(db.settings.defaultCounterId);
  // A teller profile sits at one counter of one booth (entry 105), so its booth comes with it.
  const profileBooth = role === "Teller" && companyId && name ? companyTellers(db, companyId).find((t) => t.name === name)?.counterId : undefined;
  const counterId = profileBooth ?? (counters.some((c) => c.id === picked) ? picked : (counters[0]?.id ?? ""));

  function submit(event: FormEvent) {
    event.preventDefault();
    signIn({
      name: role === "Teller" || ASK_FOR_PASSWORDS ? name.trim() : role,
      role,
      counterId: needsCounter ? counterId : undefined,
      companyId: needsCompany ? companyId : undefined,
    });
  }

  return (
    <div className="pax-signin grid min-h-screen content-start sm:content-normal lg:grid-cols-2">
      {/* Phones (entry 122): a short brand band, so the sign-in form shows without scrolling. */}
      <div className="flex flex-col items-center justify-center gap-2 border-b-4 border-accent bg-brand px-6 py-5 text-center sm:gap-6 sm:border-b-8 sm:px-8 sm:py-12 lg:border-r-8 lg:border-b-0">
        <img src={asset("/brand/pitx-stacked-on-dark.png")} alt="PITX, Parañaque Integrated Terminal Exchange" className="w-32 max-w-full sm:w-64 lg:w-80" />
        <p className="text-sm font-semibold text-white sm:text-lg">Centralized Ticketing System</p>
      </div>
      <div className="flex items-start justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:p-6">
        {/* Passengers sign in first; Create account and Continue as guest sit below (entries 119 and 120). */}
        {!staff ? (
          <div className="w-full max-w-2xl space-y-4">
            <p className="rounded bg-brand-tint px-3 py-2 text-xs text-brand">
              {ASK_FOR_PASSWORDS
                ? "Demo sign-in: accounts and their password (as a salted hash) are saved in this browser only. No SMS code yet. The real sign-in will be the PITX App's."
                : "Demo sign-in: no password for now. Accounts are saved in this browser only."}
            </p>
            <PassengerAccess
              onReady={(a) => signIn({ name: accountName(a), role: "Passenger", passengerId: a.id })}
              onGuest={() => signIn(guestSession())}
            />
            <p className="border-t border-slate-200 pt-3 text-center text-sm">
              <button type="button" className="text-slate-500 underline hover:text-brand" onClick={() => setStaff(true)}>
                PITX or bus company staff
              </button>
            </p>
          </div>
        ) : (
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <h1 className="text-2xl font-semibold">Staff sign in</h1>
          <p className="rounded bg-brand-tint px-3 py-2 text-xs text-brand">
            Demo sign-in: pick a role. No name or password for now.
          </p>
          {role !== "Teller" && ASK_FOR_PASSWORDS && (
            <label>
              Name
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label>
            Role
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.filter((r) => r !== "Passenger").map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          {needsCompany && (
            <label>
              Bus company
              <select required value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">Select one</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {properCase(c.name)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* Tellers pick themselves from the operator's Teller Access list (entry 71). */}
          {role === "Teller" && (
            <label>
              Teller
              <select required value={name} disabled={!companyId} onChange={(e) => setName(e.target.value)}>
                <option value="">{companyId ? "Select one" : "Pick the bus company first"}</option>
                {(companyId ? companyTellers(db, companyId).filter((t) => t.active && !t.closed) : [])
                  .map((t) => ({ t, label: tellerLabel(db, t.name, companyId) }))
                  .sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }))
                  .map(({ t, label }) => (
                    <option key={t.name} value={t.name}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {needsCounter && !profileBooth && (
            <label>
              Counter
              <select required value={counterId} onChange={(e) => setCounterId(e.target.value)}>
                {counters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.description}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="w-full rounded bg-accent py-2.5 font-semibold text-white hover:bg-accent-dark">Sign in</button>
          <p className="text-center text-sm">
            <button type="button" className="text-slate-500 underline hover:text-brand" onClick={() => setStaff(false)}>
              Passenger sign in
            </button>
          </p>
        </form>
        )}
      </div>
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const db = useDb();
  const session = db.session;
  const accounts = useAccounts();
  usePhoneTables(!!session && session.role !== "Passenger");
  const counter = db.counters.find((c) => c.id === session?.counterId);
  const company = db.companies.find((c) => c.id === session?.companyId);
  const onSite = onPortalSite();
  const user = onSite ? portalUser() : null;
  // A teller profile sells only with a person on shift (entry 99).
  const onShift = session?.role === "Teller" ? openShift(db) : undefined;
  const { locked, unlock } = useShiftLock(!!onShift);

  // On the site, the portal sign-in is the sign-in: signed out there means back to it.
  // Operators stay on their own company, also after the data is swapped for real PITX data.
  const operatorCompany = user && isOperator(user) ? operatorCompanyId(db, user) : undefined;
  const sameAccount = !!session && !!user && (session.account ?? session.name) === user.name;
  const sessionStale =
    !!user &&
    (!session ||
      !sameAccount ||
      (isOperator(user) &&
        (!OPERATOR_VIEWS.includes(session.role) || (isCompanyRole(session.role) && session.companyId !== operatorCompany))));
  useEffect(() => {
    if (!onSite) return;
    if (!user) {
      location.replace(moduleHomeUrl());
    } else if (isOperator(user) && !operatorCompany) {
      addOperatorCompany(user);
    } else if (sessionStale) {
      // Same person: keep the role they picked. Someone else: start as PITX Admin.
      signIn(portalSession(db, user, sameAccount && session ? session.role : "PITX Admin"));
    }
  }, [onSite, user, session, db, operatorCompany, sessionStale, sameAccount]);

  // A company login always has a trip still to book today (entry 78).
  useEffect(() => {
    if (session?.companyId) topUpSessionCompany();
  }, [session?.companyId]);

  // A page this role can't open goes to the role's home page instead of a dead end (entry 79).
  const blocked = !!session && !canAccess(session.role, pathname);
  useEffect(() => {
    if (blocked && session) router.replace(homeFor(session.role));
  }, [blocked, session, router]);

  // Menus (account, row menus) close on a click outside them or Esc (entry 65).
  useEffect(() => {
    const closeAll = (keep?: Node | null) =>
      document.querySelectorAll<HTMLDetailsElement>("details.row-menu[open]").forEach((d) => {
        if (!keep || !d.contains(keep)) d.open = false;
      });
    const onPointer = (e: PointerEvent) => closeAll(e.target as Node);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeAll();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // On the site, read real PITX trips once per page load (live.ts).
  const [live, setLive] = useState<LiveState>(liveState);
  const [navCollapsed, setNavCollapsed] = useState(() => window.innerWidth < 860);
  const boardOnly = navCollapsed && pathname.startsWith("/availability");
  /** On a phone the menu covers the page: close it after a tap outside or on a link (entry 90). */
  function closeNavOnPhone() {
    if (window.innerWidth <= 860) setNavCollapsed(true);
  }
  /** Opens or closes the menu; the board re-fits its height once the slide ends. */
  function toggleNav() {
    setNavCollapsed((c) => !c);
    setTimeout(() => window.dispatchEvent(new Event("resize")), 250);
  }
  const signedIn = !!session && !!user;
  useEffect(() => {
    if (!onSite || !signedIn || logosRead) return;
    logosRead = true;
    loadOperatorLogos().then(({ byName }) => applyCompanyLogos(byName));
  }, [onSite, signedIn]);
  useEffect(() => {
    if (!onSite || !signedIn) return;
    // Everyone, Passenger included, uses the same data (entries 78, 80): a booking made online
    // is the one the teller sees at the booth. Approved trips unless sample data was chosen.
    if (dataChoice() !== "pitx") {
      if (getDb().source === "pitx") {
        restoreSampleData();
        liveState = "idle"; // choosing PITX data again reads PITX
      }
      return;
    }
    if (liveState !== "idle") return;
    refreshLive(setLive, portalUser());
  }, [onSite, signedIn]);

  if (!session || (onSite && (!user || sessionStale))) {
    return onSite ? <p className="p-6 text-sm text-slate-500">Signing in…</p> : <SignIn />;
  }

  const avatar = initials(session.name);
  // Passenger pages need an account (entry 119), except the Ticket Availability board.
  // A guest (entry 120) books without one, but has no Discount ID or My Account.
  const needsAccount =
    session.role === "Passenger" &&
    !session.guest &&
    !accounts.some((a) => a.id === session.passengerId) &&
    !pathname.startsWith("/availability");
  const guestBlocked = !!session.guest && GUEST_HIDDEN.some((p) => pathname.startsWith(p));
  /** Live (Trip Scheduling) or demo data for this browser (entry 96). */
  function chooseData(choice: "pitx" | "sample") {
    setDataChoice(choice);
    if (choice === "pitx") return refreshLive(setLive, user);
    restoreSampleData();
    liveState = "idle";
    setLive("idle");
  }
  const dataSource = {
    live: db.source === "pitx",
    loading: live === "loading",
    choose: onSite && session.role !== "Passenger" ? chooseData : undefined,
  };
  // Shown under each page title (PageTitle), where TS pages put their callouts.
  const notice =
    db.source === "pitx"
      ? `Approved trips, operators and plates from Trip Scheduling (read ${dateTimeManila(db.loadedAt ?? "")}). Seats follow each approved bus. Fares are placeholders. Sales are saved in this browser only.`
      : live === "empty"
        ? user && isOperator(user)
          ? "Sample data: your company has no approved trips in Trip Scheduling yet, so these are sample trips to test with. Sales are saved in this browser only."
          : "Sample data: no approved trips could be read for your account. Sales are saved in this browser only."
        : onSite
          ? "Demo data: a sample month with sales and passengers to test with. Pick Live data to use Trip Scheduling's approved trips. Sales are saved in this browser only."
          : "Prototype: dummy data saved in this browser only. No real payments yet.";
  // The other PITX App modules are staff tools: a passenger never sees links to them.
  const showModules = onSite && session.role !== "Passenger";

  return (
    <div
      className={`app-shell${session.role === "Teller" ? " touch-ui" : ""}${session.role === "Passenger" ? " passenger-ui" : ""}${
        session.role === "Passenger" && pathname.startsWith("/availability") ? " pax-board" : ""
      }`}
    >
      {/* Phone (entry 90): the open menu sits over the page. Tap the dark area to close it. */}
      {!navCollapsed && (
        <div
          aria-hidden
          onClick={closeNavOnPhone}
          className="no-print fixed inset-0 z-20 bg-black/40 max-sm:z-40 min-[861px]:hidden"
        />
      )}
      <aside className={`sidebar no-print${navCollapsed ? " is-collapsed" : ""}`} id="nav">
        <div className="sidebar-brand">
          <a href={showModules ? portalUrl() : asset(homeFor(session.role))} className="brand-link" aria-label={showModules ? "PITX modules" : "Home"}>
            <img src={onSite ? `${portalUrl()}shared/pitx-logo.webp` : asset("/brand/pitx-horizontal-on-dark.png")} alt="PITX" />
          </a>
          <span className="unit">
            Ticketing
            <br />
            &amp;&nbsp;Boarding
          </span>
        </div>
        <nav className="sidebar-links">
          {showModules && (
            <a href={portalUrl()}>
              <Icon name="overview" />
              All modules
            </a>
          )}
          {NAV.filter((item) => item.roles.includes(session.role) && !(session.guest && GUEST_HIDDEN.includes(item.href))).map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Fragment key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} onClick={closeNavOnPhone}>
                  <Icon name={NAV_ICONS[item.href] ?? "overview"} />
                  {item.label}
                </Link>
                {/* Ticket Availability's slicers open under its link (entry 86). */}
                {active && item.href === "/availability" && (
                  // On a phone the menu covers the board: close it after a pick (entry 88).
                  <BoardSlicer db={db} onPick={() => window.innerWidth < 860 && toggleNav()} />
                )}
              </Fragment>
            );
          })}
        </nav>
      </aside>
      <div className="app-content">
        {/* Ticket Availability with the menu closed: no top bar, the board fills the screen.
            A small menu button stays in the corner to bring both back (entry 87). */}
        {boardOnly && (
          <button
            type="button"
            aria-label="Open menu"
            onClick={toggleNav}
            className="board-menu-btn no-print fixed bottom-4 right-4 z-40 rounded-full bg-[var(--bar)] px-4 py-2.5 text-lg text-white opacity-90 shadow-lg hover:opacity-100 sm:bottom-auto sm:right-auto sm:left-2 sm:top-2 sm:px-3 sm:py-1.5 sm:text-base sm:opacity-70"
          >
            &#9776;
          </button>
        )}
        <div className={`topbar no-print${boardOnly ? " hidden" : ""}`}>
          <button type="button" className="sidebar-toggle" aria-label="Toggle menu" onClick={toggleNav}>
            &#9776;
          </button>
          {/* Passenger phones (entry 122): the PITX logo in the slim top bar, the tabs at the bottom. */}
          {session.role === "Passenger" && (
            <a href={asset(homeFor(session.role))} className="flex min-h-11 shrink-0 items-center rounded-md bg-brand px-2 sm:hidden" aria-label="Home">
              <img src={asset("/brand/pitx-horizontal-on-dark.png")} alt="PITX" className="h-5 w-auto" />
            </a>
          )}
          {/* The operator by logo and full name, not just its code (entry 62). */}
          {company && (
            <div className="flex min-w-0 items-center gap-3">
              <CompanyMark company={company} size={44} />
              {/* On a phone a teller on shift needs the room for the shift badge; the logo stays. */}
              <div className={`min-w-0 leading-tight${onShift ? " max-sm:hidden" : ""}`}>
                <p className="truncate text-base font-semibold text-slate-900">{properCase(company.name)}</p>
                <p className="truncate text-xs text-slate-500">
                  {company.code}
                  {session.role === "Teller" ? ` · ${tellerShort(db, session.name, company.id)}` : counter ? ` · ${counter.code}` : ""}
                </p>
              </div>
            </div>
          )}
          <div className="topbar-right">
            {onShift && !locked && <ShiftBadge db={db} />}
            <details className="row-menu account-menu">
              <summary className="avatar-btn" aria-label="Account">
                {avatar}
              </summary>
              <div className="row-menu-pop account-pop">
                <p className="account-name">{session.role === "Teller" ? tellerLabel(db, session.name, session.companyId) : session.name}</p>
                <p className="account-role">
                  {session.role}
                  {company ? ` · ${company.code}` : ""}
                  {counter ? ` · ${counter.code}` : ""}
                </p>
                {onSite && user && <ViewAs db={db} session={session} user={user} />}
                {/* Live or demo data is picked on the tag beside the page title (entry 96). */}
                {onSite && session.role !== "Passenger" && db.source === "pitx" && (
                  <button type="button" className="btn-link" disabled={live === "loading"} onClick={() => chooseData("pitx")}>
                    {live === "loading" ? "Reading approved trips…" : "Refresh from Trip Scheduling"}
                  </button>
                )}
                {session.role === "PITX Admin" && (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      if (window.confirm("Reset all demo data? Tickets and changes in this browser will be lost.")) {
                        resetDemoData();
                        if (onSite && dataChoice() === "pitx") refreshLive(setLive, user);
                      }
                    }}
                  >
                    Reset demo data
                  </button>
                )}
                {onSite ? (
                  showModules && (
                    <a className="btn-outline" href={portalUrl()}>
                      All modules
                    </a>
                  )
                ) : (
                  <button type="button" className="btn-outline" onClick={signOut}>
                    Sign out
                  </button>
                )}
              </div>
            </details>
          </div>
        </div>
        {/* Ticket Availability is a wall board: it uses the full width of the screen. */}
        <main className={pathname.startsWith("/availability") ? "wrap wrap-full" : "wrap"}>
          {/* The browser refused the save (entry 60): say so instead of losing work silently. */}
          {storageFull() && (
            <div role="alert" className="no-print mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              <b>This browser&apos;s storage is full, so new sales and reservations aren&apos;t being saved.</b> They stay
              until this page reloads or you sign out. {session.role === "PITX Admin" ? "Use Reset demo data in the account menu, " : "Ask the PITX Admin to reset the demo data, "}
              or clear this site&apos;s data in the browser settings.
            </div>
          )}
          {needsAccount ? (
            // The passenger sign-in (entry 120): on the site, View as Passenger lands here too.
            // The availability board stays open.
            <div className="mx-auto max-w-2xl space-y-4">
              <PassengerAccess
                onReady={(a) => signIn({ ...session, name: accountName(a), passengerId: a.id, guest: undefined })}
                onGuest={() => signIn(guestSession(session))}
              />
            </div>
          ) : guestBlocked ? (
            <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
              <h1 className="text-xl font-semibold">Create an account for this</h1>
              <p className="text-sm text-slate-600">
                Guests book at the regular fare, and nothing is saved: no trip history, no details for next time. Create an account to see
                your trips, get trip alerts, verify a student, senior or PWD ID for online discounts, and keep your details.
              </p>
              <button
                type="button"
                className="rounded bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark"
                onClick={() => signIn({ ...session, name: "Passenger", guest: undefined })}
              >
                Sign in or create account
              </button>
            </div>
          ) : session.role === "Teller" && !onShift ? (
            <ShiftGate db={db} />
          ) : locked ? (
            <ShiftLock db={db} onUnlock={unlock} />
          ) : canAccess(session.role, pathname) ? (
            <DataSource.Provider value={dataSource}>
              <DemoNotice.Provider value={notice}>{children}</DemoNotice.Provider>
            </DataSource.Provider>
          ) : (
            <p className="text-sm text-slate-600">
              Your role can&apos;t open this page.{" "}
              <Link className="text-brand underline" href={homeFor(session.role)}>
                Go to your home page
              </Link>
              .
            </p>
          )}
        </main>
      </div>
      {session.role === "Passenger" && !needsAccount && <PassengerTabs session={session} pathname={pathname} />}
      {session.role !== "Passenger" && !boardOnly && <StaffTabs role={session.role} pathname={pathname} onMore={() => setNavCollapsed(false)} />}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  if (!hydrated) return <p className="p-6 text-sm text-slate-500">Loading…</p>;
  return <Shell>{children}</Shell>;
}
