"use client";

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
  ];
}

/** "Today", "Yesterday", "This month"... or the dates themselves. */
export function periodLabel(period: Period, today: string): string {
  const hit = periodPresets(today).find((p) => p.from === period.from && p.to === period.to);
  if (hit) return hit.label;
  return period.from === period.to ? period.from : `${period.from} to ${period.to}`;
}

export function PeriodPicker({
  value,
  today,
  onChange,
  className = "",
}: {
  value: Period;
  today: string;
  onChange: (next: Period) => void;
  className?: string;
}) {
  const presets = periodPresets(today);
  // On the 1st, Today and This month are the same dates: light up the first only.
  const active = presets.find((p) => p.from === value.from && p.to === value.to)?.label;
  return (
    <div className={`no-print flex flex-wrap items-end gap-2 ${className}`} role="group" aria-label="Report period">
      <div className="flex flex-wrap gap-1">
        {presets.map((p) => {
          const on = p.label === active;
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ from: p.from, to: p.to })}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700 hover:border-brand"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <label className="min-w-36 text-xs">
        From
        <input
          type="date"
          value={value.from}
          max={value.to}
          onChange={(e) => onChange({ from: e.target.value || today, to: value.to < (e.target.value || today) ? e.target.value || today : value.to })}
        />
      </label>
      <label className="min-w-36 text-xs">
        To
        <input type="date" value={value.to} min={value.from} onChange={(e) => onChange({ from: value.from, to: e.target.value || today })} />
      </label>
    </div>
  );
}
