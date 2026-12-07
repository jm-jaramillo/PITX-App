"use client";

import { useSyncExternalStore } from "react";
import type { RouteGroup } from "@/lib/places";

// Ticket Availability's slicers (entry 86): route group and booth, picked in the sidebar's
// sub-menu and read by the board, so the board itself starts at the top of the screen.
/** A route group, or "All" for every route (entry 87). */
export type BoardGroup = RouteGroup | "All";

export interface BoardFilter {
  group: BoardGroup;
  booth: string;
}

let state: BoardFilter = { group: "All", booth: "" };
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBoardFilter(): BoardFilter {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function setBoardFilter(next: Partial<BoardFilter>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

const FULLSCREEN = "pitx-board-fullscreen";

/** Asks the board to go full screen. Runs inside the click, so the browser allows it. */
export function requestBoardFullscreen() {
  window.dispatchEvent(new Event(FULLSCREEN));
}

export function onBoardFullscreen(handler: () => void) {
  window.addEventListener(FULLSCREEN, handler);
  return () => window.removeEventListener(FULLSCREEN, handler);
}
