"use client";

import { Moved } from "@/components/moved";

// Teller Remittance is gone (entry 75): the teller closes with their own count and the operator
// follows up from Reports, Shift Remittance.
export default function CollectionPage() {
  return <Moved from="/collection" />;
}
