"use client";

import { boardView } from "@/components/availability-board";
import { requestBoardFullscreen, setBoardFilter, useBoardFilter } from "@/lib/board-filter";
import type { Db } from "@/lib/types";

/**
 * Ticket Availability's slicers as a sub-menu under its sidebar link (entry 86): route group,
 * booth and full screen. The board on the page then starts at the top of the screen.
 */
export function BoardSlicer({ db }: { db: Db }) {
  const { group, booth } = useBoardFilter();
  const { counter, groups, inGroup, shown } = boardView(db, booth, group);
  return (
    <div className="mb-1 ml-6 flex flex-col gap-0.5 border-l border-[var(--bar-rule)] py-1 pl-3 text-[13px]">
      <p className="px-2 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--bar-text-dim)]">Route group</p>
      <div role="tablist" aria-label="Route group" className="flex flex-col gap-0.5">
        {groups.map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={shown === g}
            onClick={() => setBoardFilter({ group: g })}
            className={`flex items-center justify-between rounded-full px-3 py-1.5 text-left font-semibold transition ${
              shown === g ? "bg-[var(--blue)] text-white" : "text-[var(--bar-text)] hover:bg-[var(--bar-chip)] hover:text-white"
            }`}
          >
            <span>{g}</span>
            <span className={`text-xs ${shown === g ? "text-white/80" : "text-[var(--bar-text-dim)]"}`}>{inGroup(g).length}</span>
          </button>
        ))}
      </div>
      <label className="mt-2 block px-2 text-[10px] font-bold uppercase tracking-wider text-[var(--bar-text-dim)]">
        Booth
        <select
          value={booth}
          onChange={(e) => setBoardFilter({ booth: e.target.value })}
          className="!mt-1 w-full !rounded-lg !border-[var(--bar-rule)] !bg-[var(--bar-chip)] !py-1.5 !text-[13px] normal-case tracking-normal !text-white"
        >
          <option value="">All booths</option>
          {db.counters
            .filter((c) => c.status === "Active" && !c.kiosk)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
                {c.floor ? ` · ${c.floor}` : ""}
              </option>
            ))}
        </select>
      </label>
      {counter && (
        <p className="whitespace-normal px-2 pt-1 text-[11px] leading-snug text-[var(--bar-text-dim)]">
          {counter.code} sells: {counter.serves?.length ? counter.serves.map((s) => s.label).join(", ") : "every route"}.
        </p>
      )}
      <button
        type="button"
        onClick={requestBoardFullscreen}
        className="mx-2 mt-2 rounded-full border border-[var(--bar-rule)] px-3 py-1.5 text-left font-semibold text-[var(--bar-text)] hover:bg-[var(--bar-chip)] hover:text-white"
      >
        ⛶ Full screen
      </button>
    </div>
  );
}
