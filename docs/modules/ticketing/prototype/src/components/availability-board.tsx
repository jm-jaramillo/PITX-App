"use client";

import { useEffect, useRef, useState } from "react";
import { onBoardFullscreen, useBoardFilter, type BoardGroup } from "@/lib/board-filter";
import { CompanyLogo } from "@/components/company-logo";
import { properCase, todayManila } from "@/lib/format";
import { asset } from "@/lib/paths";
import { boothServes } from "@/lib/booths";
import { routeGroupOf, routeGroupOfProvince, ROUTE_GROUPS } from "@/lib/places";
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

/**
 * What the board shows for a booth: the trips still to leave today, the route groups with a
 * count each, and the group on screen. Shared with the sidebar's slicer (entry 86).
 */
export function boardView(db: Db, booth: string, group: BoardGroup) {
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
  // "All": every route on the board, in the group order (entry 87).
  const inGroup = (g: BoardGroup) =>
    upcoming.filter((t) => {
      const own = routeGroupOf(destinationOf(t));
      return g === "All" ? own !== null : own === g;
    });
  // With a booth picked, only the groups it sells.
  const boothGroups = new Set(
    (counter?.serves ?? []).flatMap((s) => (s.group ? [s.group] : (s.provinces ?? []).map((p) => routeGroupOfProvince(p)))),
  );
  const groups = ROUTE_GROUPS.filter((g) =>
    boothGroups.size ? boothGroups.has(g) || inGroup(g).length > 0 : g !== "Other" || inGroup(g).length > 0,
  );
  const shown: BoardGroup = group === "All" || groups.includes(group) ? group : "All";
  const label = shown === "All" ? "All routes" : shown;
  return { counter, destinationOf, inGroup, groups, shown, label };
}

export function AvailabilityBoard({ db }: { db: Db }) {
  const { group, booth } = useBoardFilter();
  const screen = useRef<HTMLDivElement>(null);
  // Full screen from the sidebar's slicer (entry 86).
  useEffect(() => onBoardFullscreen(() => screen.current?.requestFullscreen?.()), []);
  // The board scrolls inside its own box, sized to the window, so its red heading stays in
  // view while the trips scroll (entry 49). It starts at the top of the page (entry 86).
  useEffect(() => {
    const fit = () => {
      const el = screen.current;
      if (!el || document.fullscreenElement === el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.maxHeight = `${Math.max(420, window.innerHeight - top - 24)}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", fit);
    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("fullscreenchange", fit);
    };
  }, [booth, group]);

  const { counter, destinationOf, inGroup, label, shown } = boardView(db, booth, group);
  const trips = inGroup(shown);
  // North to south by group, then A to Z (entry 87).
  const rank = (d: string) => (ROUTE_GROUPS as readonly string[]).indexOf(routeGroupOf(d) ?? "Other");
  const destinations = [...new Set(trips.map(destinationOf))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  /** A destination's trips by time, with what each row shows (wide table and phone rows). */
  const rowsFor = (d: string) =>
    trips
      .filter((t) => destinationOf(t) === d)
      .sort((a, b) => a.time.localeCompare(b.time))
      .map((t) => {
        const { status, left } = ticketAvailability(db, t);
        const soldOut = status === "Sold Out";
        return {
          t,
          company: db.companies.find((c) => c.id === tripCompanyId(db, t)),
          bus: db.buses.find((b) => b.id === t.busId),
          look: BOARD[status],
          soldOut,
          seats: soldOut ? "Sold Out" : !t.busId ? "Bus to follow" : status === "On-Hold" ? "-" : left,
        };
      });

  return (
    <div className="space-y-3">
      {/* Sizes grow with the screen width (vw), so a wall screen shows it large. */}
      <div ref={screen} className="pids overflow-auto" style={{ background: RED }}>
        {/* Phones (entry 88): no 900px minimum, a stacked heading and one compact row per trip. */}
        <div className="px-2 pb-2 text-white sm:min-w-[900px] sm:px-[clamp(0.5rem,0.8vw,1.25rem)] sm:pb-[clamp(0.5rem,0.8vw,1.25rem)]">
          {/* Stays at the top of the board while the trips scroll under it. */}
          <div
            className="sticky top-0 z-10 grid grid-cols-1 items-center gap-2 px-1 pb-2 pt-2 sm:grid-cols-[minmax(max-content,1fr)_auto_minmax(0,1fr)] sm:gap-4 sm:pt-[clamp(0.5rem,0.8vw,1.25rem)]"
            style={{ background: RED }}
          >
            <div className="flex justify-center sm:block">
              {/* White logo: the red PITX letters don't show on the red board. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={asset("/brand/pitx-horizontal-on-dark.png")}
                alt="PITX, Parañaque Integrated Terminal Exchange"
                className="h-8 w-auto max-w-full shrink-0 brightness-0 invert sm:h-[clamp(2.75rem,3vw,4rem)] sm:max-w-none"
              />
            </div>
            <div className="text-center">
              <div className="whitespace-nowrap text-xl font-black uppercase leading-none tracking-tight sm:text-[clamp(1.6rem,2.4vw,3.25rem)]">Ticket Availability</div>
              <div className="mt-1 text-sm font-semibold uppercase tracking-wider sm:text-[clamp(0.85rem,1vw,1.4rem)]">
                {label}
                {counter ? ` · ${counter.code}` : ""}
              </div>
            </div>
            <div className="flex flex-col items-center gap-1 text-xs sm:items-end sm:gap-1.5 sm:text-[clamp(0.75rem,0.85vw,1.15rem)]">
              {/* Slim legend on the red, not a white box. */}
              <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 font-bold sm:justify-end">
                {LEGEND.map((l) => (
                  <li key={l.label} className="flex items-center gap-1.5">
                    <span className="h-[0.9em] w-[1.4em] border border-white" style={{ background: l.swatch }} />
                    {l.label}
                  </li>
                ))}
              </ul>
              <div className="whitespace-nowrap text-sm font-semibold sm:text-[clamp(0.9rem,1.05vw,1.5rem)]">
                <Clock />
              </div>
            </div>
          </div>

          {destinations.length === 0 && (
            <p className="border-2 border-black px-3 py-8 text-center text-base font-semibold sm:text-[clamp(1.1rem,1.6vw,2.25rem)]" style={{ background: NAVY }}>
              No more {shown === "All" ? "" : `${shown} `}trips today{counter ? ` at ${counter.description}` : ""}.
            </p>
          )}

          {destinations.map((d) => (
            <section key={d} className="border-2 border-black">
              <h3 className="px-2 py-1 text-center text-lg font-bold uppercase leading-tight sm:text-[clamp(1.35rem,2vw,2.75rem)]" style={{ background: NAVY }}>
                {d}
              </h3>
              {/* Phone rows (entry 88): company and bus, time, then seats and status. */}
              <ul className="sm:hidden">
                {rowsFor(d).map(({ t, company, bus, look, soldOut, seats }, i) => (
                  <li
                    key={t.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-2 py-1.5 text-slate-900"
                    style={{ background: i % 2 ? "#b4b4b4" : "#c8c8c8" }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-12 shrink-0 items-center justify-center bg-white p-0.5 text-[10px]">
                        <CompanyLogo company={company} className="h-full w-full object-contain" />
                      </span>
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate text-sm font-bold">{company?.code}</span>
                        <span className="block text-[11px] font-semibold text-slate-600">{bus ? (bus.aircon ? "A/C" : "Ordinary") : "-"}</span>
                      </span>
                    </span>
                    <span className="text-sm font-bold tabular-nums" style={{ color: soldOut ? look.color : "#14145a" }}>
                      {time12(t.time)}
                    </span>
                    <span className="w-[5.5rem] text-right leading-tight">
                      <span className="block text-sm font-bold tabular-nums" style={{ color: soldOut ? look.color : "#14145a" }}>
                        {seats}
                        {typeof seats === "number" && <span className="text-[11px] font-semibold"> left</span>}
                      </span>
                      <span className="block text-[11px] font-bold" style={{ color: look.color }}>
                        {look.label}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <table className="w-full table-fixed text-left max-sm:hidden">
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
                  {rowsFor(d).map(({ t, company, bus, look, soldOut, seats }, i) => {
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
                            {seats}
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
