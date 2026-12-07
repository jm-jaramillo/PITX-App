"use client";

import { useState } from "react";
import { boardView } from "@/components/availability-board";
import { floorShort } from "@/lib/booths";
import { requestBoardFullscreen, setBoardFilter, useBoardFilter, type BoardGroup } from "@/lib/board-filter";
import type { Db } from "@/lib/types";

const OPEN_KEY = "pitx-board-slicer-open";
const HEAD = "px-2 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--bar-text-dim)]";
const pill = (on: boolean) =>
  `rounded-xl px-3 py-1.5 text-left font-semibold transition ${
    on ? "bg-[var(--blue)] text-white" : "text-[var(--bar-text)] hover:bg-[var(--bar-chip)] hover:text-white"
  }`;

/**
 * Ticket Availability's slicers as a sub-menu under its sidebar link (entry 86): route group,
 * booth and full screen. All routes and All booths clear a pick (entry 87).
 */
export function BoardSlicer({ db, onPick }: { db: Db; onPick?: () => void }) {
  // Hide or show the slicers, remembered on this device (entry 92).
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(OPEN_KEY, next ? "1" : "0");
    } catch {}
  };
  const { group, booth } = useBoardFilter();
  const { groups, inGroup, shown } = boardView(db, booth, group);
  const booths = db.counters.filter((c) => c.status === "Active" && !c.kiosk);
  const groupRows: { id: BoardGroup; label: string }[] = [{ id: "All", label: "All routes" }, ...groups.map((g) => ({ id: g, label: g }))];
  return (
    <div className="mb-1 ml-6 flex flex-col gap-0.5 whitespace-normal border-l border-[var(--bar-rule)] py-1 pl-3 text-[13px]">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[var(--bar-text-dim)] hover:bg-[var(--bar-chip)] hover:text-white"
      >
        <span>{open ? "Hide filters" : `Show filters${group !== "All" || booth ? " (on)" : ""}`}</span>
        <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
      <>
      <p className={HEAD}>Route group</p>
      <div role="tablist" aria-label="Route group" className="flex flex-col gap-0.5">
        {groupRows.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={shown === id}
            onClick={() => {
              setBoardFilter({ group: id });
              onPick?.();
            }}
            className={`flex items-center justify-between ${pill(shown === id)}`}
          >
            <span>{label}</span>
            <span className={`text-xs ${shown === id ? "text-white/80" : "text-[var(--bar-text-dim)]"}`}>{inGroup(id).length}</span>
          </button>
        ))}
      </div>
      <p className={`${HEAD} mt-2`}>Booth</p>
      {/* Each booth with its floor and what it sells, in view without opening anything (entry 87). */}
      <div role="tablist" aria-label="Booth" className="flex flex-col gap-0.5">
        <button type="button" role="tab" aria-selected={!booth} onClick={() => {
            setBoardFilter({ booth: "" });
            onPick?.();
          }} className={pill(!booth)}>
          All booths
        </button>
        {booths.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={booth === c.id}
            onClick={() => {
              setBoardFilter({ booth: c.id });
              onPick?.();
            }}
            className={pill(booth === c.id)}
          >
            <span className="block">
              {c.code}
              {c.floor ? ` · ${floorShort(c.floor)}` : ""}
            </span>
            <span className={`block text-[11px] font-normal leading-snug ${booth === c.id ? "text-white/80" : "text-[var(--bar-text-dim)]"}`}>
              {c.serves?.length ? c.serves.map((s) => s.label).join(", ") : "Every route"}
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => {
          requestBoardFullscreen();
          onPick?.();
        }}
        className="mt-2 rounded-xl border border-[var(--bar-rule)] px-3 py-1.5 text-left font-semibold text-[var(--bar-text)] hover:bg-[var(--bar-chip)] hover:text-white"
      >
        ⛶ Full screen
      </button>
      </>
      )}
    </div>
  );
}
