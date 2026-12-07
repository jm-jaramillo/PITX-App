"use client";

import { Moved } from "@/components/moved";

// Rules is gone (entry 95): refunds, reprints and closing follow fixed rules the system applies,
// and the cash reservation rules it held stopped mattering when cash reservations ended (entry 81).
export default function RulesPage() {
  return <Moved from="/approvals" />;
}
