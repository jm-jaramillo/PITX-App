"use client";

import { AvailabilityBoard } from "@/components/availability-board";
import { useDb } from "@/lib/store";

// Ticket Availability: the PIDS board by route group and booth (entries 33 and 34). The trip
// list moved to Reports, Daily trips (entry 35). The route group, booth and full screen are in
// the sidebar's sub-menu, so the board starts at the top of the screen (entry 86).
export default function AvailabilityPage() {
  const db = useDb();
  return (
    <div>
      <h1 className="sr-only">Ticket Availability</h1>
      <AvailabilityBoard db={db} />
    </div>
  );
}
