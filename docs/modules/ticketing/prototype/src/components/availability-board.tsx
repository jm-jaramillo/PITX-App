"use client";

import { useEffect, useRef, useState } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { properCase, todayManila } from "@/lib/format";
import { asset } from "@/lib/paths";
import { boothServes } from "@/lib/booths";
import { routeGroupOf, routeGroupOfProvince, ROUTE_GROUPS, type RouteGroup } from "@/lib/places";
import { departurePassed, ticketAvailability, tripCompanyId, type AvailabilityStatus } from "@/lib/store";
import type { Db, Trip } from "@/lib/types";

// The Ticket Availability board, in the format of the PIDS screens at the booths: one group
// of routes per screen, a band per destination, then the trips still to leave today.

const RED = "#c1202f";
const NAVY = "#3b3a78";
const MAROON = "#6b1508";

/** What the PIDS legend calls each availability status. */
const BOARD: Record<AvailabilityStatus, { label: string; color: string }> = {
  Available: { label: "Available", color: "#14145a" },
  "Last Few Seats": { label: "Selling Fast", color: "#0f6b1f" },
  "Sold Out": { label: "Not Available", color: "#e00000" },
  "On-Hold": { label: "On Hold", color: "#475569" },
};

const LEGEND = [
  { label: "Available", swatch: "#14145a" },
  { label: "Selling Fast", swatch: "#0f6b1f" },
  { label: "Sold Out", swatch: "#e00000" },
];

function time12(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (!now) return null;
  const zone = { timeZone: "Asia/Manila" } as const;
  const day = new Intl.DateTimeFormat("en-GB", { ...zone, weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .format(now)
    .replace(",", "");
  const time = new Intl.DateTimeFormat("en-US", { ...zone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(now);
  return (
    <span className="tabular-nums">
      {day}
      <span className="ml-5">{time}</span>
    </span>
  );
}

const stillToLeave = (t: Trip) => t.status !== "Cancelled" && t.status !== "Departed" && !departurePassed(t);

export function AvailabilityBoard({ db }: { db: Db }) {
  const [group, setGroup] = useState<RouteGroup>("Bicol");
  const [booth, setBooth] = useState("");
  const screen = useRef<HTMLDivElement>(null);
  // The board scrolls inside its own box, sized to the window, so the page title, the group
  // tabs and the board's red heading stay in view while the trips scroll (entry 49).
  useEffect(() => {
    const fit = () => {
      const el = screen.current;
      if (!el || document.fullscreenElement === el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.maxHeight = `${Math.max(420, window.innerHeight - top - 64)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", fit);
    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("fullscreenchange", fit);
    };
  }, [booth, group]);
  const today = todayManila();

  const counter = db.counters.find((c) => c.id === booth);
  const boothCompanies = counter?.companyIds?.length ? new Set(counter.companyIds) : null;
  const routeOf = (t: Trip) => db.routes.find((r) => r.id === t.routeId);
  const destinationOf = (t: Trip) => properCase((routeOf(t)?.description ?? "").replace(/^PITX to /, ""));
  const busOf = (t: Trip) => db.buses.find((b) => b.id === t.busId);

  // A booth shows the routes it sells now (entry 42), e.g. TB1 Bicol aircon only.
  // The board is the same public screen for every user: all companies' trips (entry 73).
  // Company-only figures live in each operator's Overview.
  const upcoming = db.trips
    .filter((t) => t.date === today && stillToLeave(t))
    .filter((t) => boothServes(counter, destinationOf(t), busOf(t)))
    .filter((t) => !boothCompanies || boothCompanies.has(tripCompanyId(db, t) ?? ""));
  const inGroup = (g: RouteGroup) => upcoming.filter((t) => routeGroupOf(destinationOf(t)) === g);
  // With a booth picked, only the groups it sells.
  const boothGroups = new Set(
    (counter?.serves ?? []).flatMap((s) => (s.group ? [s.group] : (s.provinces ?? []).map((p) => routeGroupOfProvince(p)))),
  );
  const groups = ROUTE_GROUPS.filter((g) =>
    boothGroups.size ? boothGroups.has(g) || inGroup(g).length > 0 : g !== "Other" || inGroup(g).length > 0,
  );
  const shown = groups.includes(group) ? group : (groups[0] ?? group);

  const trips = inGroup(shown);
  const destinations = [...new Set(trips.map(destinationOf))].sort();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto flex flex-wrap gap-2" role="tablist" aria-label="Route group">
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={shown === g}
              onClick={() => setGroup(g)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                shown === g ? "border-brand bg-brand font-semibold text-white" : "border-slate-300 bg-white"
              }`}
            >
              {g} · {inGroup(g).length}
            </button>
          ))}
        </div>
        <label>
          Booth
          <select value={booth} onChange={(e) => setBooth(e.target.value)}>
            <option value="">All booths</option>
            {db.counters
              .filter((c) => c.status === "Active" && !c.kiosk)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                  {c.floor ? ` · ${c.floor}` : ""}
                  {c.windows ? ` · ${c.windows} counters` : ""}
                </option>
              ))}
          </select>
        </label>
        <button
          type="button"
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          onClick={() => screen.current?.requestFullscreen?.()}
        >
          Full screen
        </button>
      </div>
      {counter && (
        <p className="text-xs text-slate-600">
          {counter.code} sells: {counter.serves?.length ? counter.serves.map((s) => s.label).join(", ") : "every route"}.
          {counter.proposed?.length ? ` Proposed: ${counter.proposed.map((s) => s.label).join(", ")}.` : ""}
        </p>
      )}

      {/* Sizes grow with the screen width (vw), so a wall screen shows it large. */}
      <div ref={screen} className="pids overflow-auto" style={{ background: RED }}>
        <div className="min-w-[900px] px-[clamp(0.5rem,0.8vw,1.25rem)] pb-[clamp(0.5rem,0.8vw,1.25rem)] text-white">
          {/* Stays at the top of the board while the trips scroll under it. */}
          <div
            className="sticky top-0 z-10 grid grid-cols-[minmax(max-content,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-1 pt-[clamp(0.5rem,0.8vw,1.25rem)] pb-2"
            style={{ background: RED }}
          >
            <div>
              {/* White logo: the red PITX letters don't show on the red board. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={asset("/brand/pitx-horizontal-on-dark.png")}
                alt="PITX, Parañaque Integrated Terminal Exchange"
                className="h-[clamp(2.75rem,3vw,4rem)] w-auto max-w-none shrink-0 brightness-0 invert"
              />
            </div>
            <div className="text-center">
              <div className="text-[clamp(1.6rem,2.4vw,3.25rem)] font-black uppercase leading-none tracking-tight whitespace-nowrap">Tickets Availability</div>
              <div className="mt-1 text-[clamp(0.85rem,1vw,1.4rem)] font-semibold uppercase tracking-wider">
                {shown}
                {counter ? ` · ${counter.code}` : ""}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5 text-[clamp(0.75rem,0.85vw,1.15rem)]">
              {/* Slim legend on the red, not a white box. */}
              <ul className="flex flex-wrap justify-end gap-x-3 gap-y-1 font-bold">
                {LEGEND.map((l) => (
                  <li key={l.label} className="flex items-center gap-1.5">
                    <span className="h-[0.9em] w-[1.4em] border border-white" style={{ background: l.swatch }} />
                    {l.label}
                  </li>
                ))}
              </ul>
              <div className="whitespace-nowrap text-[clamp(0.9rem,1.05vw,1.5rem)] font-semibold">
                <Clock />
              </div>
            </div>
          </div>

          {destinations.length === 0 && (
            <p className="border-2 border-black px-3 py-8 text-center text-[clamp(1.1rem,1.6vw,2.25rem)] font-semibold" style={{ background: NAVY }}>
              No more {shown} trips today{counter ? ` at ${counter.description}` : ""}.
            </p>
          )}

          {destinations.map((d) => (
            <section key={d} className="border-2 border-black">
              <h3 className="py-1 text-center text-[clamp(1.35rem,2vw,2.75rem)] font-bold uppercase leading-tight" style={{ background: NAVY }}>
                {d}
              </h3>
              <table className="w-full table-fixed text-left">
                <thead className="text-[clamp(0.8rem,0.9vw,1.25rem)] font-bold" style={{ background: MAROON }}>
                  <tr>
                    <th className="w-[30%] px-2 py-1">Company</th>
                    <th className="w-[10%] px-2">Aircon</th>
                    <th className="w-[18%] px-2">Time</th>
                    <th className="w-[20%] px-2">Available Tickets</th>
                    <th className="px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="text-[clamp(1.1rem,1.6vw,2.25rem)] font-bold">
                  {trips
                    .filter((t) => destinationOf(t) === d)
                    .sort((a, b) => a.time.localeCompare(b.time))
                    .map((t, i) => {
                      const company = db.companies.find((c) => c.id === tripCompanyId(db, t));
                      const bus = db.buses.find((b) => b.id === t.busId);
                      const { status, left } = ticketAvailability(db, t);
                      const look = BOARD[status];
                      const soldOut = status === "Sold Out";
                      return (
                        <tr key={t.id} className="text-slate-900" style={{ background: i % 2 ? "#b4b4b4" : "#c8c8c8" }}>
                          <td className="px-0 py-0">
                            <div className="flex items-center gap-3">
                              <span className="flex h-[1.9em] w-[4.4em] shrink-0 items-center justify-center bg-white p-1 text-sm">
                                <CompanyLogo company={company} className="h-full w-full object-contain" />
                              </span>
                              <span className="truncate">{company?.code}</span>
                            </div>
                          </td>
                          <td className="px-1">{bus ? (bus.aircon ? "A/C" : "Ord") : "-"}</td>
                          <td className="px-1 tabular-nums" style={{ color: soldOut ? look.color : "#14145a" }}>
                            {time12(t.time)}
                          </td>
                          <td className="px-1 tabular-nums" style={{ color: soldOut ? look.color : "#14145a" }}>
                            {soldOut ? "Sold Out" : status === "On-Hold" ? "-" : left}
                          </td>
                          <td className="px-1" style={{ color: look.color }}>
                            {look.label}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Today&apos;s trips still to leave, the same seats-left numbers the booth screens show. Selling Fast is 20% of seats or
        fewer left. On Hold means no unit yet or selling stopped.
      </p>
    </div>
  );
}
