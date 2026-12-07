"use client";

// Small single-series charts in the PITX blue. One series each, so the title names it
// and no legend is needed. Hover shows the exact value; values are also printed.
// Entry 104: hour ticks and gridlines on HourBars, a muted "Other" bar on BarList.

const BAR = "var(--color-brand)";
const MUTED = "#94a3b8";

/** Horizontal bars, one per label, longest first as given. A muted row (e.g. "Other") is gray. */
export function BarList({
  data,
  format,
}: {
  data: { label: string; value: number; title?: string; muted?: boolean }[];
  format: (v: number) => string;
}) {
  const max = Math.max(1, ...data.filter((d) => !d.muted).map((d) => d.value));
  if (data.every((d) => d.value === 0)) return <p className="text-sm text-slate-500">Nothing sold yet in this period.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {data.map((d) => (
        <li key={d.label} className="group grid grid-cols-[5.5rem_minmax(0,1fr)_7rem] items-center gap-2" title={`${d.title ?? d.label}: ${format(d.value)}`}>
          <span className={`truncate ${d.muted ? "text-slate-500" : "text-slate-700"}`}>{d.label}</span>
          <span className="h-3 rounded-r bg-slate-100">
            <span
              className="block h-3 rounded-r opacity-90 group-hover:opacity-100"
              style={{ width: `${Math.min(100, (d.value / max) * 100)}%`, background: d.muted ? MUTED : BAR }}
            />
          </span>
          <span className="text-right tabular-nums text-slate-800">{format(d.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars for each hour from the first to the last hour that has trips. */
export function HourBars({ data, unit }: { data: Map<number, number>; unit: string }) {
  const hours = [...data.keys()];
  if (hours.length === 0) return <p className="text-sm text-slate-500">No trips in this period.</p>;
  const first = Math.min(...hours);
  const last = Math.max(...hours);
  const span = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const max = Math.max(1, ...data.values());
  const peak = span.reduce((best, h) => ((data.get(h) ?? 0) > (data.get(best) ?? 0) ? h : best), span[0]);
  const label = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`;
  // A tick every 1, 2 or 3 hours, so labels never crowd.
  const step = span.length <= 8 ? 1 : span.length <= 16 ? 2 : 3;
  const total = [...data.values()].reduce((a, b) => a + b, 0);
  return (
    <div>
      <div className="relative h-40">
        {/* Gridlines at half and full scale, recessive. */}
        {[0.5, 1].map((g) => (
          <div key={g} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: `${g * 100}%` }}>
            <span className="absolute -top-2 right-0 bg-white pl-1 text-[10px] tabular-nums text-slate-400">{Math.round(max * g)}</span>
          </div>
        ))}
        <div className="relative flex h-full items-end gap-0.5 border-b border-slate-300 pr-6" role="img" aria-label={`${unit} by departure hour, busiest ${label(peak)}`}>
          {span.map((h) => {
            const v = data.get(h) ?? 0;
            return (
              <div key={h} className="group relative flex h-full flex-1 flex-col items-center justify-end" title={`${label(h)}: ${v} ${unit}`}>
                {h === peak && v > 0 && <span className="mb-0.5 text-[10px] font-semibold tabular-nums text-slate-800">{v}</span>}
                <div
                  className="w-full max-w-7 rounded-t opacity-90 group-hover:opacity-100"
                  style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0, background: BAR }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-0.5 pr-6 pt-1 text-[10px] text-slate-500">
        {span.map((h, i) => (
          <span key={h} className="flex-1 text-center tabular-nums">
            {i % step === 0 ? label(h) : ""}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-600">
        Busiest <b>{label(peak)}</b> with {data.get(peak) ?? 0} {unit} · {total.toLocaleString()} {unit} in all
      </p>
    </div>
  );
}
