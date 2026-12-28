"use client";

import { useState, type FormEvent } from "react";
import { ASK_FOR_PASSWORDS } from "@/lib/sign-in";
import {
  accountName,
  changePassword,
  createAccount,
  openSampleAccount,
  RELATIONSHIPS,
  setFirstPassword,
  showMobile,
  signInAccount,
  updateAccount,
  useAccounts,
  type AccountInput,
  type PassengerAccount,
} from "@/lib/accounts";

/** Password box with Show / Hide (entry 121). */
function PasswordInput({
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "new-password" | "current-password";
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <label>
      {label} <span className="text-red-600">*</span>
      <span className="mt-1 flex items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
        <input
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          className="!mt-0 !rounded-none !border-0 !shadow-none !ring-0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold normal-case tracking-normal text-slate-600 hover:text-brand"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </span>
      {hint && <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-slate-500">{hint}</span>}
    </label>
  );
}

/** Shown on the guest choice and on the guest's confirmation (entry 121). */
export const GUEST_NOTICE =
  "Guest bookings aren't saved. Print or screenshot your boarding pass. For changes, refunds or trip alerts, create an account.";

const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";
const DEMO_NOTE = "Demo: your password is kept in this browser as a salted hash, never as typed. The real sign-in will be the PITX App's (Supabase Auth).";

// Passenger Create Account and sign-in (entry 119). Used on the demo sign-in page, on the
// site when a Passenger session has no account yet, and on My Account to edit.

const BLANK: AccountInput = {
  first: "",
  middle: "",
  last: "",
  mobile: "",
  email: "",
  emergency: { name: "", relationship: "", mobile: "" },
};

function fromAccount(a: PassengerAccount): AccountInput {
  return {
    first: a.first,
    middle: a.middle,
    last: a.last,
    mobile: a.mobile,
    email: a.email,
    emergency: { ...a.emergency },
  };
}

function MobileInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label>
      {label} <span className="text-red-600">*</span>
      <span className="mt-1 flex items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
        <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">+63</span>
        <input
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="917 123 4567"
          className="!mt-0 !rounded-none !border-0 !shadow-none !ring-0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
    </label>
  );
}

/** Create (no account) or edit (account given) the passenger's details. */
export function PassengerAccountForm({
  account,
  onSaved,
  onCancel,
}: {
  account?: PassengerAccount;
  onSaved: (account: PassengerAccount) => void;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<AccountInput>(() => (account ? fromAccount(account) : BLANK));
  const [agreed, setAgreed] = useState(!!account);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (part: Partial<AccountInput>) => setForm((f) => ({ ...f, ...part }));
  const setEm = (part: Partial<AccountInput["emergency"]>) => setForm((f) => ({ ...f, emergency: { ...f.emergency, ...part } }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!agreed) return setError("Please agree to the Data Privacy notice to create your account.");
    setBusy(true);
    const result = account
      ? updateAccount(account.id, { ...form, first: account.first, middle: account.middle, last: account.last })
      : await createAccount(form, password, confirm);
    setBusy(false);
    if (result.error || !result.account) return setError(result.error ?? "Could not save. Try again.");
    setError(null);
    onSaved(result.account);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <legend className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">Your details</legend>
        <label>
          First name <span className="text-red-600">*</span>
          <input disabled={!!account} autoComplete="given-name" value={form.first} onChange={(e) => set({ first: e.target.value })} />
        </label>
        <label>
          Middle name <span className="text-xs text-slate-500">(optional)</span>
          <input disabled={!!account} autoComplete="additional-name" value={form.middle} onChange={(e) => set({ middle: e.target.value })} />
        </label>
        <label>
          Last name <span className="text-red-600">*</span>
          <input disabled={!!account} autoComplete="family-name" value={form.last} onChange={(e) => set({ last: e.target.value })} />
        </label>
        <div className="sm:col-span-3 grid gap-3 sm:grid-cols-2">
          <MobileInput label="Mobile number" value={form.mobile} onChange={(mobile) => set({ mobile })} />
          <label>
            Email <span className="text-xs text-slate-500">(optional, for e-tickets)</span>
            <input type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </label>
        </div>
        <p className="text-xs text-slate-500 sm:col-span-3">
          {account
            ? "Your name is fixed because your bookings and Discount ID use it. To correct it, ask PITX Customer Service."
            : "Use your name as it appears on your ID. It goes on your tickets as passenger 1."}
        </p>
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <legend className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">Emergency contact</legend>
        <label>
          Full name <span className="text-red-600">*</span>
          <input value={form.emergency.name} onChange={(e) => setEm({ name: e.target.value })} />
        </label>
        <label>
          Relationship <span className="text-red-600">*</span>
          <select value={form.emergency.relationship} onChange={(e) => setEm({ relationship: e.target.value })}>
            <option value="">Select one</option>
            {RELATIONSHIPS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <MobileInput label="Mobile number" value={form.emergency.mobile} onChange={(mobile) => setEm({ mobile })} />
        <p className="text-xs text-slate-500 sm:col-span-3">
          Someone PITX can call if something happens to you during your trip. It isn&apos;t printed on your ticket or shared with the bus company.
        </p>
      </fieldset>

      {!account && ASK_FOR_PASSWORDS && (
        <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <legend className="rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">Password</legend>
          <PasswordInput label="Password" autoComplete="new-password" value={password} onChange={setPassword} hint={PASSWORD_HINT} />
          <PasswordInput label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
          <p className="text-xs text-slate-500 sm:col-span-2">{DEMO_NOTE}</p>
        </fieldset>
      )}

      {!account && (
        <label className="flex items-start gap-2 !text-sm !font-normal !tracking-normal !normal-case !text-slate-800">
          <input type="checkbox" className="mt-1 !w-auto" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            I agree that PITX keeps these details to book my trips and to reach my emergency contact if needed, under the Data Privacy Act
            (RA 10173). My emergency contact knows I&apos;m sharing their number.
          </span>
        </label>
      )}

      {error && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className="rounded bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
          {account ? "Save changes" : busy ? "Creating…" : "Create account"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** Sign in with mobile or email and password (entry 121). Accounts from before 121 set one first. */
export function PassengerSignInForm({ onSignedIn }: { onSignedIn: (account: PassengerAccount) => void }) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [legacy, setLegacy] = useState<PassengerAccount | null>(null);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result: { account?: PassengerAccount; setPassword?: PassengerAccount; error?: string } = legacy
      ? await setFirstPassword(legacy.id, password, confirm)
      : await signInAccount(id, password);
    setBusy(false);
    if (result.setPassword) {
      setLegacy(result.setPassword);
      setPassword("");
      return setError(null);
    }
    if (result.error || !result.account) return setError(result.error ?? "Could not sign in. Try again.");
    setError(null);
    onSignedIn(result.account);
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      {legacy ? (
        <>
          <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Your account was made before passwords were added. Set a password to continue. You&apos;ll use it every time you sign in.
          </p>
          <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={setPassword} hint={PASSWORD_HINT} />
          <PasswordInput label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
        </>
      ) : (
        <>
          <label>
            Mobile number or email
            <input autoComplete="username" placeholder="0917 123 4567 or you@example.com" value={id} onChange={(e) => setId(e.target.value)} />
          </label>
          <PasswordInput label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
        </>
      )}
      {error && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      <button disabled={busy} className="w-full rounded bg-accent py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
        {busy ? "Checking…" : legacy ? "Set password and sign in" : "Sign in"}
      </button>
      {legacy ? (
        <button type="button" className="text-sm text-slate-500 underline" onClick={() => { setLegacy(null); setPassword(""); setConfirm(""); setError(null); }}>
          Back to sign in
        </button>
      ) : (
        <p className="text-sm">
          <button type="button" className="text-brand underline" onClick={() => setForgot((f) => !f)}>
            Forgot password?
          </button>
          {forgot && <span className="ml-1 text-slate-600">Ask PITX Customer Service at the terminal to help you get back into your account.</span>}
        </p>
      )}
    </form>
  );
}

/** No username or password for now (entry 124): tap an account saved in this browser, or the sample one. */
function PassengerPick({ onSignedIn }: { onSignedIn: (account: PassengerAccount) => void }) {
  const accounts = useAccounts();
  const button = "w-full rounded bg-accent px-3 py-2.5 font-semibold text-white hover:bg-accent-dark";
  return (
    <div className="space-y-2">
      {accounts.map((a) => (
        <button key={a.id} type="button" className={button} onClick={() => onSignedIn(a)}>
          Continue as {accountName(a)}
        </button>
      ))}
      {accounts.length === 0 && (
        <button type="button" className={button} onClick={() => onSignedIn(openSampleAccount())}>
          Continue as Sample Passenger
        </button>
      )}
    </div>
  );
}

/** Change password on My Account (entry 121): the current password first. */
export function ChangePasswordForm({ account, onDone }: { account: PassengerAccount; onDone: (changed: boolean) => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const problem = await changePassword(account.id, current, password, confirm);
    setBusy(false);
    if (problem) return setError(problem);
    onDone(true);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold">Change password</h2>
      <PasswordInput label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} />
      <div className="grid gap-3 sm:grid-cols-2">
        <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={setPassword} hint={PASSWORD_HINT} />
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
      </div>
      {error && (
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className="rounded bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-dark disabled:opacity-50">
          {busy ? "Saving…" : "Change password"}
        </button>
        <button type="button" onClick={() => onDone(false)} className="rounded border border-slate-300 px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * The passenger's opening screen (entry 120): sign in first, then Create account and Continue
 * as guest as buttons below it. Create account opens the entry 119 form.
 */
export function PassengerAccess({ onReady, onGuest }: { onReady: (account: PassengerAccount) => void; onGuest?: () => void }) {
  const [mode, setMode] = useState<"signin" | "create">("signin");
  if (mode === "create") {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Create your account</h2>
          <p className="text-sm text-slate-600">Create it once. Your details and emergency contact fill in every booking after that.</p>
        </div>
        <PassengerAccountForm onSaved={onReady} onCancel={() => setMode("signin")} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Sign in to book</h2>
        <p className="text-sm text-slate-600">{ASK_FOR_PASSWORDS ? "Use your mobile number or email and your password." : "Pick an account to continue. No password needed for now."}</p>
      </div>
      {ASK_FOR_PASSWORDS ? <PassengerSignInForm onSignedIn={onReady} /> : <PassengerPick onSignedIn={onReady} />}
      <div className="flex items-center gap-3 text-xs text-slate-400" aria-hidden>
        <span className="h-px flex-1 bg-slate-200" />
        or
        <span className="h-px flex-1 bg-slate-200" />
      </div>
      <button
        type="button"
        onClick={() => setMode("create")}
        className="w-full rounded border-2 border-brand py-2.5 font-semibold text-brand hover:bg-brand-tint"
      >
        Create account
      </button>
      {onGuest && (
        <button type="button" onClick={onGuest} className="w-full rounded border border-slate-300 bg-white px-3 py-2.5 text-left hover:bg-slate-50">
          <span className="block text-center font-semibold text-slate-800">Continue as guest</span>
          <span className="block text-center text-xs text-slate-500">Book without an account. Regular fares only, no discounts or saved details.</span>
          <span className="mt-1 block text-center text-xs text-amber-800">{GUEST_NOTICE}</span>
        </button>
      )}
    </div>
  );
}

/** Read-only summary of the account, for My Account. */
export function AccountSummary({ account }: { account: PassengerAccount }) {
  const rows: [string, string][] = [
    ["Name", [account.first, account.middle, account.last].filter(Boolean).join(" ")],
    ["Mobile", showMobile(account.mobile)],
    ["Email", account.email || "Not set"],
    ["Emergency contact", `${account.emergency.name} (${account.emergency.relationship})`],
    ["Emergency mobile", showMobile(account.emergency.mobile)],
  ];
  return (
    <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-[10rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
