"use client";

import { useState } from "react";
import { PageTitle } from "@/components/page-title";
import { AccountSummary, ChangePasswordForm, PassengerAccountForm } from "@/components/passenger-account";
import { useAccounts } from "@/lib/accounts";
import { ASK_FOR_PASSWORDS } from "@/lib/sign-in";
import { useDb } from "@/lib/store";

// My Account (entry 119): the passenger's details and emergency contact. Changes here fill in
// the next bookings. Tickets already bought keep the details they were booked with.
export default function AccountPage() {
  const db = useDb();
  const session = db.session;
  const account = useAccounts().find((a) => a.id === session?.passengerId);
  const [editing, setEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [saved, setSaved] = useState("");
  if (!session || !account) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageTitle sub="Your details fill in every booking. Your emergency contact is for PITX only: it isn't printed on tickets or shared with the bus company.">
        My Account
      </PageTitle>
      {saved && !editing && !changingPassword && (
        <p className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="status">
          {saved}
        </p>
      )}
      {changingPassword ? (
        <ChangePasswordForm
          account={account}
          onDone={(changed) => {
            setChangingPassword(false);
            setSaved(changed ? "Password changed. Use the new one next time you sign in." : "");
          }}
        />
      ) : editing ? (
        <PassengerAccountForm
          account={account}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved("Saved. Your next bookings use these details.");
          }}
        />
      ) : (
        <>
          <AccountSummary account={account} />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSaved("");
                setEditing(true);
              }}
              className="rounded bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark"
            >
              Edit details
            </button>
            {ASK_FOR_PASSWORDS && (
              <button
                type="button"
                onClick={() => {
                  setSaved("");
                  setChangingPassword(true);
                }}
                className="rounded border border-slate-300 bg-white px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Change password
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
