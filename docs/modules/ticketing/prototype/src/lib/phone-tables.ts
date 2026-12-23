"use client";

import { useEffect } from "react";
import { PHONE_QUERY } from "@/lib/use-phone";

/** Tables with more columns than this keep scrolling sideways on a phone, with the first column held in place. */
const MAX_CARD_COLUMNS = 10;

/** Marks one table for the phone styles in globals.css and names each cell after its column. */
function mark(table: HTMLTableElement) {
  const head = table.tHead?.rows;
  const cells = head?.length === 1 ? [...head[0].cells] : [];
  // Grouped headers and cells that span rows can't be split into cards.
  const plain = cells.length > 1 && cells.every((th) => th.colSpan === 1) && !table.querySelector("td[rowspan]");
  const kind = plain && cells.length <= MAX_CARD_COLUMNS ? "cards" : "wide";
  if (table.dataset.phone !== kind) table.dataset.phone = kind;
  if (kind === "wide") return;
  const heads = cells.map((th) => th.textContent?.trim() ?? "");
  for (const section of [...table.tBodies, ...(table.tFoot ? [table.tFoot] : [])]) {
    for (const row of section.rows) {
      let column = 0;
      for (const cell of row.cells) {
        const label = cell.colSpan === 1 ? (heads[column] ?? "") : "";
        if ((cell.dataset.label ?? "") !== label) cell.dataset.label = label;
        column += cell.colSpan;
      }
    }
  }
}

/**
 * Staff tables on phones (entry 123): each row reads as a card instead of scrolling
 * sideways. Watches the page, since tables come and go with filters and tabs.
 */
export function usePhoneTables(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const media = window.matchMedia(PHONE_QUERY);
    const run = () => {
      if (media.matches) document.querySelectorAll<HTMLTableElement>("main table").forEach(mark);
    };
    const observer = new MutationObserver(run);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    media.addEventListener("change", run);
    run();
    return () => {
      observer.disconnect();
      media.removeEventListener("change", run);
    };
  }, [on]);
}
