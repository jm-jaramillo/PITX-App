"use client";

import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { AccountSummary, PassengerAccountForm } from "@/components/passenger-account";
import { useAccounts } from "@/lib/accounts";
import { useDb } from "@/lib/store";

// My Account (entry 119): the passenger's details and emergency contact. Changes here fill in
// the next bookings. Tickets already bought keep the details they were booked with.
export default function AccountPage() {
  const db = useDb();
  const session = db.session;
  const account = useAccounts().find((a) => a.id === session?.passengerId);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!session || !account) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageTitle sub="Your details fill in every booking. Your emergency contact is for PITX only: it isn't printed on tickets or shared with the bus company.">
        My Account
      </PageTitle>
      {saved && !editing && (
        <p className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">
          Saved. Your next bookings use these details.
        </p>
      )}
      {editing ? (
        <PassengerAccountForm
          account={account}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      ) : (
        <>
          <AccountSummary account={account} />
          <button
            type="button"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
            className="rounded bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark"
          >
            Edit details
          </button>
        </>
      )}
    </div>
  );
}
