"use client";

import { DoorIcon, WheelIcon } from "@/components/ui-icons";
import type { SeatLayout } from "@/lib/seat-layouts";

// The teller's seat map (entry 69): the bus seen from above, front on the left. PH buses are
// left-hand drive, so the door is on the top side (layout positions 0 and 1) and the driver on
// the bottom side (positions 3 to 5). Seats are drawn as seats, backrest to the rear.

const LEGEND = [
  { label: "Available", className: "border-slate-300 bg-white" },
  { label: "Your pick", className: "border-accent bg-accent" },
  { label: "Being booked", className: "border-sky-300 bg-sky-100" },
  { label: "Sold", className: "border-slate-300 bg-slate-300" },
  { label: "Reserved", className: "border-amber-300 bg-amber-100" },
];
const PRIORITY_LEGEND = { label: "Priority seating (senior / PWD)", className: "border-violet-400 bg-violet-50" };

export function SeatMap({
  layout,
  taken,
  blocked,
  held = new Set<number>(),
  priority = new Set<number>(),
  selected,
  onSelect,
  touch = false,
}: {
  layout: SeatLayout;
  taken: Set<number>;
  blocked: Set<number>; // Not for sale, e.g. the CR seats: shown as Reserved
  held?: Set<number>; // Picked by another teller or an online buyer, not yet paid
  priority?: Set<number>; // Rows 1 and 2, priority seating for senior citizens and PWDs (entry 44)
  selected: number[];
  onSelect: (seatNo: number) => void;
  /** Teller touch screen: bigger seats (entry 101). */
  touch?: boolean;
}) {
  const free = layout.cells.filter((c) => !taken.has(c.seatNo) && !blocked.has(c.seatNo) && !held.has(c.seatNo)).length;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-2">
        <div className="flex w-max items-stretch rounded-[2.75rem_1rem_1rem_2.75rem] border-2 border-slate-300 bg-slate-50 py-3 pl-3 pr-2">
          {/* Front: door (top side) and driver (bottom side), behind the windshield */}
          <div className="mr-3 flex w-16 flex-col justify-between border-r-2 border-dashed border-slate-300 pr-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            <span className="flex flex-col items-center gap-0.5 rounded-md border border-emerald-300 bg-emerald-50 px-1 py-1.5 text-emerald-800" title="Door">
              <DoorIcon className="h-5 w-5" />
              Door
            </span>
            <span className="text-center text-[9px] text-slate-400">Front</span>
            <span className="flex flex-col items-center gap-0.5 rounded-md border border-slate-300 bg-white px-1 py-1.5" title="Driver">
              <WheelIcon className="h-5 w-5" />
              Driver
            </span>
          </div>
          <div
            className="grid gap-1.5"
            style={{
              // Bigger seats on the teller's touch screen (entry 101).
              gridTemplateColumns: `repeat(${layout.benches}, ${touch ? "3.6rem" : "2.75rem"})`,
              gridTemplateRows: touch ? "repeat(2, 3.2rem) 2rem repeat(3, 3.2rem)" : "repeat(2, 2.4rem) 1.6rem repeat(3, 2.4rem)",
            }}
          >
            {layout.cells.map((cell) => {
              const isBlocked = blocked.has(cell.seatNo);
              const isTaken = taken.has(cell.seatNo);
              const isHeld = !isTaken && held.has(cell.seatNo);
              const isSelected = selected.includes(cell.seatNo);
              const isPriority = priority.has(cell.seatNo);
              const note = isBlocked
                ? ", reserved"
                : isTaken
                  ? ", sold"
                  : isHeld
                    ? ", being booked by someone else"
                    : isPriority
                      ? ", priority seating, senior or PWD"
                      : "";
              // The back bench has a seat in the aisle: it sits in the narrower aisle row.
              const aisle = cell.position === 2;
              return (
                <button
                  key={cell.seatNo}
                  type="button"
                  disabled={isBlocked || isTaken || isHeld}
                  aria-pressed={isSelected}
                  aria-label={`Seat ${cell.seatNo}${note}`}
                  title={`Seat ${cell.seatNo}${note}`}
                  onClick={() => onSelect(cell.seatNo)}
                  style={{ gridColumn: cell.bench + 1, gridRow: cell.position + 1 }}
                  className={`seat rounded-l-md rounded-r-xl border-2 border-r-[5px] font-semibold transition ${touch ? "text-base" : "text-xs"} ${aisle ? (touch ? "text-xs leading-none" : "text-[10px] leading-none") : ""} ${
                    isBlocked
                      ? "cursor-not-allowed border-amber-300 bg-amber-100 text-amber-700"
                      : isTaken
                        ? "cursor-not-allowed border-slate-300 bg-slate-300 text-slate-500"
                        : isHeld
                          ? "cursor-not-allowed border-sky-300 bg-sky-100 text-sky-700"
                          : isSelected
                            ? "scale-105 border-accent bg-accent text-white shadow"
                            : isPriority
                              ? "border-violet-400 bg-violet-50 text-violet-800 hover:-translate-y-0.5 hover:border-brand"
                              : "border-slate-300 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-brand"
                  }`}
                >
                  {isTaken ? "✕" : cell.seatNo}
                </button>
              );
            })}
          </div>
          <div className="ml-2 flex items-center border-l-2 border-dashed border-slate-300 pl-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 [writing-mode:vertical-rl]">
            Back
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">
          {free} of {layout.seats} available
        </span>
        {[...LEGEND, ...(priority.size ? [PRIORITY_LEGEND] : [])].map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span className={`inline-block h-3.5 w-3.5 rounded-l-sm rounded-r-md border-2 ${item.className}`} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
