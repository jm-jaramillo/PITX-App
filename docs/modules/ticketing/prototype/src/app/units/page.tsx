"use client";

import { Moved } from "@/components/moved";

// Bus Assignment is gone (entry 95): the operator sets the unit in Trip Scheduling and it flows here.
export default function UnitsPage() {
  return <Moved from="/units" />;
}
