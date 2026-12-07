"use client";

import { useState } from "react";
import { addDays } from "@/lib/seed";

// Report period for every Ticketing and Boarding dashboard (entry 58): opens on Today, with
// quick picks and a custom From / To. Dates are Manila calendar days, YYYY-MM-DD.

export interface Period {
  from: string;
  to: string;
}

function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** The quick picks, worked out from today. */
export function periodPresets(today: string): { label: string; from: string; to: string }[] {
  const lastMonthEnd = addDays(monthStart(today), -1);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 Sunday
  const monday = addDays(today, -((weekday + 6) % 7));
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { label: "This week", from: monday, to: today },
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: monthStart(today), to: today },
    { label: "Last month", from: monthStart(lastMonthEnd), to: lastMonthEnd },
    // Overview only (entry 66): trips ahead, for advance bookings.
    { label: "Tomorrow", from: addDays(today, 1), to: addDays(today, 1) },
    { label: "Next 7 days", from: addDays(today, 1), to: addDays(today, 7) },
    // Teller Reports only (entry 94): today and 3 days either side.
    { label: "Last 3 days", from: addDays(today, -3), to: today },
    { label: "Next 3 days", from: today, to: addDays(today, 3) },
    { label: "All 7 days (±3)", from: addDays(today, -3), to: addDays(today, 3) },
  ];
}

/** Reports and Terminal Fees: history. */
export const REPORT_CHOICES = ["Today", "Yesterday", "This week", "Last 7 days", "This month", "Last month"];
/** Overview (entry 66): the last week to the week ahead. Older history is in Reports. */
/** A teller's Reports (entry 94): today and 3 days before and after, nothing older. */
export const TELLER_REPORT_DAYS = 3;
export const TELLER_CHOICES = ["Today", "Yesterday", "Tomorrow", "Last 3 days", "Next 3 days", "All 7 days (±3)"];
export const OVERVIEW_CHOICES = ["Today", "Yesterday", "Last 7 days", "Tomorrow", "Next 7 days"];

/** "Today", "Yesterday", "This month"... or the dates themselves. */
export function periodLabel(period: Period, today: string): string {
  const hit = periodPresets(today).find((p) => p.from === period.from && p.to === period.to);
  if (hit) return hit.label;
  return period.from === period.to ? period.from : `${period.from} to ${period.to}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const parts = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1, d: Number(d.slice(8, 10)) });

/**
 * The period in words, printed beside the page title (entry 65): "Today, Wed 2 Dec 2026",
 * "December 2026", "1 to 7 Dec 2026" or "28 Nov to 2 Dec 2026".
 */
export function periodTitle(period: Period, today: string): string {
  const a = parts(period.from);
  const b = parts(period.to);
  if (period.from === period.to) {
    const day = DAYS[new Date(`${period.from}T12:00:00Z`).getUTCDay()];
    const text = `${day} ${a.d} ${MONTHS[a.m]} ${a.y}`;
    if (period.from === today) return `Today, ${text}`;
    if (period.from === addDays(today, -1)) return `Yesterday, ${text}`;
    if (period.from === addDays(today, 1)) return `Tomorrow, ${text}`;
    return text;
  }
  const monthEnd = addDays(`${addDays(`${period.to.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);
  const wholeMonth = a.y === b.y && a.m === b.m && a.d === 1 && (period.to === monthEnd || period.to === today);
  if (wholeMonth) return `${LONG_MONTHS[a.m]} ${a.y}${period.to === today && period.to !== monthEnd ? " (to date)" : ""}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} to ${b.d} ${MONTHS[b.m]} ${b.y}`;
  if (a.y === b.y) return `${a.d} ${MONTHS[a.m]} to ${b.d} ${MONTHS[b.m]} ${b.y}`;
  return `${a.d} ${MONTHS[a.m]} ${a.y} to ${b.d} ${MONTHS[b.m]} ${b.y}`;
}

/**
 * The report period as one small dropdown (entry 65): the quick picks plus "Custom dates",
 * which shows From and To. Replaces the row of buttons that took more room than the data.
 */
export function PeriodPicker({
  value,
  today,
  onChange,
  choices = REPORT_CHOICES,
  allowCustom = true,
  min,
  max,
  className = "",
}: {
  value: Period;
  today: string;
  onChange: (next: Period) => void;
  choices?: string[];
  allowCustom?: boolean;
  /** Earliest and latest day that can be picked (entry 94). */
  min?: string;
  max?: string;
  className?: string;
}) {
  const clamp = (d: string) => (min && d < min ? min : max && d > max ? max : d);
  const presets = periodPresets(today).filter((p) => choices.includes(p.label));
  // On the 1st, Today and This month are the same dates: pick the first.
  const active = presets.find((p) => p.from === value.from && p.to === value.to)?.label ?? "";
  const [custom, setCustom] = useState(false);
  const showDates = allowCustom && (custom || !active);
  return (
    <div className={`no-print flex flex-wrap items-center gap-2 text-sm ${className}`} role="group" aria-label="Report period">
      <select
        aria-label="Period"
        className="!w-auto rounded-md border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-sm font-semibold text-slate-800"
        value={showDates ? "custom" : active || "picked"}
        onChange={(e) => {
          if (e.target.value === "custom") return setCustom(true);
          setCustom(false);
          const p = presets.find((x) => x.label === e.target.value);
          if (p) onChange({ from: p.from, to: p.to });
        }}
      >
        {presets.map((p) => (
          <option key={p.label} value={p.label}>
            {p.label}
          </option>
        ))}
        {allowCustom && <option value="custom">Custom dates</option>}
        {!active && !allowCustom && (
          <option value="picked" disabled>
            {periodTitle(value, today)}
          </option>
        )}
      </select>
      {showDates && (
        <>
          <input
            type="date"
            aria-label="From"
            className="!w-auto rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
            value={value.from}
            min={min}
            max={value.to}
            onChange={(e) => {
              const from = clamp(e.target.value || today);
              onChange({ from, to: value.to < from ? from : value.to });
            }}
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            aria-label="To"
            className="!w-auto rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
            value={value.to}
            min={value.from}
            max={max}
            onChange={(e) => onChange({ from: value.from, to: clamp(e.target.value || today) })}
          />
        </>
      )}
    </div>
  );
}
