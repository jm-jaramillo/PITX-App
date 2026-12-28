# Project log

Build history of the Ticketing and Boarding module of PITX App.
Owner: @victoriaronald
Repo: <https://github.com/jm-jaramillo/PITX-App>
Plan: [PLAN.md](PLAN.md)
Demo (prototype, dummy data): <https://jm-jaramillo.github.io/PITX-App/modules/ticketing/demo/>

Dates and times are Manila time. Every update is pushed to `main` and logged here,
newest first. Migrations are listed with the entry that added them.

---

## 2026-11-06 - Build plan approved
- PLAN.md is approved by @jm-jaramillo; the Ticketing pages can now be built. The portal card stays "Coming soon" until `docs/modules/ticketing/index.html` exists.

## Decisions as agreed

| Decision | Choice |
|---|---|
| Where Ticketing lives | `docs/modules/ticketing/`, plain pages like the other modules, following CONTRIBUTING.md |
| Source of trips | Trip Scheduling's approved bookings, read only through functions it exposes (proposed in PLAN.md section 2) |
| Who sets the bus for a trip | The operator, through Trip Scheduling's existing plate field. Ticketing reads it |
| Teller scope | One Teller sells for one bus operator only |
| Boarding validation | The automated gate (TOS), not staff |
| Teller refund rule | A Teller refunds any ticket of their operator directly, no approval, until the bus leaves (9 Nov review, entry 18) |
| Users | PITX Admin, PITX Cashier, Operator Admin, Teller, Passenger (9 Nov review, entry 18) |
| Ticket status | Reserved (paid), Boarded, Voided. Picked but unpaid seats are held, not sold (entry 18) |
| Seat layouts | The 8 diagrams in "PTX. OPS. Seat Configuration" (2026-10-27), the same ones Trip Scheduling uses |
| Online payment | QR Ph only. Debit or credit card (EMV) coming soon. No named e-wallets. The counter also shows "QR Ph" (entry 121, confirmed 21 Dec) |
| Seat selection | Online: the passenger picks seats on the seat map (entry 120, reversing 115 online). Counter: sold by count (entry 115). 36 seats until the plate is set, then the bus's own seat count |
| Online discounts | Account owner only, after PITX staff check their ID on site, no ID stored (entries 117, 118). Applied automatically to passenger 1 under Including me, no fare picking (entry 121). Companions pay regular. Booth still honors any valid ID |
| Passenger accounts | Passengers create an account (name as on the ID, mobile, optional email, emergency contact) and sign in to book. The account fills in every booking. Emergency contact is for the passenger only, never on tickets or manifests (entry 119) |
| Opening screen and guests | Passenger sign-in first, with Create account and Continue as guest below. Guests book regular fares only, no Discount ID or My Account (entry 120). Guests keep no history: no My Trips, no emergency contact, no contact details, the pass shows once after paying (entry 121) |
| Passenger password | Sign in with mobile or email plus password, at least 8 characters with a letter and a number. Demo keeps only a salted hash in the browser. The real sign-in will be Supabase Auth, which holds the password, not our tables (entry 121) |
| Who's travelling | The account holder picks Including me (passenger 1, own name locked, own discount can apply) or Others only (not on the booking, no owner discount). No default (entry 120) |
| Phone layout | Passenger and guest screens on phones follow an airline booking app pattern: search card with sheets, date strip, sticky step header, one main button in a bottom bar, bottom tabs. Desktop, tablet and staff unchanged (entry 122) |
| Boarding pass shape | Portrait, 2.17 tall for 1 wide, name in proper case; the invoice sits in its own card under it (entry 120) |
| Database | The shared PITX project, `ticketing` schema linked to JM's `core` layer (entry 9, replacing entry 6's separate project). See [database/](database/) |
| Source of truth for operators, plates, destinations | `core`. Ticketing keeps only ticket code, PTU/TIN, bus type and fares |
| Demo data | Dev only, and hidden everywhere unless `settings.demo_mode` is on |

Still to agree with the other owners: the trip feed functions, the new `teller` and
`account` roles, and how passenger seat requests hand over to Ticketing (PLAN.md
sections 2 and 3).

---

## 124 · No username, password or PIN inside Ticketing for now (28 Dec)

Asked: "remove the password username in ticketing for now. but retain the screen (ie passenger, teller, etc). don't touch the pitx.admin and other operator in the main password"

| Screen | Before | Now |
|---|---|---|
| Passenger sign-in | Mobile or email, and password | Tap a saved account, or Sample Passenger if none is saved. Create account and Continue as guest stay |
| Create account | Asked for a password | No password section |
| My Account | Change password button | Hidden |
| Teller, Start your shift | ID no. and PIN | Tap your name |
| Teller, Screen locked (10 idle minutes) | PIN | Tap Continue |
| Teller Access (Operator Admin) | PIN when adding staff, Reset PIN | Both hidden |
| Staff sign in (local copy only) | Name | Role only |

- **Not changed:** the PITX App main login (`docs/login.html`), so pitx.admin and the operator accounts still sign in with their password before Ticketing opens. The approval password on refunds and reprints is also unchanged.
- **Effect:** anyone past the main login can open any passenger account saved in that browser, or sell under any teller's name. Shift and sales records no longer prove who sold. Turn this back on before real sales.
- **To turn back on:** set `ASK_FOR_PASSWORDS` to `true` in `prototype/src/lib/sign-in.ts` and rebuild. Saved passwords and PINs still work. Accounts made meanwhile set a password at their next sign-in; staff added meanwhile need Reset PIN.
- Checked on the local copy with demo data: all roles, create account, guest, start shift, unlock, and adding staff. Typecheck, lint and build pass.

## 123 · Phone layout for staff screens (23 Dec)
Under 640 px only. Passenger screens (entry 122), tablets and desktops keep their layout.

| Screen | On a phone now |
|---|---|
| All staff pages | Bottom tab bar with the role's first four pages, and "More" for the full menu |
| Tables up to 10 columns | One card per row, each value under its column name (`lib/phone-tables.ts`) |
| Wider tables (Reports transactions, Overview route groups) | Still scroll sideways, first column stays in place |
| Onsite Ticketing | Passenger name on its own full-width row, fare type and fare under it |
| Shift badge | Name and End shift only, so the top bar fits |
| Fields and buttons | 16 px text so iPhones don't zoom, about 44 px to tap |

- `pitx-shared.css` is a fresh copy of `docs/shared/styles.css` with its new phone section.
- Checked in the browser with demo data, as PITX Admin, PITX Cashier, Operator Admin and Teller: no sideways page
  scroll at 360 px. One cash sale from Start shift to boarding pass worked at 390 px. Typecheck, lint and build pass.
- Not tested: a real phone, the camera scan, and card or QR Ph sales at phone size.

## 122 · Phone layout for passengers, modeled on an airline booking app (22 Dec)

Asked: "make the mobile view like cebpac"

My Trips, from a screenshot of Cebu Pacific's "My Bookings" that Ronald sent in the main Ticketing session: "Make it like cebpac like this", then "this is an airline tho, maybe not fully applicable for bus". Left out as airline-only: Find booking (the lookup was removed in 121 and guests keep no history), flight wording, check-in and baggage add-ons, chat and mascot, and their Home / Menu tabs.

Only the **passenger and guest screens on phones** (under 640 px wide) change. Desktop, tablet and every staff screen are the same as before. We took the layout and flow only: no Cebu Pacific name, logo, images, colors or text.

**Reference.** The Cebu Pacific phone layout was **not viewed**. The browser could not be set to phone width, so only their desktop home page was seen. The layout follows the list below, which describes the common airline phone pattern.

**What changes on a phone**

| Screen | Before (phone) | Now (phone) |
|---|---|---|
| Menu | Side menu behind a ☰ button | **Bottom tab bar**: Book, My Trips, Discount ID, Account, Availability. Guests see only Book and Availability. Hidden during booking steps |
| Top bar | Page title and avatar | Slim bar: small PITX logo (goes to Book) and the 44 px avatar |
| Search (step 0) | Desktop form squeezed into one column, destination list under it | **One card**: From (PITX, fixed), To, Departure, Passengers as tap rows, then one full-width **Search trips** button. To, date and passengers open as **bottom sheets**. "Book again" stays below |
| To sheet | n/a | Full-screen sheet: type a town or province, or browse by region. Picking a place fills To and closes the sheet. Search then moves on. (Desktop still jumps straight to results) |
| Every booking step | Page title, 5-step stepper, hold banner | **Sticky step header**: Back ‹, "Step N of 5", step name and destination, the hold timer, and a progress bar. Page title, stepper and hold banner hidden |
| Results | Day chips and filter chips inline | **Date strip** (scrolls sideways, trip count per day, days with no trips disabled, picked day kept in view). **Sort and filter** button opens a sheet with sort, time, operator and class, and "Show N trips". Trip cards: big departure time, operator, class, bay, seats left, fare on the right. Nothing new is shown that the data doesn't have |
| Seats | Pop-up with fixed 2.6 rem seats | **Full screen**, seats 2.85 rem (about 46 px) so the map fills the width, legend on top, picked seats and Confirm in the bottom bar, 44 px close |
| Passengers | All passenger forms open | **One card per passenger** that opens and closes, showing the name (or "Name to fill in") and **✓ Done** or **To fill in**. After confirming seats, the first one to fill in opens. "Next: passenger N" moves on |
| Payment | Pay options, then the summary | **Trip summary first**, then QR Ph (EMV coming soon), then Before you travel |
| Bottom bar | Floating bar with Back and the main button | Full-width bar with seats, total and **one main button**, safe-area padding. Back is in the step header. The bar **hides while typing** so it never covers a field or the keyboard |
| My Trips | Stacked sections: reservations, Upcoming, Past and cancelled, expired reservations | **Upcoming** and **Past** tabs on a tinted panel with white rounded cards. Upcoming: open cash reservations and upcoming tickets. Past: boarded, departed, cancelled and refunded tickets, then expired or cancelled reservations. Each tab has its own empty state: our own bus drawing, "No upcoming trips" or "No past trips", one line, and a full-width **Book a trip**. Cards keep the date, logo (small, beside the operator), seat or Pax No., bay, fare, status, View e-ticket and Cancel trip with the refund amount. Trip alerts stay above |
| Confirmation | Summary and invoice first, then passes | **Boarding pass first**, then the summary and print, then invoice details. Guests get a short "Save your boarding pass now" line above the pass |
| Sign in | Tall brand band, form below the fold | Compact brand band, form starts near the top |
| Ticket Availability | Side menu overlay | Unchanged, so its slicers stay. Its menu button sits above the tab bar |

**Rules for every phone screen**

- Fields are **16 px** or larger, so iPhones don't zoom in when typing.
- Buttons and links are at least **44 px** tall. The page title's "?" keeps its look with a 44 px tap area.
- Bottom tabs, sheets and bars add the phone's **safe-area** bottom padding. The page now allows content under the notch (`viewport-fit=cover`). Pinch zoom is still allowed.
- Back in the step header goes one step back. From results it clears the trip and returns to search.

**Kept from earlier entries**

Sign-in first with Create account and Continue as guest (120). Guests keep no history and give no contact details (121). Including me or Others only, no default (120). One passenger count, discount from verification (121). QR Ph, EMV coming soon (121). Pass portrait 2.17:1, name as typed (120). Emergency contact never on passes (119).

**Checks** (localhost, built-in browser, generated test values not written here)

| Check | 360×800 | 390×844 | 430×932 |
|---|---|---|---|
| No sideways scroll (search, results, seats, passengers, payment, confirmation) | ✓ | ✓ | ✓ (search, results, seats) |
| Sign in / create account | Sign-in page ✓ | Create account ✓ | Sign in by email and password ✓ |
| Account holder booking: 2 passengers, Including me, seats, names, pay | | ✓ ₱2,700, pass first | Search to seats ✓ |
| Guest booking: To, search, seat, name, pay | ✓ pass first, save line shown | | |
| No default for who's travelling: Search opens the sheet with the note | | ✓ | ✓ |
| Seat size | 46 px | 46 px | 46 px |
| Fields | | 16 px on every step and on Discount ID | |
| Tap targets under 44 px (My Trips, Account, Discount ID, Book, Availability) | | None | |
| Bottom bar hides while a field is focused, back on blur | | ✓ | |
| Tabs: account holder 5, guest 2, hidden during steps 1 to 4 | ✓ | ✓ | |
| My Trips tabs: Upcoming (2) with cards and Cancel trip, Past empty state, Book a trip opens Book. Tabs 44 px | | ✓ | |
| Desktop My Trips | Same stacked sections as before, no tabs | | |
| Boarding pass shape | 336 px wide, 2.197:1 | 366 px wide, 2.170:1 | |
| Desktop Book a Trip (1024 px) | Sidebar, inline search row, stepper, inline who's travelling, picking a place opens results with inline filter chips. Same as before | | |
| Staff (Teller) at desktop and at 390 px | No tab bar, no passenger layout, side menu and 16 px padding as before | | |
| Typecheck, lint | Clean | | |

Fixes found while testing: sheets sat 16 px above the bottom (a spacing rule from the page), a 4 px sideways scroll from the sticky page title, and the pass card overflowing at 390 px. All fixed.

**Not verified**

- A real iPhone or Android phone. Safe-area padding and keyboard behavior were checked in browser emulation only.
- The pass is a little taller than 2.17:1 on the narrowest phones (about 2.2:1 at 336 px) because its text sets a minimum height. From 366 px up it's exactly 2.17:1.
- The My Trips tabs are on phones only. Whether desktop should get them too is for Ronald.
- Screen readers on the new sheets (they have dialog roles, titles and Esc to close, but weren't tested with VoiceOver or TalkBack).

**Files**

- New `src/lib/use-phone.ts` (phone width check).
- `src/app/layout.tsx` (viewport), `src/app/globals.css` (phone section), `src/components/app-shell.tsx` (tab bar, slim top bar, sign-in), `src/components/book-screen.tsx` (search card, sheets, step header, date strip, passenger cards, bottom bar), `src/components/bus-seat-plan.tsx` (seat size variable), `src/app/ticket-group/page.tsx` (pass first).

---

## 121 · Passenger password, guests keep no history, one passenger count, QR Ph only (18 Dec)

Asked: "add password creation in passenger acct. also, guests wont be able to save their history booking trips etc. its function is really just to book and print or ss. if they have travel concerns, we dont control."

Then, on the step 1 passenger-type cards and payment: "no need to show this here since it will be handled in verification. 2. no maya/gcash. its generic QRPH and EVM coming soon."

**Password**

| Where | Before | Now |
|---|---|---|
| Create account | Name, mobile, email, emergency contact | Adds **Password** and **Confirm password**, each with Show / Hide. At least 8 characters, with a letter and a number |
| Sign in | Mobile or email only | Mobile or email **plus password**. A wrong password and an unknown account get the same message: "Mobile, email or password is incorrect." |
| Accounts made before 121 | No password | On their next sign-in they're asked to **set a password** first, then signed in |
| My Account | Edit details | Adds **Change password**: current password first, then the new one twice |
| Forgot password | Not there | "Forgot password?" shows: ask PITX Customer Service at the terminal. No reset flow in the demo |

**Guest**

| Where | Before (120) | Now |
|---|---|---|
| Guest choice (opening screen) | Regular fares note | Adds: "Guest bookings aren't saved. Print or screenshot your boarding pass. For changes, refunds or trip alerts, create an account." |
| Passengers step | Guest typed own mobile, email, address and an emergency contact | **No contact details and no emergency contact.** The same notice shows instead |
| Confirmation | Passes, kept in My Trips | Passes plus a **Save your boarding pass now** box: Print (or save as PDF), take a screenshot with the QR fully showing, and "Once you leave this screen, it won't show again." |
| After leaving or reloading | Found again in My Trips by ref and mobile | **Gone.** The page says the booking isn't shown again, and to bring the payment reference to the bus company's booth if the pass is lost |
| My Trips | Guest lookup by ref and mobile | **Hidden from guests**, and opening it asks them to create an account. The lookup is removed |
| Book a Trip | Guest alerts and reservations for found refs | None for guests |

**Decision made for Ronald (please confirm)**

| Item | Decision | Why |
|---|---|---|
| Guest emergency contact | **Dropped** | PITX won't handle guest travel concerns, so there's no one to call it for. Fewer personal details is better under the Data Privacy Act |
| Guest browser keys from 120 | **Removed.** `pitx-ticketing-guest-emergency` and `pitx-ticketing-guest-refs` are deleted when anyone continues as guest | Nothing about a past guest stays in the browser |
| Guest mobile | **Not kept either.** The ticket, manifest and booth work by ticket no., booking ref and name. The teller doesn't need the mobile to refund or transfer | Data minimization. Without it, a guest gets no trip alerts, which the notice says |

What the guest ticket still holds: passenger name, fare type, seat, trip, payment and booking ref. That's what the teller, manifest and gate need. `bookedBy` reads "Guest".

**Book a Trip: passengers and discount**

| Where | Before | Now |
|---|---|---|
| Step 1, passengers | Four cards (Regular, Student, Senior citizen, PWD) with counters and "Verify your ID first" / "Not your verified ID" | **One count**, 1 to 10 per booking (the demo's stand-in for `online_max_seats`). Signed-in passengers with no verified ID get a small **Discount ID** link |
| Discount | Picked by the passenger on a card and again on step 4 | **From verification only.** A verified, unexpired Discount ID plus **Including me** gives passenger 1 that fare automatically. Everyone else pays regular. Guests and **Others only** never get a discount |
| Step 4, fare | Four fare buttons per passenger | One line: "Senior citizen fare applied (ID verified by PITX)" with the amount and ID expiry, or "Regular fare" |
| Order summary | "Senior citizen discount" | "Senior citizen fare applied (ID verified by PITX)" with the amount off |
| Store check | Unchanged | Still 1 discounted seat, verified, same name as on the ID |

Fix found while testing: under Including me, the holder is the first seat picked, but step 4 listed passengers by seat number. Picking seat 33 then seat 3 marked seat 3 as "You" with a blank locked name. Step 4 now lists passengers in the order picked, so passenger 1 is always the holder.

**Book a Trip: payment**

| Where | Before | Now |
|---|---|---|
| Pay with | GCash, Maya, Credit or debit card | **QR Ph**: "Scan with any bank or e-wallet app that supports QR Ph". **Debit or credit card (EMV), coming soon**, shown but disabled |
| Pass, invoice, confirmation, My Trips refund line | "E-Wallet" | "QR Ph" |
| Counter POS, refund form, Overview, Reports, Excel export | "E-Wallet" | "QR Ph" |

| Item | Decision |
|---|---|
| "EVM" | **EMV** chip debit and credit cards. Ronald confirmed |
| Stored value | Kept as `E-Wallet` and shown as "QR Ph". Old demo tickets read the same way, reports and remittance still add up, and no data change is needed. Demo payment refs now read `DEMO-QRPH-…` |
| Counter label | Also "QR Ph", since a booth e-wallet or bank payment is a QR Ph scan too. Confirmed by Ronald (21 Dec) |
| Terminal Fees wallet top-up | Not changed (GCash, Maya, bank, card). It's a staff page in another module, not shown to passengers |

**Rules**

- Passwords are never stored as typed. Demo storage is a PBKDF2-SHA256 hash (150,000 rounds) with a random 16-byte salt per password, made with the browser's WebCrypto, in the existing accounts key.
- **Demo only.** The browser is not a safe place for accounts. Real sign-in will be Supabase Auth, which keeps the password. Our `ticketing` tables won't hold any password.
- The one-time pass view uses a session-only key that's cleared as soon as the confirmation opens. A reload or leaving the screen hides it.
- Staff sign-in is unchanged (demo, no password).

**Checks** (localhost, generated test values, not written down here)

| Check | Result |
|---|---|
| Account from before 121 signs in | Asked to set a password. Too short refused. Set, then signed in |
| Stored account | Hash and salt only. The typed password isn't anywhere in storage |
| Wrong password / unknown mobile | Same message for both |
| Right password, by email | Signed in |
| Change password | Wrong current refused, letters-only refused, mismatch refused, then changed. Old password stops working, new one works |
| Show / Hide | Switches the field between hidden and plain |
| Create account with password | Account made with a hash, signed in |
| Continue as guest | Old 120 guest keys deleted. Menu shows only Book a Trip and Ticket Availability |
| Guest booking | No contact or emergency fields, notice shown. Paid. Confirmation shows the pass and the save box. Ticket has no contact, email or address |
| Guest reload of the confirmation | "Guest booking not shown again" |
| Guest opens /my-trips | Asked to create an account |
| Booth refund of a guest ticket | Teller (Bicol Isarog) opened it by ticket, refunded ₱1,350 in full, status Voided |
| Step 1 (Juan, verified Senior ID test record) | One counter, no "Verify your ID first" text, no Discount ID link |
| Including me, 2 passengers, seat 33 picked then seat 3 | Passenger 1 is Juan on seat 33, name locked, "Senior citizen fare applied (ID verified by PITX)". Passenger 2 regular |
| Pay | Only QR Ph selectable, EMV card disabled with "Coming soon". No GCash or Maya anywhere on the page. Paid: ₱1,080 Senior + ₱1,350 regular |
| Pass, invoice, total | "QR Ph" |
| Others only, same verified ID | Regular fare only |
| Account with no verified ID | Discount ID link shows on step 1 |
| Teller Overview | Mode of payment shows "QR Ph" |
| Typecheck, lint | Clean (only Next's own `LayoutProps` note and an old unused-variable warning in `ts-week.ts`) |

**Open**

- Password reset: by SMS OTP or by email link, through Supabase Auth. Needs the SMS cost (same as the 120 SMS OTP item) or a mail service.
- SMS OTP sign-in (from 120) stays open.
- Lost guest pass: the booth can find it by booking ref. Whether the booth may reprint it for a guest is for the bus companies to agree.
- Staff passwords are out of scope here. They come with the real sign-in.

---

## 120 · Sign-in first, guest booking, seat selection back, who's travelling, 2.17 boarding pass (18 Dec)

Asked: "i need the default screen is sign in, w option to continue as guest but they wont get discount et al. dont capslock name in boarding pass. make its ratio 2.17:1 (2.17 vertical), make the opening screen login already, then the signup is a button below. bring back the seat selection, maybe me is not default booker (acct holder), w options to select including myself or others. if myself, fix my name, if others exclude me."

| Where | Before | Now |
|---|---|---|
| Opening screen | Staff sign-in with a role picker. Passenger showed Create account and sign-in tabs | **Sign in to book** (mobile or email). Below it: **Create account** (opens the entry 119 form) and **Continue as guest**. Staff use the small **PITX or bus company staff** link |
| On the site (View as Passenger) | Create your passenger account | The same sign-in screen, with the guest option |
| Guest | Not possible | Books at the regular fare. **Discount ID** and **My Account** are hidden from the menu. opening them asks to sign in or create an account |
| Book a Trip, step 1 (account holder) | Passenger 1 was always the holder | **Who's travelling: Including me / Others only**, no default. Picking a destination before choosing asks for it first |
| Seats | No seat map (entry 115): seats held by count, free seating | **Seat map is back online** (step 3). Pick one seat per passenger, held with the seat-hold timer. Trips without a plate show the 36-seat plan with a "Bus to follow" note |
| Passengers step | Names typed per passenger | **Including me:** passenger 1 is the holder's account name, locked. the verified discount can apply to them only. **Others only:** every name typed, no discounts, and the holder's own name is refused |
| Boarding pass | Name in all caps. about 9 by 20 with the invoice inside | **Name as typed, proper case.** Pass is **2.17 tall for 1 wide** (screen and print). The invoice moved to its own card under the pass |
| Pass, manifest, scan, reports | Pax No. | **Seat** for a seat picked online, **Pax No.** for a counter sale. Manifest and report column: Seat / Pax No. |

### What this reverses from entry 115

| Entry 115 | Now |
|---|---|
| No seat map online | Seat map back online |
| Online bar was Route, Trip, Passengers, Payment | Route, Trip, **Seats**, Passengers, Payment |
| Online: seats held by count, "free seating" | Online: seats picked and held one by one |
| Kept from 115 | Counter (POS) still sells by count. 36 seats until the plate is set. Smaller bus renumbers. Transfer trip gives the next open number. Seniors and PWDs rows 1 and 2 stay dropped |

### Rules
- **Guest:** regular fares only (also checked when paying). Contact and an **emergency contact** are typed at booking. The emergency contact must differ from the guest's own mobile.
- **Guest trips** stay in this browser. **My Trips** has a Find trip box: booking ref plus the mobile used. A new guest starts with no trips shown.
- **Others only:** the holder still books, pays and is the contact. They are not a passenger and get no owner discount.
- **Seat on a no-plate trip:** the number stays when the bus is set. On a bigger bus its spot on the plan may differ. A transferred ticket goes back to a Pax No.
- **Boarding pass size:** exactly 2.17 from 350 px wide (desktop, tablets, most phones) and in print (95 mm by 206 mm). On a phone narrower than that the pass grows a little taller so the text stays readable. The QR shrinks with the card (164 px max) and stays well above scanning size.

### Privacy
- A guest's emergency contact is kept by booking ref under its own browser key, never on the tickets, so it can't reach passes, manifests, reports or exports. Same rule as entry 119.

### Checks
Checked in the browser (demo data, localhost):

| Check | Result |
|---|---|
| Opening screen | Sign in, Create account, Continue as guest, staff link |
| Guest menu and discounts | Discount ID and My Account hidden. Student, Senior, PWD locked ("Account only"). /discount-id asks to sign in |
| Guest booking, 2 passengers, Bicol Isarog 6:00 PM | Seats 6 and 9 picked with the timer. emergency mobile same as own refused. paid with the demo e-wallet, PX-113523 |
| Pass | "Ana Santos", "Ben dela Cruz" as typed. Seat 6 and 9. ratio 2.170 at 350 px |
| Guest emergency contact | Stored under the guest key by PX-113523. not on the tickets |
| Guest My Trips | New guest sees 0. wrong mobile refused. ref plus right mobile shows both tickets |
| Holder, no choice yet | Picking a destination asks Including me or Others only |
| Others only, 1 passenger, no-plate trip | 36-seat plan with Bus to follow. own name refused. "Maria Dela Cruz" booked, Seat 6 |
| Including me, 2 passengers | Passenger 1 "Juan Dela Cruz" locked, Seat 7 · You. Back reopens the seat map with seats still held |

- Typecheck (only Next's own LayoutProps note) and lint pass. Database tests not rerun (no SQL change).

### Open
- **Real sign-in: SMS OTP.** The demo has no password or code because we don't fake auth. The real sign-in should be passwordless SMS OTP on the mobile, checked at signup and at each sign-in, using Supabase Auth (phone) with an SMS provider. Cost per SMS to confirm.
- **Priority rows** (seniors and PWDs in rows 1 and 2) were not brought back with the seat map. Bring back?
- **Counter seat map:** the counter still sells by count. Seat picking at the booth too?
- **Guests in the database:** guest bookings need a place in `ticketing` (no `auth.uid()`), and where their emergency contact is kept. Not in a migration yet.

## 119 · Passenger account with emergency contact (17 Dec)

Asked: "in create account - passenger, add emergency contact" and "let's make a passenger create account. so they login to book tickets. then once they have, everything flows there."

| Where | Before | Now |
|---|---|---|
| **Sign in** (Passenger) | Type any name, no account | **Create account** or **I have an account** (sign in with mobile or email). Demo: no password yet |
| **Create account** (new) | None | First, middle (optional), last name as on the ID; mobile (+63); email (optional); **emergency contact**: full name, relationship, mobile. Data Privacy (RA 10173) consent box |
| Passenger pages | Open to any Passenger session | Need an account. Without one (e.g. portal user on **View as Passenger**), the page shows Create account first. Ticket Availability stays open |
| **My Account** (new, Passenger) | None | Shows the details. **Edit details** changes mobile, email and emergency contact. Name is fixed (bookings and Discount ID use it); corrections go through PITX Customer Service |
| Book a Trip, Passengers | Passenger 1 from the session name; contact from the last booking | Passenger 1 = account name. Mobile and email from the account. Shows "Emergency contact: name (relationship) · mobile" with a link to My Account |
| My Trips, Discount ID | Keyed on the typed name | Keyed on the account name, so they follow the account |

**Rules**
- Mobile and email are one account each. A second account with the same mobile or email is refused ("Sign in instead").
- Emergency contact is required, and its mobile must differ from the passenger's own.
- Accounts are saved in this browser under their own key, so Reset demo data and the live or sample data switch don't delete them.

**Privacy (Data Privacy Act)**
- The emergency contact is shown to the passenger only. It is **not** saved on tickets, so it never reaches boarding passes, e-tickets, manifests, reports or exports.
- Database: kept in its own table, `ticketing.passenger_emergency_contacts`, readable by the passenger only. Ticketing staff (who can read `ticketing.passengers`) can't read it.

**Database**
- New migration `supabase/migrations/202612171000_ticketing_passenger_accounts.sql`: optional `email` on `ticketing.passengers`, the emergency contact table, a 6-argument `ticketing_register_passenger(name, contact_no, email, emergency_name, emergency_relationship, emergency_contact_no)` and `ticketing_my_account()`. **Not applied yet**: run it in the Supabase SQL editor. The 2-argument function stays. See [database/README.md](database/README.md).

**Checks**
- Lint passes. Typecheck passes except the existing `LayoutProps` (made by `next dev`).
- Browser test on localhost (dummy account Juan Dela Cruz):
  - No emergency contact: "Enter your emergency contact's name." Same mobile as own: refused. Mobile already used: "Sign in instead."
  - Created the account and landed on Book a Trip with My Account in the menu.
  - Booked Tabaco City 9:00 PM: passenger 1, mobile and email filled in; emergency contact line shown. E-ticket PX-338098 has no emergency contact; the ticket data in the browser has none either.
  - Signed out, signed in by mobile (unknown mobile refused), edited relationship on My Account and saved. Name fields locked. My Trips shows the booking.
  - Passenger session with no account: Book a Trip shows Create account; Ticket Availability still opens.

**Open**
- Which PITX staff may see a passenger's emergency contact, and when (e.g. Terminal Control Center during an incident). Today: nobody but the passenger.
- Real sign-in with password or OTP through the PITX App's Auth, replacing the demo sign-in.
- Should a one-time traveler still book without an account? Today: no, an account is needed online. The booth is unchanged.

## 118 · Discount ID checked on site, nothing stored (16 Dec)

Asked: "id review shall be done on-site. no id needed to store."

| Where | Entry 117 | Now |
|---|---|---|
| **Discount ID** (Passenger) | Upload ID photo, type ID no. and valid-until | Pick the type, enter the name as on the ID, tap **Get my code**. Shows a code (e.g. **DID-3336**) to show with the ID at the terminal |
| **Discount ID Check** (was Review) | PITX Admin, from the uploaded photo | **On site**, PITX Admin or **PITX Cashier**. Search by code or name, check the original ID in person, type the ID's **valid-until** date, then **ID checked, verify** or **Reject** (reason) |
| What's stored | Type, last 4 of the ID, valid-until; photo until decided | Type, name, code, valid-until, who checked. **No ID number, no photo** |
| Ticket | `****` + last 4 | No ID no. on online tickets |
| Gate scan | "check the ID ending 2345" | "Student fare: check the ID." |

Unchanged from 117: online, only the account owner gets the discount (1 seat per booking, name as on the ID); companions pay regular; the booth still honors any valid ID; the gate checks the ID at boarding.

**Checks**
- Typecheck and lint pass.
- Browser test on localhost: passenger got code DID-3336 (Senior). PITX Cashier found it by typing "did-3336". Verifying without the date was refused. With the date, it saved as Verified with no ID number or photo.
- Booking with the verified ID not re-run (same rule as 117, now also needs the valid-until date).

**Open**
- Where on site: which desk does the check (Customer Service desk or the booth area), and its hours.
- Failed ID at the gate: who collects the fare difference. To confirm with Terminal Ops.

## 117 · Online discounts: verified ID, account owner only (15 Dec)

Asked: "update the ticketing. make the passenger registration then can only book the discounted once verified with id application." (Follow-up to: "create account and upload id so we validate them... only add companion that's no discount. only the account owner has the discount.")

| Where | Before | Now |
|---|---|---|
| **Discount ID** (new, Passenger) | Online discount needed only a typed ID no. | Passenger sends once: type (Student, Senior, PWD), name as on the ID, ID no., valid-until date, ID photo. Status: Waiting, Verified, Rejected (with reason), Expired |
| **Discount ID Review** (new, PITX Admin) | None | Queue oldest first, with photo and a 5-point check list. Verify or Reject (reason required). Target: within 24 hours |
| Book a Trip, step 1 | Any number of Student, Senior, PWD | Only the verified type, **max 1**. Others show "Verify your ID first" or "Not your verified ID". Link to Discount ID |
| Book a Trip, Passengers | Any passenger could take a discount and type an ID no. | **Passenger 1 (account owner)** only, named as on the ID. Companions are Regular only. No ID no. typed, shows "ID ending 2345, verified by PITX" |
| Booking check (store) | ID no. not empty | Verified, not expired on the trip date, 1 discounted seat, same type, name matches the ID. Same check for cash reservations |
| Ticket | Full typed ID no. | `****` + last 4 only |
| Gate scan | "Valid. Pax No. N..." | Adds "Student fare: check the ID ending 2345." |

**Privacy (Data Privacy Act)**
- The ID photo is deleted when PITX verifies or rejects.
- The full ID no. is never stored. PITX keeps the type, last 4, valid-until date and who decided.

**Rules unchanged**
- The booth still gives discounts on showing the ID (RA 11314, RA 9994, RA 10754). No app needed.
- Seniors and PWDs travelling with family need their own account for the online discount, or use the booth.

**Checks**
- Typecheck and lint pass.
- Browser test on localhost: sent a test student ID, discounts stayed locked while Waiting, PITX Admin verified it, the photo was gone after verifying, then booked Student + Regular. The ticket saved Student ₱1,080 with `****2345` and the companion Regular ₱1,350.
- Gate scan message not tried in the browser (the trip wasn't in its check-in window).

**Open**
- Who reviews in real life: PITX Customer Care or Ticketing staff. Not yet a separate role in the prototype; PITX Admin stands in.
- Failed ID at the gate: passenger pays the difference at the booth. Who collects it (teller) to confirm with Terminal Ops.
- Process map: add the review step under Ticketing and Boarding 2.0 Online Booking Support.

## 116 · "Seat" relabeled to "Pax No." (11 Dec)

Asked: "Yes, relabel" (follow-up to entry 115's open item).

| Where | Before | Now |
|---|---|---|
| Boarding pass | Seat | **Pax No.** |
| Manifest (screen and print) | Seat | **Pax No.** |
| Reports, ticket list | Seat | **Pax No.** |
| Excel export (Ticket Sales) | Seat | **Pax No** |
| Gate scan result | "Valid. Seat N" | "Valid. Pax No. N" |
| Online receipts and My Trips | Seat N | Pax No. N |
| Online basket | Seat selection: Free | Seating: **Free seating** |
| Boarding pass badge (senior / PWD) | Priority seat · rows 1 and 2 | **Priority boarding** |

- The number is the same internal passenger number (1, 2, 3...). Free seating, so it's not a seat.
- Operator seat marks (blocked seats) are unchanged; they still lower the seat count.
- Typecheck and lint pass. Database tests not rerun (no SQL change).

## 115 · No seat selection: sell by count, 36 until the bus is set (10 Dec)

Asked: "remove the seat selection. problem is we cant sell seats unless we have the seat configuration. but we dont know the bus. so maybe sell the tickets not in seat selection for the smallest bus, ie 36 seater. then will be available instantly as soon as its a confirmed trip in ticketing module. then, if they updated the plate number (and became a 50 seater bus), then its ok we just open more seats."

| Before | Now |
|---|---|
| Seat map at the counter and online; passenger picks a seat | No seat map. Teller sets **How many passengers?** (− / +); passenger picks a trip and goes straight to Passengers |
| No bus or no seat count = On Hold, not on sale | On sale as soon as the trip is confirmed, as a **36-seater** (`BASE_SEATS`), with **Bus to follow** |
| Seat count from the bus layout only | Plate set: the bus's own seat count (less CR / blocked seats). A 50 or 66-seater opens the extra seats right away |
| Rows 1 and 2 for seniors and PWDs only | Dropped with the seat map. Fare type (Senior, PWD, Student) and ID check stay |
| Change seat or trip | **Transfer trip** only; the passenger takes the next open number on the new trip |

- **Holds still work:** the count holds that many seats for the seat-hold time, so two tellers or an online buyer can't oversell.
- **Smaller bus:** if the plate set has fewer seats than already sold, it is refused with how many to move first. If they fit, ticket numbers above the new size are renumbered (no seat numbers anyway).
- **Tickets keep an internal number** (1, 2, 3...) for the manifest and pass. The counter and online screens show passengers as 1, 2, 3, not seats.
- Online step bar is now Route, Trip, Passengers, Payment.
- Reports, availability board, trip list and dashboard now count 36 seats for trips with no bus yet.
- **Open:** the 36 base is an assumption (smallest provincial bus). Confirm with Terminal Ops. Boarding pass and manifest relabel done in entry 116.
- Checked in the browser (demo data): no-bus trip sold at 34 of 36 open with Bus to follow; same trip after setting a 66-seater showed 64 of 66. Online booking held the seat and went straight to Passengers. Typecheck and lint pass. Database tests not rerun (no SQL change).

## 114 · Live trips for operator logins (genesis.ops) (8 Dec)

Asked: "there should be live data under genesis.ops but its not visible here"

- **Why:** live trips came from `tos_trip_feed`, which returns rows to PITX staff only. An operator login got only trips that already have a seat map. The approved Genesis Balanga 8:00 PM has no bus yet, so genesis.ops saw no trips of its own and fell back to the sample month.
- **Fix:** when the staff feed is empty, Ticketing reads approved bookings for the week and the operator's own approved vehicles (plate, body no., seat count), the same rows Trip Scheduling's own pages show a signed-in operator.
- Every approved trip of the operator now shows in live data, with or without a bus. Trips with no bus read **Bus to follow** and stay On Hold until the plate is set.
- A bus with a seat count in its Trip Scheduling registration gets its seat map and goes on sale.
- PITX staff logins are unchanged (staff feed first).
- Not checked signed in as genesis.ops: that needs the account's own sign-in. Typecheck, lint and all 16 test sets pass.

## 113 · Approved trips on the cashier's board (8 Dec)

Asked: "i approved genesis' balanga 8pm today, i want it in the monitoring screen of pitx admin and also in the cashier. its not in the live data."

- Checked the live site: the approved Genesis (GTS) Balanga 8:00 PM trip **is** in the live data and on the Ticket Availability board, with its logo.
- It shows **On Hold** because the approved booking has no bus plate yet in Trip Scheduling, so there is no seat map to sell.
- **PITX Cashier** now has **Ticket Availability** in the menu, the same live board PITX Admin sees.
- Trips with no bus yet now read **Bus to follow** under Available Tickets instead of "-".
- Once the operator sets the plate (with a seat count) in Trip Scheduling, the trip shows its seats and goes on sale.

## 112 · Ticket Booth Monitoring (8 Dec)

Asked: "this should be tb1 first then counter. operator setting no need, its by default. then this should be locked, not selectable unless i change it like separate button. then name this ticket booth monitoring. bus company is full name like victory liner not code."

- **Teller Profiles** is now **Ticket Booth Monitoring** (PITX Admin menu and page title).
- Each counter reads booth first, then counter, e.g. **TB1 · Counter 3**, as plain text. It can't be picked by mistake.
- A separate **Change** button opens the booth pick, then the counter pick, with **Save** and **Cancel**. Moving to another booth takes the lowest free counter there.
- The **Operator setting** column is gone, since selling, refunds and voids are on by default.
- Bus companies show their full name with the logo (e.g. "Genesis Transport Service Inc", not GNSIS), including the Show filter.
- The last column is now **Action** (Change, Close or Reopen).
- Checked in the browser as PITX Admin: rows show "TB1 · Counter 2" with full names, and Change opens the booth and counter picks with Save and Cancel. Typecheck and lint pass.

## 111 · Scan Boarding Pass for PITX Cashier only (8 Dec)

Asked: "remove the pitx admin scan, retain it just in the cashier"

- **Scan Boarding Pass** is gone from the PITX Admin menu. Only PITX Cashier has it.
- PITX Admin opening the scan page directly goes back to Overview.
- Checked in the browser as PITX Admin: the menu has no scan, and the scan page redirects. Typecheck and lint pass.

## 110 · Faster: counter labels and Reports (8 Dec)

Asked: "my app has been too slow after the scan qr module." Also: "no scan boarding pass in pitx admin".

- The slowdown wasn't the scanner. It came from the counter names in entry 105:
  - Each "Ticket Booth 1 · Counter 3" label rebuilt the full teller list by going through every ticket for every bus company, about 350 ms a label.
  - Reports, Teller Monitoring and Teller Access show one label per row, so they took seconds.
  - Now the teller list is worked out once per data change: 50 labels went from about 17 s to 7 ms.
- **Reports** had an older slow spot. The route list went through every route × every ticket × every trip on each render, so every tab switch took about 4 s. It now uses one pass over the tickets and lookups by id. Tab switches take 0.1 to 0.4 s in dev mode, and less on the site.
- Pages measured in dev mode now open in 0.4 to 0.7 s.
- **Scan Boarding Pass for PITX Admin**: it is in the menu (third, after Ticket Availability) and on the site. A device still showing the old menu has an old copy cached. Reload the page, or close and reopen the tab.
- All 16 test sets, typecheck and lint pass.

## 109 · Scan shows what it read (7 Dec)

Asked: "Why not reading? It should clock and say boarded. is it bec its overdue na?"

- The phone camera did read the QR. The ticket wasn't found because the prototype keeps its demo data in each browser. A pass opened on the laptop only exists in the laptop's data, not the phone's.
- It wasn't because the trip was overdue. That gives a different message, "Check-in has closed for this trip" (60 minutes after departure).
- The STOP card now shows **Read:** and the code the camera got. For a ticket that isn't found, it explains that demo data is per device.
- Scanning across devices needs tickets in a shared database (Supabase), the same backend step that live sales need.

## 108 · Scan Boarding Pass, a phone QR scanner for PITX (7 Dec)

Asked: "add a module to pitx cashier to like scan the boarding pass, maybe using a phone as an app and it reads the qr."

- New **Scan Boarding Pass** page for PITX Cashier and PITX Admin, made for a phone.
- **Start camera** opens the back camera, with a frame to aim at the boarding pass QR (the QR holds the ticket no.). The phone vibrates on each read.
- The result is shown big:
  - **BOARD ✓** (green) with the passenger, seat, trip time and destination. The ticket is marked **Boarded** at once.
  - **STOP ✕** (red) with the reason: already boarded, wrong date, voided, trip departed or cancelled, too early, check-in closed, or not found.
- The same QR held in front of the camera counts once (4 seconds apart).
- **Or type the ticket no.** for a torn or dim pass.
- **This session** lists the last 20 scans with OK or NO and the time.
- Reads QRs with the phone's own reader where it has one (Chrome on Android). Elsewhere (iPhone) it uses **jsQR**, a small open-source QR reader (Apache-2.0, added to the prototype's packages).
- The audit log names who scanned ("(QR scan)") instead of "Automated gate".
- **As an app**: open the page on the phone, then use **Add to Home Screen**. The camera needs the site (https), not a plain file.
- Checked:
  - On a phone-size screen, as PITX Cashier, a typed ticket shows STOP for "Already boarded" and for "Wrong date".
  - A new test boards a valid ticket, names the scanner in the audit and refuses the second scan.
  - The camera itself was not tried, since the preview browser has no camera.

## 107 · Timekeeping for operators (7 Dec)

Asked: "add a module in operator to their timekeeping of employees."

- New **Timekeeping** page for the Operator Admin. Start shift is each person's clock in and End shift their clock out, so the shift log is the time log.
- Period: **Today**, **Last 7 days**, **Last 15 days**, **Last 30 days**, or any From and To dates. Pick one staff or everyone.
- Cards: **Hours worked** (people, shifts), **On shift now**, and **Left open** (no clock out, ended when the next shift started, so the hours need checking).
- **Per person**: days, shifts, hours, average per shift, tickets sold. On shift and left open are flagged.
- **Every shift**: date, staff and ID no., counter, clock in, clock out, hours and tickets.
- **Download CSV** for payroll: date, ID no., name, counter, clock in, clock out, hours (decimal), tickets and note.
- Demo data gets sample shifts for the last 6 days: an opening shift (about 5:30 AM to 1:30 PM) and a closing shift (about 1:30 PM to 9:30 PM) at each company's first counter, with the 3 sample staff taking turns. Sample sales from before shifts aren't tied to a person, so past shifts show 0 tickets.
- Checked in the browser as the GNSIS Operator Admin: 3 people, 96h 52m over the last 7 days, the person on shift shown. A new test checks the history, newest-first order and about 8-hour shifts.

## 106 · Refund and void come with selling (7 Dec)

Asked: "basically tellers can both refund and void, i dont think we need to split that function pa."

- The separate **Can refund / void** switch is gone from Teller Access. A counter that can sell can also refund and void.
- The Operator Admin's one switch per counter is now **Can sell, refund, void**. Turning it off stops all three.
- New counters from PITX start with refunds on. Teller Profiles shows "Sells, refunds, voids".
- Refund rules and approvals on the ticket (time windows, percentages, PITX approval steps) are unchanged.
- Typecheck, lint and the reserve, rules and shift tests pass.

## 105 · Booths have counters, time log, hold timer in the header (7 Dec)

Asked: "a ticket booth is like a cinema booth, multiple tellers. a teller is the one with PC teller 1-N ... another group of tellers far, thats another booth", "name each teller. like Ticket Booth 1, Counter 1, Counter 2", "the teller's log could also be their clock in and clock out", and "the 10min green timer moves the map below".

**Booths and counters**

- A booth is one area with a set number of counters (PCs). Each teller profile sits at one counter, given to one bus company: **Ticket Booth 1 · Counter 3**.
- **Teller Profiles** (PITX Admin), per booth:
  - Shows Counter 1 to N, each with its bus company or **Vacant**.
  - Has a **Counters** box to set how many PCs the booth has. It can't go below a counter in use.
  - Each counter's number and booth can be changed. **Close** frees the counter.
- **Give a counter** takes the lowest free counter at the picked booth and says how many are free. It refuses when the booth is full.
- Booths with no number set default to 6 counters, or more if they already have more profiles. Existing profiles are numbered in bus company order.
- The counter name replaces "GNSIS Teller 1" in all of these:
  - sign-in list
  - top bar ("GNSIS · TB1 · Counter 10")
  - account menu
  - Start your shift
  - Teller Access
  - Teller Monitoring
  - Reports
  - boarding pass
  - invoice
- At sign-in, the booth comes from the counter, so the separate Counter pick is hidden for tellers.
- Each profile keeps its own key behind the scenes, so past sales, shifts and reports stay linked.

**Time log**

- Start shift is the person's **clock in** and End shift their **clock out**. The buttons say so.
- Teller Access "Shifts today · time log" shows the counter, staff, clock in, clock out, hours worked, tickets and the cash count.

**Seat hold timer (online booking)**

- The green "seats held" bar used to appear above the seat map on the first pick and push the map down. It is now a small timer pill in the trip header, so the map stays put. It turns red in the last 2 minutes.

Checked in the browser:
- PITX Admin, Teller Profiles: TB2 shows 6 counters. Give a counter for ARDIA took Counter 2, and counters 3 to 6 show Vacant.
- Teller sign-in lists "Ticket Booth 1 · Counter 10" for GNSIS, and the top bar shows the counter.

All 15 test sets, typecheck and lint pass.

## 104 · Dashboards: one KPI strip per role, teller's own counter, clearer charts (7 Dec)

Asked: "improve all dashboardings."

- **Overview, all roles**: the headline cards, Tickets and KPI sections are one row of 4 KPI cards:
  - Seat sales
  - Revenue (or the teller's own tickets)
  - Tickets
  - Ticket time (KPI 11)
- **Ticket time** now says **On target** in green, or how far **over target** in red, with the number of payments.
- **Tickets** card shows online, boarded and voided counts with icons.
- **Teller Overview** is about their own counter:
  - Their tickets today and this shift, with a link to My Sales.
  - Their refunds and their ticket time.
  - **Next trips to sell**: today's departures with seats left, in big tiles.
  - The company-wide route group table is gone for tellers. The hour and payment charts count their own sales.
- **Hour chart** has hour labels (every 1 to 3 hours), dashed gridlines with values, and a line under it giving the busiest hour and the total.
- **Bus company chart** shows the top 9 companies. "Other" is one gray bar that says how many companies it covers.
- Checked in the browser as PITX Admin and as a GNSIS teller. Typecheck and lint pass.

## 103 · My Sales for tellers (7 Dec)

Asked: "teller should also be able to see the seats he sold, so he can refund etc."

- New **My Sales** page in the Teller menu, right after Onsite Ticketing.
- Shows the seats this teller profile sold, grouped by trip (time, destination, date, seat count).
- Each seat is a big tap card: seat no., passenger, fare type, amount, time sold, person on shift, ticket no. and status (Ticketed, Boarded, Refunded, Voided).
- Tap a seat to open its ticket, where the teller can **Refund**, **Reprint** or **Change seat or trip**, same rules and approvals as before.
- Day buttons: Today, Yesterday, 2 days ago, 3 days ago (same 3-day window as the teller's reports), plus **My shift** for only the current person's sales.
- Search by seat no., ticket no. or passenger name.
- Totals: seats sold and amount, plus how many were refunded or voided.
- The ticket page has a **← My Sales** button for tellers.
- Checked in the browser: GNSIS Teller 1, My Sales lists today's seats by trip. A Ticketed seat opens with Change seat or trip, Reprint and Refund, and a Boarded one shows no refund. Typecheck and lint pass. The test sets were not rerun because no store logic changed.

## 102 · Old cash reservation lookup removed (7 Dec)

Asked: "remove this" (the "Collect an old cash reservation" link on Onsite Ticketing)

- The link and its reservation no. lookup are gone from Onsite Ticketing. New cash reservations already stopped in entry 81, so tellers only sell walk-in tickets here.
- The reservation code behind it is removed from the page (seat lock for reserved seats, prefill of passengers). Store data and reports are unchanged.
- Checked in the browser: GNSIS Teller 1, Onsite Ticketing shows no reservation text. Typecheck and lint pass.

## 101 · Touch-first teller screens, Teller Profiles by booth (7 Dec)

Asked: "the interface of teller is more of a touch screen device. improve interface with that in mind. in admin pitx, sort the teller by counter, not by bus company."

**Teller screens (touch)**

- Every Teller screen gets bigger tap targets: fields and dropdowns are at least 48px tall with 16px text, buttons at least 44px, bigger sidebar links.
- **Start your shift**: PIN keypad (1 to 9, Clear, 0, delete). The 4th digit signs in on its own once the ID is entered.
- **Onsite Ticketing**:
  - Day buttons: Today, Tomorrow, the day after, plus Other date.
  - Trips are big tiles (time, destination, seats left), not a dropdown. Tap again to unpick.
  - Bigger Destination and Time chips.
  - Bigger seat map (seats about 58 x 51px).
  - Quick cash buttons: Exact, ₱100, ₱500, ₱1,000 (rounded up to cover the total), with change shown.
  - Bigger Record payment button.
- On shift badge and End shift are bigger too. Other roles keep the normal desktop sizes.

**Teller Profiles (PITX Admin)**

- Grouped by booth in PITX order (TB1, TB2, TB3, TB4, TB6), "No booth set" last. Each header shows how many profiles and bus companies sit there.
- Inside a booth, rows sort by bus company code then profile name, with the company logo.
- Sample profiles that only exist in sales now take the booth they sold at most, so they land under a booth.

Checked in the browser: GNSIS Teller 1, keypad sign-in with GNSIS-1001, day buttons, trip tile, seat pick, ₱500 shows ₱120 change. PITX Admin Teller Profiles shows 5 booths plus 1 profile with no booth. All 15 test sets, typecheck and lint pass.

## 100 · Cash count at each shift (7 Dec)

Asked: "Count at each shift"

- **End shift** now opens a form: the person counts the cash they took this shift and enters it. They never see the system's figure (blind count).
- The system keeps the shift's cash at that moment: cash tickets the person sold on that teller profile (fare and insurance, minus refunds on voided ones), plus reprint fees taken during the shift.
- **Teller Access, Shifts today** (Operator Admin) adds **Cash counted**, **System cash** and **Over / short** per shift. Short is red, over is amber, exact is green. A shift ended without a count (person turned off, profile closed) shows "Not counted".
- **Close Sales** ends the last shift with its count and closes the teller profile for the day. The day's count is the sum of every shift's count.
- Checked in the browser: GNSIS Teller 1, End shift form, count entered, back to Start your shift. Reserve test adds 3 checks (ticket names the person, shift cash equals the cash sale, count and system cash kept). All 15 test sets, typecheck and lint pass.

## 99 · Teller profiles, staff ID and PIN, shifts (7 Dec)

Asked: "maybe we need a separate user credential per booth ... before teller logs in they enter their name or id no. then operator knows who's selling during that shift", then "booth is teller actually. so 1 operator can have multiple tellers. follow id and pin reco. pitx creates the profile."

**How it works now**

| Who | What |
|---|---|
| PITX Admin | New page **Teller Profiles**: makes each operator's teller profiles (one booth account each, named e.g. "A&B Teller 3") at a booth. Can move a profile to another booth, or **Close** it (e.g. the lease ended), which stops it at once and ends any open shift |
| Operator Admin | **Teller Access** has 3 parts: **Teller profiles** (booth, who is on shift now, Can sell, Can refund / void), **Staff** (ID no., name, 4-digit PIN, Reset PIN, On/Off), **Shifts today** (profile, person, start, end, tickets sold). "Add a teller" is gone: PITX makes profiles |
| Teller | After signing in to the profile, **Start your shift** asks for ID no. and PIN. The top bar shows "On shift: name · ID" with **End shift** for the hand-over. The profile stays signed in for the next person |

**Controls**
- Nothing sells, refunds, reprints or moves a seat without a person on shift.
- One person per profile at a time. One profile per person at a time.
- 5 wrong PINs lock the person until the Operator Admin resets the PIN.
- The screen locks after 10 minutes with no activity. The same person re-enters their PIN.
- A shift never ended is closed when the next one starts on a later day, marked "left open".
- Every ticket carries the profile and the person (ID no., name). Audit lines name both.
- Reports' Username column and Teller Monitoring show the person under the profile.

**Demo**
- Sample companies have 3 sample staff each (e.g. GNSIS-1001 to 1003), PIN 1234, shown on the shift screen. Live data has no sample staff: the operator adds them.
- Prototype only: the PIN is hashed in the browser. A real PIN check belongs on the server with the shared database.

- Checked in the browser: GNSIS Teller 1 starts a shift as GNSIS-1001, Operator Admin sees her on shift with 0 tickets, PITX Admin sees every operator's profiles. New shift test (22 checks) and the 14 other test sets pass (reserve and rules tests now start a shift first). Typecheck and lint pass.

## 98 · Bus company logo on My Trips (7 Dec)

Asked: "add bus logo here make it more visual"

- Each trip card on My Trips shows the bus company's logo between the date and the trip details, 48px. Cash reservation cards too.
- Logos come from Trip Scheduling (operator profile), else the sample logo, else the company code on its colour.
- Checked as passenger Juan Dela Cruz: C.U.L. and Genesis cards show their logos. Typecheck and lint pass.

## 97 · Teller Access made simple (7 Dec)

Asked: "idk the purpose of this, but i understand there should be a control from the operator's side in ticket selling of their tellers. maybe simpler"

Purpose: the Operator Admin controls which of its tellers may sell its tickets, and at which booth.

| Before | Now |
|---|---|
| Counter, Sell, Refund / void, Ask reprint, Move seat checkboxes, plus an Access On/Off button | **Booth**, **Can sell** switch, **Can refund / void** switch |

- Can sell off stops the teller at the booth (Sell and Access together). The row turns grey and reads "Stopped".
- Can refund / void stays off for new tellers until trained, and greys out while selling is off.
- Reprint requests and seat moves stay allowed, with no setting.
- Checked as Genesis Operator Admin: GNSIS Teller 2 switched off reads "Stopped · set by Demo Operator", then back on. Typecheck, lint, and the rules, status and booth tests pass.

## 96 · Live data from Trip Scheduling by default (7 Dec)

Asked: "does the data flow from trip scheduling? make all real data coming from there. keep the demo data drop down."

- On the site, every user (Passenger included) now opens on **Trip Scheduling's approved trips**. Before, the sample month was the default and staff had to pick "Use approved trips".
- The tag beside each page title is now a dropdown for staff: **Live data** (green) or **Demo data** (amber). Passengers see the tag only. Hover shows where the data came from.
- The account menu keeps **Refresh from Trip Scheduling** while on live data. "Use approved trips" and "Use sample data (testing)" moved to the tag.
- An operator with no approved trips of its own still falls back to demo data, with a note saying so.
- Every browser starts over on live data once (choice key `pitx-tms-data-96`).

What comes from Trip Scheduling, and what doesn't yet:

| From Trip Scheduling | Not there yet (placeholder) |
|---|---|
| Approved trips: date, time, trip no., destination | Fares |
| Operators, trade names, logos | PTU no., TIN, address, contact |
| Unit (plate, body no., class) and seat count, so the seat map | Province and route group of each destination (worked out from the name) |
| Bay | Ticket booths, tellers, terminal fee rates (Ticketing's own) |
| Seats passengers requested | |

- Checked: typecheck and lint pass, and the local preview still shows the Demo data tag. Live data needs a portal sign-in on the site, so check it there.

## 95 · Bus Assignment and Rules removed (7 Dec)

Asked: "this shouldnt be here anymore. once the unit is set by the operator in trip scheduling, it just flows here.", "i think no need for the rules tab in the pitx admin."

| Removed | Who had it | Why | Old link opens |
|---|---|---|---|
| **Bus Assignment** | Operator Admin | The operator sets the unit in Trip Scheduling, and the trip's bus and seat map flow into Ticketing from there | Overview |
| **Rules** | PITX Admin | Refunds, reprints and closing follow fixed rules the system applies. The cash reservation rules it held no longer matter since cash reservations stopped (entry 81) | Overview |

- Onsite Ticketing's "no bus yet" notes now say the operator sets the unit in Trip Scheduling.
- Checked: `/units` opens Overview, and the menu no longer lists either page. Typecheck, lint, and the 14 test sets pass.

## 94 · Teller Reports: today and 3 days either side (7 Dec)

Asked: "maybe the operator admin can access multiple data, but for the teller only the today +-3 days (for the report only)"

| Who | Report period |
|---|---|
| Teller | **Today, Yesterday, Tomorrow, Last 3 days, Next 3 days, All 7 days (±3)**, or custom dates inside today ±3 days. Daily trips is held to the same 7 days |
| Operator Admin, PITX Admin | Unchanged: Today to Last month, plus any custom dates |

- Reports only. Other teller pages are unchanged.
- Checked in the browser: GNSIS Teller 1 on 7 Dec gets the 6 choices, custom dates run 4 to 10 Dec only. Typecheck and lint pass.

## 93 · Simpler teller Reports, Teller Monitoring by booth (7 Dec)

Asked: "in this teller report, they should focus on their operator so no regional filter, make this dashboarrd simpler", "i want this collapsible. so L1 and L2 are tellers and specific booths", "Teller Monitor = Teller Monitoring"

**Teller's Reports**

| Part | Before | Now |
|---|---|---|
| Filters | Time, Route, Region / group, Boarding gate, Mode of payment, Passenger type, Source, Counter, Username, Status | Route chips, then one row: **Time from / to, Mode of payment, Passenger type, Status** |
| Tabs | Tickets sold, By route group, By bus company, Passengers by route, Breakdowns, Daily trips | **Tickets sold, Passengers by route, Daily trips** |

- Operator Admin and PITX Admin keep every filter and tab.

**Teller Monitoring** (PITX Cashier, renamed from Teller Monitor)

- Level 1 is the booth, level 2 its tellers. Booths open folded, each with "15 tellers · 14 selling · 317 tickets sold". Click a booth to show its tellers. **Expand all / Collapse all** above the table.
- Checked in the browser: GNSIS Teller 1 sees the short filter row and 3 tabs. PITX Cashier sees 5 folded booths, TB1 opens to its tellers. Typecheck and lint pass.

## 92 · Onsite Ticketing, hideable filters, Reports header fix (7 Dec)

Asked: "pos ticketing = onsite ticketing", "no more reservation riggght", "i want a button i can unhide it.", "overlap?"

| Change | Before | Now |
|---|---|---|
| Teller's sale page | POS Ticketing | **Onsite Ticketing** (menu, title, and the "open your counter first" message). Address stays `/pos` |
| Cash reservation lookup | Always shown under the sale | Hidden. New cash reservations stopped in entry 81, so a small **Collect an old cash reservation** link opens it, **Hide** closes it |
| Ticket Availability filters | Always open under the menu link | **Hide filters / Show filters** button on top, remembered on the device. Shows "(on)" when a route or booth is picked while hidden |
| Reports header | The title's sticky background covered the left edge of Search or scan | Search and Print sit inside the title block, nothing covered |

- Checked in the browser: GNSIS Teller 1 sees Onsite Ticketing, the lookup opens and hides, Reports header is clear. Filters hide and show on Ticket Availability.
- Typecheck, lint, and the 14 test sets pass.

## 91 · My Trips in one column (7 Dec)

Asked: "i want these to be 1 col only, not 2 so its more stretched and eyes only look from top to bottom"

- My Trips lists Upcoming, Past and cancelled, and Expired and cancelled reservations in **one column** on every screen size (two columns from 1024px before). Each card takes the full width, read top to bottom.
- Checked in the browser: all trip cards in one column at full width.

## 90 · Phone menu: tap outside to close (7 Dec)

Asked: "I cant tap outside and exit the black menu" (phone, menu open over Ticket Availability)

| On a phone (860px and narrower) | Before | Now |
|---|---|---|
| Open menu | Covered the page, with no way to close it except the ☰ underneath it | A dark backdrop covers the rest of the page. **Tap it to close the menu** |
| Tap a menu link | New page opened with the menu still over it | Menu closes as the page opens |

- Applies to every page and role, not only Ticket Availability. Wider screens are unchanged (no backdrop; the menu sits beside the page).
- Checked in the browser at 375px: backdrop tap closes the menu; tapping My Trips opens it with the menu closed. At 1024px: no backdrop, board table as before.

## 89 · Fix: Ticket Availability showed only destination names on wide screens (7 Dec)

Asked: "wth is this" (board at 1917px: navy destination bands, no trip rows)

| Cause | Fix |
|---|---|
| Entry 88 hid the wide table with Tailwind `hidden` and showed it again from 640px with `sm:table`. The shared PITX stylesheet has `.hidden { display: none !important }`, which wins over `sm:table`, so the table stayed hidden on every screen | The table now uses `max-sm:hidden`: hidden only below 640px, nothing to undo above it |

- No other page uses that pattern (checked).
- Checked in the browser: 1024px shows the table (21 rows) and hides the phone rows. 375px shows the phone rows, no table, no sideways scrolling.

## 88 · Ticket Availability on phones (7 Dec)

Asked: "i want it mobile friendly"

| | Before (phone, 375px) | Now |
|---|---|---|
| Board width | Fixed 900px: destination names and seats left were off the screen | Fits the phone, no sideways scrolling |
| Board heading | Logo, title and legend in one wide row | Stacked: logo, TICKET AVAILABILITY, group and booth, legend, date and clock |
| Trip rows | 5-column table | One compact row per trip: logo, company and A/C or Ordinary, time, then seats left and status |
| Menu button | Top-left, over the logo | Bottom-right, bigger, easy to reach with a thumb (desktop keeps it top-left) |
| Picking a group or booth | Menu stayed open over the board | Menu closes after a pick, back to the board |

- Screens 640px and wider keep the wall-board table as before.
- Checked on a 375px phone view: Ticket Availability, Book a Trip (search, trip list, seat map) and My Trips have no sideways scrolling. Typecheck, lint and all 14 test sets pass.

## 87 · Ticket Availability: All routes, north-to-south order, booths as 2F with routes, menu hides the top bar (7 Dec)

Asked: "why on web its not hiding the strip bar burger left? also, maybe there should be option to view all routes, i cant leave the slicer. also, sort it (north, labazon, mindoro, bicol, visayas, mindanao). also the ticket booth - second floor can be 2F and the route it serves should be visible instantly. northern routes = North Luzon, Tickets Availability = Ticket Availability"

| | Before | Now |
|---|---|---|
| Menu button (☰) on Ticket Availability | Slid the menu away, but the white top bar with ☰ stayed | Menu closed: the top bar hides too, and the board fills the screen from the top. A small ☰ in the corner opens both again |
| Route group | One group always picked | **All routes** first, and on by default. All routes lists North Luzon down to Mindanao, then A to Z |
| Group order | Bicol, Labazon, Mindoro, Visayas, Mindanao, Northern Routes | **North Luzon, Labazon, Mindoro, Bicol, Visayas, Mindanao** (here, Reports and Overview) |
| Northern Routes | "Northern Routes" | **North Luzon** |
| Booth | Dropdown, "TB1 · Second floor" | A list in the sub-menu: **All booths**, then "TB1 · 2F" with what it sells right under it, e.g. "Bicol (Aircon, Deluxe, Luxury)". Book a Trip's booth text is "TB1 (2F)" too |
| Board heading | TICKETS AVAILABILITY | **TICKET AVAILABILITY** |

- Checked: typecheck, lint, all 14 test sets, and in the browser as Passenger (All routes opens on Tuguegarao City first; menu closed: top bar hidden, board at 16px from the top; corner ☰ brings the bar back).

## 86 · Ticket Availability: board from the top, slicers in a sidebar sub-menu (7 Dec)

Asked: "can we move the slicer so we put the screen maximized from top? then what if in ticket availability there will open a sub slicer there."

| | Before | Now |
|---|---|---|
| Page top | Title, route group chips, Booth and Full screen above the board | The red board starts right under the top bar and fills the window |
| Route group | Chips above the board | **Sub-menu under Ticket Availability** in the sidebar, opened only on that page: each group with its trip count, the one on screen highlighted |
| Booth | Dropdown above the board | Booth dropdown in the same sub-menu, with what the booth sells under it |
| Full screen | Button above the board | Full screen in the sub-menu |

- The sidebar and the board share the picks through `lib/board-filter.ts`. The group counts come from one helper (`boardView` in `components/availability-board.tsx`), so the sidebar and the board always agree.
- Collapse the menu (☰) and the slicer hides with it: open the menu to change group or booth.
- Checked: typecheck, lint, all 14 test sets, and in the browser as Passenger (board starts at 75px; Visayas switches the board; TB1 leaves Bicol only, "TB1 sells: Bicol (Aircon, Deluxe, Luxury)").

## 85 · Navy #002060 as the Ticketing colour; My Trips on its own page (7 Dec)

Asked: "#002060 can u use this as the standard color i find the current too bright. also, maybe separate tab for the booked trips."

| | Before | Now |
|---|---|---|
| Main colour | Shared PITX blue (oklch 40% 0.16 258) | **Navy #002060** for buttons, links, headers, the blue bars and the active menu item. Hover #001645, light tint #e8edf6 |
| Booked trips | "My trips" tab under Book a Trip | **My Trips** menu item under Book a Trip, its own page (/my-trips) with the count in the title |

- The colour is set in Ticketing's own `globals.css` only. The shared stylesheet (docs/shared/styles.css) and the other modules stay as they are.
- Book a Trip and My Trips share one screen (`components/book-screen.tsx`, moved from `app/book/page.tsx`). A cash reservation made before entry 81 still opens on My Trips with its reference.
- Checked: typecheck, lint, all 14 test sets, and in the browser as Passenger (Search button rgb(0, 32, 96); menu Book a Trip, My Trips, Ticket Availability; My Trips (3) shows the sample bookings).

## 84 · Book a Trip: pick the town before the bus company (7 Dec)

Asked: "make it that i cant select bus co without selecting the route first."

- **Bus company** is locked and reads "Pick a town first" until a town is in To (typed in full, or the only town that matches). Clearing To locks it again and resets it to All bus companies.
- The "company picked, nothing typed" list from entry 82 is gone, since a company can't be picked without a town.
- Checked: in the browser as Passenger ("Legazpi" unlocks it with 4 companies; clearing To locks it).

## 83 · Book a Trip: company list follows the town, no-trip days locked (6 Dec)

Asked: "bus company should be filtered once i select the town/city. also the calendar should be non selectable if no trip available on that day"

| | Before | Now |
|---|---|---|
| Bus company list | Every company with a trip in the booking window | Once a town is in To, only the companies going there. A company picked earlier that doesn't go there resets to All bus companies |
| Town in To | Calendar followed it only when typed in full | Typed in full, or partly when only one town matches ("Legazpi" = Legazpi City) |
| Calendar | Days with no trip greyed, but only for the town typed in full | Days with no trip to the town, by the company, or both can't be picked: grey, struck-through date, "No trip" |
| Departure date | Stayed on a day with no trip | Moves to the next day with a trip when the town or company changes |

- Checked: typecheck, lint, all 14 test sets, and in the browser as Passenger ("Legazpi" lists 4 companies; with ALPS the date moved from Dec 6 to Dec 8 and the 15 no-trip days can't be clicked).

## 82 · Book a Trip: search by destination, bus company as a separate filter (6 Dec)

Asked: "The search bar should search by destination first, with a separate filter for bus company."

| | Before (entry 59) | Now |
|---|---|---|
| Search box | "To or bus company": town, province or company name in one box | **To**: town or province only |
| Bus company | Typed in the same box | **Bus company** dropdown beside To: All bus companies, or any company with an open trip in the booking window |
| Company picked, nothing typed | n/a | Lists every place that company goes on the date. One place goes straight to its trips |
| Company and destination | n/a | Only that company's places and trips. The trip list opens on that company; All operators is still there |
| Calendar | Trip days of the place or company typed | Trip days to the place, by the company, or both |

- Changing the company clears the open province. "All bus companies" button next to the company name resets it.
- Checked: typecheck, lint, all 14 test sets, and in the browser as Passenger (A. Arandia Line + Legazpi City shows its 5:00 PM trip only).

## 81 · Sample data by default again; no cash online; Genesis name and seat count fixes (4 Dec)

Asked, in order: "no more cash payment option for online booking." · "i just approved the balanga as admin, and now im as passenger, its instantly fully booked?" (shown as Saulog Transit) · "all" (fixes A to C) · "have sample data for ticketing demo (incl passengers)".

**Demo data**
- The demo opens on the **sample month** again, for every role, Passenger included (trips, sales, passenger bookings). **Use approved trips** in the account menu switches the browser to Trip Scheduling's approved trips (entry 80). A choice made before this entry starts over on sample data.
- Approved trips that can't be read, or an operator with no approved trips of its own: back to the sample month, never data an earlier sign-in left in the browser (that leftover data showed the "Saulog Transit, 107 sold of 0 seats" screen).

**Online booking: no cash**
- Payment is GCash, Maya or card only. A passenger who pays cash buys at the booth. Cash reservations made before still show in My trips and at the POS.

**Approved trip shown as Saulog, fully booked** (Genesis BAL1700, plate DNW9008)

| Cause | Fix |
|---|---|
| DNW9008 is registered under trade name "Saulog Transit, Inc." in the vehicle masterfile, and the company name came from the vehicle first | **A.** The approved booking names the company: Genesis Transport Service Inc. No near-name guessing on approved trips |
| Trip Scheduling only sends a bus's seat count when it is one of the 8 standard layouts, so this bus came with 0 seats | **B.** A bus with no seat count shows "Not on sale yet: seat count to follow" (On Hold), not Fully booked |
| | **C.** New migration `supabase/migrations/202612041000_ticketing_seat_layouts_any_capacity.sql`: seat_layouts rows for every capacity from 10 to 80 (2x1 up to 36, 2x2 up to 60, 2x3 above), so list_seat_trips sends any seat count. **Not applied yet**: run it in the Supabase SQL editor. It also lets Trip Scheduling's passenger seat requests accept those buses |
| | **D.** To check: DNW9008's seating capacity in the Trip Scheduling vehicle masterfile. If blank, no migration helps |

- Checked: typecheck, lint and all 14 test sets.

---

## 80 · Tickets sell on approved trips, seats from the approved bus (4 Dec)

Asked: "ideally the ticket ur selling comes from the approved trips... with the approved plate no, the corresponding seat configuration is already there... so u can sell ie 30 seats for a 30 seater bus and 46 for a 46 seater. so all those live selling trips should be available."

| | Before | Now |
|---|---|---|
| Trips on the site | Sample month by default; approved trips only after PITX Admin clicked "Refresh from PITX" | **Approved trips from Trip Scheduling by default**, for every role, Passenger included |
| Seat map | Only 26, 36, 45, 49, 53, 61, 63 and 66 seaters; any other count showed "Seat map not set" | **Any seat count from 10 to 80** from the approved bus: up to 36 seats 2x1, up to 60 2x2, above 60 2x3, odd seats on a short bench or the back row. The 8 PITX layouts stay as they are |
| Sales on approved trips | Made-up sales filled them | **None**: every seat is open to sell. Only sales made in this browser stay |
| Sample trips | Added to a company with no trips, even on approved data | Only on sample data |

- An approved trip needs its plate to sell: the plate's bus gives the seat map. No plate means no bus yet (Bus Assignment).
- Account menu (all staff): **Refresh approved trips**, and **Use sample data (testing)** to go back to the sample month in this browser. If no approved trip can be read, the sample month shows, as before.
- Fares are still placeholders (not in Trip Scheduling yet).
- Checked: new approved test 15 of 15 (30 seater sells 30, 46 sells 46, seat maps from 11 to 80 numbered in full, plate kept, no made-up sales). In the preview a 46 seater shows 46 of 46 open, seats 1 to 46. Typecheck, lint and all 13 other test sets pass. Not yet checked with real approved trips on the site: the feed needs the portal sign-in.

---

## 79 · Switching role opens that role's home page (4 Dec)

Asked: "when i change passenger, maybe the page loads to default home. not like this" (Operator Admin showed "Your role can't open this page").

- **View as** now opens the new role's home page: Passenger on Book a Trip, Operator Admin and PITX Admin on Overview, Teller on its first menu item.
- Any page a role can't open now goes straight to that role's home page instead of the "Your role can't open this page" message (e.g. an old link or the back button).
- Checked in the preview: Passenger on Overview goes to Book a Trip; GNSIS Operator Admin on Book a Trip goes to Overview. Typecheck and lint pass.

---

## 78 · One operator login books, issues and manages (genesis.ops) (3 Dec)

Asked: "DATA FOR TICKETING DIFF USERS IS NOT CONNECTING. NOT LINKED. add sample data for genesis.ops so i can book as passenger and issue as teller/operator under genesis.ops user".

**Why it wasn't linked**

| Cause | Before | Now |
|---|---|---|
| Operator login locked | genesis.ops could only be Operator Admin (entry 71) | View as **Operator Admin, Teller or Passenger**, all for Genesis |
| Passenger swapped the data | Switching to Passenger loaded the sample set again, so after "Refresh from PITX" a booking and the teller's trips were in different data | Passenger uses the same data as staff. No swap |
| Teller name | A portal name isn't on the teller list, so selling could be blocked | Teller view signs in as the company's first teller, e.g. **GNSIS Teller 1**. The portal account is kept on the session |
| No trip left today | Genesis's 2 trips today (04:00, 11:00) had left | Any company login with no trip still to leave today gets 2 sample trips later today (same route and bus, e.g. 19:00 and 21:00 to Clark). Sample data only, not after 10 pm |

**Try it as genesis.ops**
1. Account menu, View as **Passenger**: Book a trip, Clark International Airport, 19:00.
2. View as **Teller**: POS shows the same trip with one seat fewer. Manifest and Tickets show the booking.
3. View as **Operator Admin**: Overview, Reports and Manifest include it.

- Still per browser: data lives in this browser's storage, so a booking on one device or browser doesn't show on another. Sharing across devices needs a server database.
- Checked: in the preview, GNSIS Teller 1 sees 19:00 and 21:00 Clark trips with 53 seats left, and Passenger sees "Clark International Airport · 2 trips". New genesis test 6 of 6. Typecheck, lint, and alerts, book, reserve, fees, rules, seed, report, stale, today, status, group and booth tests pass. The fees test now counts fees on the added trips.

---

## 77 · Sales by route group, with total (3 Dec)

Asked: "like reporting is split per labazon et al on how its reported not just basic ticket sales, aside from the total".

**What it shows**, one row per route group (Bicol, Labazon, Mindoro, Visayas, Mindanao, Northern Routes), then a **Total** row

| Column | Meaning |
|---|---|
| Trips | Trips in the period, not cancelled |
| Seats / Sold / Seat sales | Seats on assigned buses, tickets sold, % filled |
| Online | Tickets sold online |
| Boarded / No-show | No-show counts only once the bus is marked Departed, same rule as the manifest |
| Refunded / voided | Voided tickets |
| Revenue / Share | Pesos and % of the total. Hidden for tellers |

**Where**
- **Overview**, for all roles, above Tickets. Follows the date picker.
- **Reports**, new tab **By route group** (second tab). Follows the company filter for PITX Admin; operators see their own company only.

- Checked (PITX Admin, sample data): Bicol 22 trips, 762 of 1,038 seats (73%), ₱968,900 (42%). Total 52 trips, 1,872 of 2,544 seats (74%), 52 no-shows, 25 voided, ₱2,287,324.
- Typecheck, lint, and alerts, book, reserve, fees, rules, seed, report, stale, today, status, group and booth tests pass.

---

## 76 · Trip alerts: an old ticket no longer hides a bay or time change (3 Dec)

Asked: fix the alerts test that failed after the sample day rolled to 3 Dec.

- Cause, a real bug: alerts take one booking per trip. A passenger with an older ticket on the same trip (no saved bay and time, e.g. a sample booking) and a newer reservation got no alert when the bay or time changed, because the old ticket was picked first.
- Fix: per trip, the alert uses a booking that kept its bay and time when there is one. Still one alert per trip.
- Checked: alerts test 7 of 7 again (bay change, bay and time change, dismiss). Typecheck, lint, and book, reserve, fees, rules, seed, report, stale, today, status, group and booth tests pass.

---

## 75 · Rules instead of approvals; Teller Remittance removed (3 Dec)

Asked: no need for Teller Remittance, the operator guides its own tellers; anything that only needs an override, let the system decide.

**What the system now decides (no approval, password or override)**

| Case | Before | Now |
|---|---|---|
| Refund, trip cancelled | Non-refundable companies needed the PITX Admin | Full refund (100%), whatever the policy |
| Refund, before the bus leaves | Teller, at the company's % | No change |
| Refund, company non-refundable | PITX Admin could override | No refund unless the trip is cancelled |
| Refund, bus already left | PITX Admin could override | No refund (no-show) |
| Reprint | Approval password at the booth | Direct, with the charge, until the bus leaves |
| Close Sales | Close code from the Operator Admin, blind count | The teller enters their count and closes |

**Removed**
- **Teller Remittance** page and close codes, including the "Gives close codes" right. Old links open Reports.
- **Approvals** for operators. No sample requests are made any more.

**Where the operator follows up**
- Reports, Remittance and KPI, Shift Remittance: two new columns, **Counted at close** and **Over / short** (OK or the peso gap), next to Cash to remit.

**PITX Admin**
- Approvals is now **Rules**: a list of what the system applies by itself, plus the cash reservation rules to edit.

**Menus now**

| Role | Menu |
|---|---|
| Teller | Overview, POS Ticketing, Ticket Availability, Close Sales, Manifest, Reports |
| Operator Admin | Overview, Ticket Availability, Teller Access, Manifest, Bus Assignment, Reports, Terminal Fees |
| PITX Admin | Overview, Ticket Availability, Manifest, Rules, Reports, Terminal Fees |
| PITX Cashier | Teller Monitor |

- Teller Monitor status is now Selling or Closed (no Remitted).
- Checked: GNSIS Teller 1 closed with ₱4,000 and no code; GNSIS Operator Admin sees TB1 "Counted at close ₱4,000.00 · Over / short -₱2,276.00" and TB2 "Not closed"; PITX Admin sees the Rules page. Typecheck, lint, and book, reserve, fees, rules (11), seed, report, stale, today, status, group and booth tests pass.
- Known: the alerts test fails on 2 bay/time checks since the sample day rolled to 3 Dec. It fails the same way on entry 74, so it is not from this change. To look into separately.

---

## 74 · Teller Monitor: grouped by booth, icons, frozen header (3 Dec)

Asked: group by booth (the counters are the PITX ticket booths 1 to 6), then the tellers; drop "Not opened properly" and "Counters idle" if not clear; replace "Opening checks" with ticket sales; freeze the table titles when scrolling; add icons and visuals.

| Part | Before | Now |
|---|---|---|
| Layout | One flat list of tellers | A band per booth with its PITX name, e.g. **Ticket Booth 1 (TB1)** · 14 tellers, and its tellers under it. Booths with nobody say "no teller today" |
| Tiles | Counters selling, Closed today, Not opened properly, Counters idle | **Booths open** (of 5), **Tellers selling**, **Tellers closed** (with how many remitted), **Tickets sold** at the booths today. Each with an icon |
| Columns | Counter, Bus company, Teller, Opened, Opening checks, Last sale, Closed, Status | Teller, Bus company (with logo tile), Opened, **Tickets sold**, Last sale, Closed, Status, Flag |
| Status | Selling, Selling not opened, Closed, Remitted | Selling, Closed cash with operator, Remitted. Each chip has an icon |
| Header | Scrolled away | The table has its own scroll area and the column titles stay at the top |
| Date | 2026-12-03 | Today, Thu 3 Dec 2026 |

- Ticket counts only, still no peso amounts for the PITX Cashier.
- The opening checks still apply in POS; they are just not a column here.
- Checked: PITX Cashier on 3 Dec sees 5 of 5 booths open, 57 tellers selling, 4 closed (2 remitted), 1502 tickets; the header stays at the top with the table scrolled 600px. Typecheck and lint pass.

---

## 73 · Ticket Availability: same board for every user (2 Dec)

Asked: in Ticket Availability all users should see the dashboard; operator-specific items belong in their own Overview.

| User | Before | Now |
|---|---|---|
| Operator Admin, Teller | Board showed only their own company's trips (A&B: every group 0, "No more Bicol trips today") | All companies' trips still to leave today, same as the booth screens (PIDS) |
| PITX Admin, Passenger | All companies | No change |

- The route-group tabs and the booth filter work the same for everyone. Picking a booth still narrows to the companies selling there.
- Company-only numbers (seat sales, revenue, advance bookings) stay in each operator's Overview.
- Checked: A&B teller on 2 Dec sees Bicol 5, Visayas 1, Mindanao 1, Northern Routes 1, with Isarog and Arandia trips on the board. Typecheck and lint pass.

---

## 72 · Overview: open seats only on trips still to leave (2 Dec)

Asked: Overview says 8 seats open, but POS has no trip that day and the availability board says no more trips. Which is right?

- POS and the board were right. A&B's only trip today (04:00) had already left. The Overview card counted its 8 empty seats as "still open on 1 trips".
- Now the line under Seat sales splits the two:

| Trips | Shown as |
|---|---|
| Still to leave | "N still open on X trips to leave" (same as POS and the board) |
| Already left | "N went unsold on X trips that left" |
| None left today | "no more trips to sell" |

- The headline (sold of seats offered, % sold) still covers all of the day's trips, so the day's sell-through stays complete.
- "1 trips" now reads "1 trip".
- Checked: A&B teller on 2 Dec reads "37 of 45 seats · 82% sold · 8 went unsold on 1 trip that left · no more trips to sell". Typecheck and book, reserve, rules and seed tests pass.

---

## 71 · Role audit: 10 gaps closed (2 Dec)

Asked: audit the current roles for gaps, then fix all 10.

| # | Gap | Fix |
|---|---|---|
| 1 | An operator's portal login could "View as" Teller and sell under its own name | Operator logins only get Operator Admin |
| 2 | Refund and reprint requests were decided by the PITX Admin | **Approvals** opens to the Operator Admin: own tellers' requests, Approve / Reject. PITX Admin sees all requests read only, plus the reservation rules (rules hidden from operators) |
| 3 | Moving a passenger had no role check and was not in Teller Access | Only the company's Teller or Operator Admin can move. New **Move seat** right in Teller Access |
| 4 | Operator Admin set the bus for a trip, but there was no screen | New **Bus Assignment** page: trips by date, Sold count, bus dropdown (body no., plate, seats). Rows with no bus show in red, departed trips are locked. A smaller bus is refused while sold seats would not fit, and a bus can't be removed once seats are sold |
| 5 | Close codes worked for any teller of the company | Each code is for one named teller |
| 6 | No backup when the Operator Admin is away at closing | New **Gives close codes** right: that teller gets "Close code for another teller" on Close Sales, never for themself |
| 7 | PITX Admin could refund any counter ticket directly | PITX Admin refunds **online** tickets only (gateway). Counter tickets are refunded by the company's teller, from the drawer |
| 8 | Only PITX Admin could mark boarded by hand | The company's Operator Admin can too (gate failure only) |
| 9 | Teller Monitor was view only | PITX Cashier can **Flag** a counter with a note. The operator sees it at the top of Teller Access and marks it handled; the Cashier sees "Sent to operator" or "Handled by" |
| 10 | Teller identity was any typed name | Teller sign-in picks from the company's Teller Access list. Once an operator keeps a list, a name not on it can't sell, refund, reprint or move |

**Also fixed**
- `lib/reports.ts` and `lib/history.ts` used the `@/` import, so the test scripts had stopped loading since entry 64. The earlier "0 fails" were load errors, not passes. Imports are now relative and the tests run again.
- Sample data used old company codes (GEN, LLI). Genesis had no sample reprint request. Now uses GNSIS.
- Updated the old tests for entries 64, 70 and 71 (proper-case route names, no-shows, /units back in the menu, JAMLL code).

- Checked: Teller sign-in lists GNSIS Teller 1 and 2; GNSIS Operator Admin sees 1 reprint request and approves it, no rules form; Bus Assignment refuses DEMO 1202 (53 seats) for MA21100 with seat 61 sold; Cashier flags GNSIS Teller 1 at TB1, operator sees it on Teller Access. Typecheck, lint, and 7 test sets pass (book 7, reserve 26, fees 23, alerts 7, rules 10, seed 48, report 12).
- Still demo only: there are no passwords. Real teller accounts need the portal's user management.

---

## 70 · Roles reset: tellers sell, operators run their tellers, PITX Cashier monitors (2 Dec)

Asked: selling belongs to the Teller; the Operator Admin handles role-based access of their tellers; close sales is between the operator and their teller; the manifest has no not-boarded, so does everyone ride?; the PITX Cashier only monitors teller operations, no data or high-level reports.

| Role | Before | Now |
|---|---|---|
| Teller | POS, Close Sales (code from PITX Admin, cash to PITX Cashier) | POS and Close Sales. Close code comes from **their Operator Admin**, cash goes to **their Operator Admin** |
| Operator Admin | Could sell in POS and close sales | No POS, no Close Sales. New **Teller Access** and **Teller Remittance** pages |
| PITX Cashier | Daily Collection (counted every teller's cash, saw amounts) | **Teller Monitor** only: status and times, no amounts, no ticket counts |
| PITX Admin | Gave close codes in Approvals | Close codes removed from Approvals |

**Teller Access (Operator Admin)**
- Lists the company's tellers (anyone who sold for it shows up on their own) and lets the operator add one by sign-in name.
- Per teller: counter (Any of ours or one booth), **Sell**, **Refund / void**, **Ask reprint**, and Access **On / Off**.
- New tellers start with Sell and Ask reprint on, Refund off.
- Enforced: POS shows "Your Operator Admin hasn't allowed you to sell tickets" and blocks the sale; refunds and reprint requests are blocked the same way; Off or a different counter blocks everything.

**Teller Remittance (Operator Admin)**
- "New close code": one-use, works only for this company's tellers.
- To count / Received tables, own tellers only. Blind count as before: the teller's count and system cash show after the operator submits.

**Teller Monitor (PITX Cashier)**
- Tiles: Counters selling, Closed today, Not opened properly, Counters idle.
- Per teller today: Counter, Bus company, Teller, Opened, Opening checks, Last sale, Closed, Status (Selling, Selling not opened, Closed cash with operator, Remitted).

**Manifest**
- Sample data had every passenger on a departed trip as Boarded. Now about 1 in 20 is a no-show.
- Once the bus has left, "Not boarded" reads **No-show** in red, with the count in the trip line. Fixed "Bay Bay 19" there too.

- Checked: Genesis Operator Admin sees no POS or Close Sales; turned Sell off for GNSIS Teller 1, who then got the block in POS; operator's close code 750690 closed the teller's sales; Cashier monitor lists every teller with no amounts; CLA0400 04:00 manifest shows 48 boarded, No-show: 1. Typecheck, lint, and book, reserve, fees and alerts tests pass.
- Old browser data keeps its all-boarded sample until the sample week renews (next day) or the data is reset.

---

## 69 · Seat sales vs revenue first, bus-shaped seat map, invoice back on the pass (2 Dec)

Asked: Overview should lead with seat sales vs actual revenue, with icons; fewer opening checks; Adult = Regular; a seat map that looks like a bus (door, driver); senior/PWD = priority seating; blocked = reserved; invoice back on the pass at 20:9; POS leads with route and date, reservation lookup below; print the plate no. and body no.

| Part | Before | Now |
|---|---|---|
| Overview headline | Ticket tiles, revenue as one tile | Two cards first: **Seat sales** (sold of seats offered, bar, % sold, seats still open) and **Actual revenue** (pesos, % of full-fare value, average fare). Tellers see only Seat sales |
| Ticket tiles | Text only | Icons: Tickets sold, Online, Boarded, Refunded / voided |
| Open counter | Several checks | 2 checks: printer and QR scanner work, change fund counted |
| Fare type "Adult" | Adult | Shown as **Regular** everywhere (POS, Reports, Manifest, pass, invoice). Stored value unchanged |
| Seat map | Grid of boxes | Bus seen from above: front on the left with **Door** and **Driver** boxes (icons), seats drawn as seats, Back on the right, "N of M available" |
| Seat labels | Not for sale, Senior/PWD | **Reserved**, **Priority seating (senior / PWD)** |
| Boarding pass | Boarding details only, 9:16 | Boarding details, then tear line and the **invoice** (operator BIR header, invoice no., bus no. and plate, driver, conductor, seat, Qty / Desc / Price / Amt, total, VAT lines). Card set to 9:20. Fare chip says "Regular fare" so it is not mixed up with the bus class |
| Invoice no. | One per booking | One per ticket, running per operator in order of sale |
| POS | Reservation lookup at the top | Route and date first. Under the trip: **Bus no., Plate, class, seats, bay, trip no.** Reservation lookup moved below the seat map |

- With the invoice on it the pass is taller than 9:20 (the ratio is the minimum shape). On a thermal roll it prints as one long strip.
- Checked: Genesis Operator Admin Overview (100 of 114 seats, 88% sold; P39,092.00, 83% of P47,030.00), pass with invoice for GNSISTB1-000001, POS bus line "Bus no. 183 · Plate DEMO 1203 · High capacity · 61 seats · Bay 20 · Trip MA21100". Typecheck, lint, and book, reserve, fees and alerts tests pass.

---

## 68 · POS: shorter trip list, destinations by name, one contact per booking (2 Dec)

Asked: the trip list shows too much; destination letters (C, M) are too short; Clark airport is not a town and "Trip Scheduling destinations" is not a province; the passenger boxes are too blocky, so one email for all and just list the names.

| Part | Before | Now |
|---|---|---|
| Trip list | "11:00 · PITX to MARIVELES, BATAAN · MA21100 · High capacity · 58 left · Available" | "11:00 · Mariveles, Bataan · 58 seats left". The status shows only when not Available (e.g. Last Few Seats) |
| Destination filter | Province and Town dropdowns, then first-letter buttons | One row of buttons with the full destination names, plus All. Time of day stays |
| Contact | Contact no. and email per seat | One contact no. and one "Email for the invoice" for the booking, saved on every ticket. The e-invoice goes to that email |
| Passengers | A box per seat | A compact table: Seat, Passenger name, Fare type, Fare. ID no. shows under the row only for Student, Senior and PWD. ★ marks Senior / PWD seats |

- A cash reservation brought to the booth fills the contact and email from its passengers.
- Checked: Genesis teller, 3 Dec, trips read "04:00 · Clark International Airport · 50 seats left" and "11:00 · Mariveles, Bataan · 58 seats left"; sold seats 9 (Senior), 13 and 15 with one email, all 3 tickets carry it, one e-invoice with 1 Senior and 2 Adult lines, P1,064.00. Typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 67 · Boarding pass only, invoice by email, Victory Liner style (2 Dec)

Asked (after a Victory Liner conductor's ticket): make a boarding pass version, and put the invoice details in the email.

| Part | Detail |
|---|---|
| Boarding pass | Boarding details only. The invoice part (entry 56) is gone. A small line says "Your invoice is sent to your email" (or "Invoice issued separately") and "This is not an invoice" |
| E-invoice (email) | New, under the pass on the ticket page and the group page. Email header (From the operator via PITX Ticketing, To the passenger's email, Subject with invoice no., destination and trip). Then a receipt like Victory Liner's |
| Receipt header | Operator name, address, phone, VAT or NON-VAT REG TIN, ACC REG NO, PERMIT NO (PTU), ATP NO, SERIAL NO, MIN |
| Receipt body | INVOICE NO (its own running number per operator, one per payment: e.g. GNSIS-INV-00000012), BOOKING NO, DATE, TIME, FROM PITX, TO, TRIP, BUS NO and plate, DRIVER, CONDUCTOR, SEAT(S), ISSUED AT, PAYMENT |
| Items | Qty / Desc / Price / Amt, one line per fare type (a group sale is one invoice), insurance, TOTAL AMOUNT DUE |
| VAT lines | Non-VAT operator: "VAT EXEMPT SALES" and "THIS DOCUMENT IS NOT VALID FOR CLAIM OF INPUT TAX". VAT-registered: "VAT breakdown to follow (Finance)". Discount ID and signature line for Student, Senior and PWD. Customer service email when set |
| New fields | Company: accreditation no., phone, customer service email. Trip: driver, conductor (from Trip Scheduling). Not set yet, so they show "Not set" or "To follow" |

- Not sent yet: emailing needs a mail service. The preview says so, and so does "No email on file: print this invoice for the passenger".
- BIR details stay placeholders until Finance confirms the wording and numbers.
- Checked: Genesis PWD ticket, pass has no invoice; e-invoice shows GNSIS-INV-00000012, Clark International Airport, 1 PWD ticket at 360.00, VAT exempt lines. Typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 66 · Overview is recent and ahead, history in Reports (2 Dec)

Asked: move "This month vs other months" to Reports. The Overview is just today up to the last 7 days, then the future bookings. All old history goes in Reports.

| Part | Detail |
|---|---|
| Overview period | Today, Yesterday, Last 7 days, Tomorrow, Next 7 days. No This month, Last month or custom dates |
| Overview, new "Advance bookings · next 7 days" | One card per day ahead: tickets already sold, trips, and % of seats sold with a bar. Click a day to show it on the Overview (the dropdown and the title show that date) |
| Reports, new tab "Month vs month" | The scoreboard from entry 65, moved from the Overview. Operator Admin sees their company; PITX Admin all companies, or the operator picked. Not for tellers |
| Reports and Terminal Fees period | Unchanged: Today to Last month, plus Custom dates |

- Checked: Genesis Overview shows 7 day cards (41 tickets sold ahead); Sat 5 Dec card shows 5 tickets with "Sat 5 Dec 2026" in the dropdown and title; Reports "Month vs month" shows the scoreboard. Typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 65 · Smaller period picker, date beside the title, month scoreboard, menus close on outside click (2 Dec)

Asked: the period buttons filled the screen more than the data; print the date or month near the title; compare this month with other months like a game scoreboard; the account menu should hide on a click outside.

| Part | Detail |
|---|---|
| Period picker | One small dropdown (Today, Yesterday, This week, Last 7 days, This month, Last month, Custom dates). From and To show only for Custom dates. Overview has it on the title row. Same picker on Reports and Terminal Fees |
| Date by the title | Under Overview, Reports and Terminal Fees: "Today, Wed 2 Dec 2026", "Yesterday, ...", "December 2026 (to date)", "1 to 7 Dec 2026" or "28 Nov to 2 Dec 2026" |
| This month vs other months (Overview, Operator Admin and PITX Admin) | Revenue or Tickets. Tiles: this month so far; change against the same days last month (▲ up / ▼ down with %); pace for the whole month against last month's close; month rank among the last six by sales per day (🏆 when it's the best). Bars of sales per day for the six months. Route race: top 8 routes this month so far, 🥇🥈🥉, rank move (▲/▼) and change against the same days last month |
| Menus | The account menu (and the other row menus) close on a click outside or Esc |

- The scoreboard always shows this month against the 5 before it, whatever period is picked.
- Demo: the sample data only starts today, so days before it are made-up sales from each route's fare, the same every time and not saved (no storage cost). The panel says so. On PITX data only real tickets count.
- Checked: Genesis Operator Admin, Dec 1 to 2 up 27.6% on Nov 1 to 2, rank #1 of 6, Clark International Airport moved ▲1. Account menu closes on outside click and Esc, stays open on inside clicks. Typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 64 · Capitals for headings only (2 Dec)

Asked: all caps is fine for title blocks for now; route, destination and the rest should not be in capitals.

| Now proper case | Example |
|---|---|
| Route and destination names, everywhere they show (Overview, Reports, Manifest, Trips, Terminal Fees, boarding pass, Excel export) | "CLARK INTERNATIONAL AIRPORT" is now "Clark International Airport" |
| POS: trip list, province and town picks, route lines | "Mariveles, Bataan" |
| Ticket page trip lines, Ticket Availability board destinations | "Tabaco City" |
| Bus company names: Overview subtitle and chart, Reports operator pick, sign-in list, boarding pass | "Cagsawa Travel & Tours" |

- Still in capitals: section and column headings, and codes (DMS, CERES, TB1, plate numbers). Acronyms in names stay capital (PITX, DLTB, C.U.L.).
- Route groups and filters still match: place lookup ignores case.
- Checked: Overview "Passengers served by route" shows "Clark International Airport" and "Mariveles, Bataan"; typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 63 · Bus company logo on top, report per bus company with its routes (2 Dec)

Asked: a logo of the bus company on top, and in the report per bus company, the per route report.

| Part | Detail |
|---|---|
| Logo on top | Every operator now has a logo mark beside its full name. The real logo when Trip Scheduling has one (DLTB in the sample); otherwise a coloured tile with the code (e.g. DMS). The colour comes from the code, so a company keeps the same colour |
| Reports, new tab "By bus company" | One row per bus company: logo, full name, code, number of routes, trips, tickets sold, farebox revenue, average fare, seats sold and share. Click a company to open its per-route report (same columns, share is of that company). Open all / Close all, and a total row |
| Operators | See their own company, already open to its routes |
| Tellers | Ticket counts only, no pesos |

- Follows the period and every filter (route, group, gate, payment, and so on). Cancelled trips and voided tickets are left out.
- Real logos: an operator uploads theirs in Trip Scheduling and it shows here on the live site. Only DLTB has one in the sample.
- Checked: DMS Operator Admin sees "Davao Metro Shuttle (DMS)" with its tile on top and its 1 route (41 tickets, P162,120); PITX Admin sees every company, Ceres opens to its 5 routes. Typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 62 · Operator name in the top bar, Reports sliced by route (1 Dec)

Asked: show the operator's logo and full name instead of the code (e.g. "DMS"), and let operators slice their report per route.

| Part | Detail |
|---|---|
| Top bar | Logo (from Trip Scheduling) plus the full name in proper case, with the code and counter below. No logo: a round badge with the code |
| Reports, Slice by route | Chips above the filters: "All routes" plus one per route, each with revenue and tickets sold for the period, highest revenue first. Click one to slice the report; it drives the same Route filter |
| Who | Operator Admin (their own routes), and PITX Admin once an operator is picked. Tellers see ticket counts only, no pesos |
| Fix | The Route dropdown for an operator listed every company's routes. It now lists only theirs |

- The slice follows Tickets sold, Passengers by route, Breakdowns and the Excel export. Daily trips and Remittance and KPI stay per operator.
- Checked: Ceres, Davao City slice shows 19 tickets and P78,120, matching its chip; typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 61 · Overview: sales distribution by route (1 Dec)

Asked: an operator runs many routes, so the Overview should show how sales split per route.

| Part | Detail |
|---|---|
| Where | Overview, for Operator Admin and PITX Admin (PITX Admin sees the company code before each route). Tellers don't see it, same as farebox revenue |
| Period | Follows the period picker (Today by default) |
| Switch | Revenue or Tickets. Ranking and share % follow the switch |
| Summary | Top route and its share, top 3 routes' share (average fare when there are 3 routes or fewer), routes with sales out of routes that ran |
| Table | Rank, route, share bar with %, revenue, tickets, average fare, seats sold (tickets over seats). Top 8 with "Show all N routes", total row at the bottom |

- Cancelled trips and voided tickets are left out, same as "Passengers served by route".
- Checked: Ceres (5 routes) shows 5 of 5 with shares adding to 100%; typecheck, lint, and reserve, book, alerts and fees tests pass.

---

## 60 · Fix: reservation lost after sign out ("No reservation" at POS) (1 Dec)

Reported: reserved as a passenger on the laptop, signed out, signed in as the operator, POS said "No reservation CAGSA-261201-TAB2100-01".

| Point | Detail |
|---|---|
| Cause | Chrome keeps about 5 million characters per site, shared by all PITX modules on the same address. The sample month is about 3.6 million. When a save went over, it failed silently: the page kept the reservation in memory, and signing out (a page reload) lost it |
| Fix | When a save doesn't fit, the audit lines of the made-up sample sales are dropped, then all but the newest 500 audit lines, and it tries again. Sales, reservations and tickets are kept |
| Warning | If even that doesn't fit, a red banner says new sales and reservations aren't being saved, and how to clear space (Reset demo data, or clear the site's data) |

- Checked with storage capped like Chrome (5.2 million, part taken by another module): reservation made, reload, Cagsawa teller finds it. At 1 million the banner shows.
- Still true: the sample data is remade each new day, so a reservation made today for a later day is gone tomorrow. Fixing that needs the shared database.
- Checks: reserve, book, alerts and fees tests pass.

---

## 59 · Book a Trip: search by bus company too (1 Dec)

| Point | Now |
|---|---|
| Search box | Now "To or bus company" (placeholder "Town, province or bus company"). The suggestion list shows the bus companies with trips that day, marked "Bus company" |
| Results | Typing a company name or code (e.g. "florida", "ceres", "FLOR") lists the company with its logo and the places it goes that day. Places that match the text still show above, under "Destinations" |
| Picking | A place picked under a company opens the trips with that company's filter already set (All operators still available) |
| Search button | A company going to only one place that day opens its trips straight away |
| Calendar | With a company typed in full, the calendar shows its trip days; other days grey "No trip" |

- Checked in the local demo as a passenger: "florida" showed GV Florida with Tuguegarao City, Search opened the 9:30 PM trip. "ceres" showed 2 destinations, picking Davao City opened its trip.

---

## 58 · Every dashboard opens on today, with a period picker (1 Dec)

| Dashboard | Before | Now |
|---|---|---|
| Overview | Today only, no picker | Opens on Today. Pick any period: tiles, KPI 11 times, charts and passengers by route all follow it |
| Reports | Today, with From / To dates | Same default, now with the quick picks too. Title reads "Reports · Today", "Reports · This month", or the dates |
| Terminal Fees | Last 7 days | Opens on Today, with the quick picks |

- Quick picks: Today, Yesterday, This week (from Monday), Last 7 days, This month, Last month. From / To below them for any other period.
- On the 1st, Today and This month are the same dates; only Today lights up.
- "Passengers need attention" on Overview stays about today, whatever period is picked.
- Not changed: Manifest (one day per trip list, already opens on today), Ticket Availability (live board), Close Sales and Daily Collection (the shift being closed or received).
- Checked in the local demo as PITX Admin: all three open on Today; a custom Dec 1 to 3 on Overview moved tickets sold from 1,816 to 2,313.

---

## 57 · Trip change alerts in the app, no SMS (1 Dec)

| Point | Now |
|---|---|
| Alerts | On Book a Trip, the passenger sees an alert when a trip they hold a ticket or cash reservation for changes bay, departure time, or is cancelled. Amber for bay or time ("Trip LIL1430 on Tue, Dec 1 now boards at Bay 8, was Bay 3"), red for cancelled. × dismisses it; a later change alerts again |
| How it knows | Each ticket and reservation now keeps the bay and time it was sold with. Tickets sold before this only get the cancellation alert |
| Wording | "We text you if..." removed from the passenger form and the e-ticket notes. Now says the alert shows on Book a Trip |
| SMS | Not built, by decision. Would need an SMS provider, a registered sender name and a budget |

- Dismissed alerts are remembered in that browser only.
- Checked in the local demo as a passenger: bay and time changed on one ticket in the browser copy only (restored after), both alerts showed, dismiss held after reload.
- Checks: new alerts test (7 checks), book and reserve tests pass.

---

## 56 · Invoice back in the one pass, grey no-trip days, Fully Booked stamp (1 Dec)

| Point | Now |
|---|---|
| Boarding pass | One card again: the invoice sits at the bottom of the pass, after a tear line. Still 400 px wide with phone-style corners, taller because of the invoice |
| Calendar | Days with no trip are no longer hidden. They show grey with "No trip" and can't be picked. Once a place is typed in To, the note says "Trip days to Tuguegarao City. Grey days say No trip" |
| Sold-out trips | Grey card with a red "FULLY BOOKED" stamp across it and "0 seats left", like Victory Liner's results. Can't be picked |

- Checked in the local demo: Tuguegarao City calendar shows weekends grey "No trip". A Dec 2 trip filled up in the browser copy only (restored after) showed the stamp. Pass is one card, invoice inside.
- Checks: book and reserve tests pass.

---

## 55 · Phone-shaped boarding pass, route calendar, readable reservation code (1 Dec)

| Point | Now |
|---|---|
| Boarding pass | Phone-shaped card, 9 by 19.5 like a phone screen (400 px wide). Place of issue and issued by share one box so it all fits. The invoice is its own card under the pass. If a ticket has extra lines the card grows instead of cutting them |
| Calendar | Once a place is typed in To, the calendar shows only the days with trips there ("Showing only the days with trips to Tuguegarao City"). Days with no trip are left empty, for routes that don't run daily |
| Cash reservation | After "Reserve, pay at the booth", My trips opens with a green box: QR and the reference no. to show the teller, the booth and the pay-by time. The teller types it at POS, takes the cash and prints the ticket |
| Reservation code | Readable: operator code, trip date, trip no., then 01, 02... per trip. e.g. FLOR-261202-TUG2130-01 (was PX-R + 6 random digits). POS finds it in any case |
| Contact | Re-enter email removed. Address box spans the full width (still optional) |

- Checked in the local demo: pass at 400 x 871, invoice below. Tuguegarao City shows only its trip days (weekends hidden). Cash reservation made as a passenger: FLOR-261202-TUG2130-01 with QR. Address box full width.
- Checks: reservation test now 25 checks (new: code format), book test pass.

---

## 54 · Book a Trip workflow, ideas from Victory Liner's booking site (30 Nov)

Studied tickets.victoryliner.com (PITX to Olongapo, up to the passenger form, nothing booked). Adopted:

| Point | Now |
|---|---|
| Search bar | One bar on top: To (types or picks from the places open that day), Departure (calendar opens under the bar), Passengers (counts per type open under the bar), Search. Search goes straight to the trips when the place matches |
| Browse | Province cards stay below as "Browse destinations" |
| Seats | Open in a pop-up over the trip list, no page change. "1 / 2 seats picked" counter, picked seats as chips with ×, fare total, Cancel and Confirm seats |
| Hold | Green banner "Your seats are held for 9:58" from the first seat, in the pop-up and on the passengers and payment steps. Red in the last 2 minutes |
| Pinned bar | Seats, fare subtotal, Back and the next button stay at the bottom. "Go to payment" is grey until the form is complete, with the reason shown (e.g. "The two email addresses don't match.") |
| Names | First, middle (optional), last per passenger, as on the ID. The first passenger is the primary booker, filled from the account name |
| Contact | "Primary booker contact": mobile with +63 in front (0917..., +63 917... or 917... all accepted, saved as 0917...), email, re-enter email (must match), address (optional, new) |
| Start date | Opens on the first day with trips still open (late at night today may have none) |

**Not adopted:** arrival time estimate, round trip, address as a required field.

- The address is kept on the ticket (and the reservation) but not printed. Like contact no. and email, it stays off passes, manifests and exports.
- Checked in the local demo as a passenger: search "batangas city" for Dec 1, seat pop-up, hold banner, chips, mismatched email blocked, demo GCash payment. Ticket saved with name "Juan Tester", mobile 09170000000. Phone width checked.
- Checks: book, reserve, fees, booth and rules tests pass.

---

## 53 · KPI numbers fit their cards (30 Nov)

- The number in each KPI tile scales with the tile width, up to the usual 30px. Long amounts (e.g. Farebox revenue ₱1,589,572.00) go a little smaller so they stay inside the card.
- Applies to every KPI tile (Overview and the rest). The unit (tickets, passengers) drops below when space is tight.
- Checked in the local demo on Overview: all 7 tiles fit at 1920 px (revenue 24px, counts 29px) and at phone width 375 px (revenue 16px, counts 19px).

---

## 52 · Page titles stay on top while scrolling (30 Nov)

- Every page's title (Overview, Reports, Terminal Fees, Manifest and the rest) sticks under the top bar, with the "?" and "Demo data" tag.
- The title band spans the page width on the page background, so the content scrolls under it.
- Follows the top bar's height on any screen. Not sticky when printing.
- Checked in the local demo on Overview at 1366 x 700: scrolled 500 px, title stayed under the top bar.

---

## 51 · Ticket is an e-boarding pass, like an airline's (30 Nov)

The Cagsawa ticket is a manual form, so the form look (ruled boxes, class checkboxes) from entry 50 is replaced. Now like PAL and Cebu Pacific boarding passes, with the same data.

| Part | Now |
|---|---|
| Header band | Operator logo, name, "BOARDING PASS", status (Scheduled, Boarding now, Departed, Trip cancelled, Boarded, Voided). Operator's ticket color, PITX blue when not set |
| Top | PITX logo and the large QR (back from before entry 50), ticket no., passenger name, booking ref, non-transferable note |
| Route | PITX to the destination code (e.g. TAB) with town and province, departure time and bay |
| Chips | Bus class, passenger type, "Priority seat · rows 1 and 2" for senior and PWD |
| Details | Departure date, be at the boarding gate before (boarding time), trip no., boarding gate, bus no. and plate, seat, fare, mode of payment, place and date of issue, issued by |
| Notes | Check-in minutes, bring your ID (discount fares), restrictions (non-refundable, non-transferable) |
| Invoice | The original invoice part (entry 39): company, address, TIN and VAT status, invoice no., ATP, approved series, MIN, serial, PTU, regular fare, discount, total, VAT to follow. BIR details still placeholders |

- Dashed tear lines with notches between parts.
- Checked in the local demo at phone width (375 px) on a Cagsawa senior ticket: green band, large QR, route, chips, details and invoice all show. Typecheck and lint pass. Printing not checked.

---

## 50 · Operator logos from Trip Scheduling, passenger booking look, Cagsawa-style ticket (30 Nov)

**Bus logos**
- Logos come from Trip Scheduling's dashboard (operator profile photo), read once per page load for any signed-in portal user: approved bookings give the operator ids, `list_operator_logos()` gives the photo, signed for 12 hours.
- Matched by operator or trade name, so the sample companies get the real logos too, not only PITX data.
- A logo that fails to load shows the company code. Locally (not signed in) the 5 bundled logos stay.

**Book a Trip (passenger)**

| Point | Now |
|---|---|
| Popular from PITX | Removed. "Book again" stays |
| Route step | Blue headings like the trip step: "When are you leaving?" and "Where to?" with the search box in the blue bar |
| Passenger types | Icon per type (regular, student, senior, PWD), tinted tile when picked, ID needed under the name |
| Provinces and towns | Tinted cards with a pin or bus icon, region headings in blue |
| Trip list and summary | Larger operator logo on a white tile |
| Passenger details | Same icons on the fare buttons |

**Ticket / boarding pass / invoice**
- Laid out like Cagsawa's manual ticket (no. 130233 C): operator header with logo, address and TIN, ticket no. in red, ruled boxes (passenger name, bus no., from, date, time, seat no., to, class options with this bus ticked, boarding time and bay, place and date of issue, issued by, fare, remarks), restrictions line, check-in notice, notice to passenger with the QR, BIR invoice part, "Passenger's copy".
- Lines and headings take the operator's ticket color (new: Cagsawa green in the sample). Others use PITX blue.
- Fits a phone (375 px): header wraps, invoice stacks.

- Checked in the local demo: booking route step as a passenger, a Cagsawa senior ticket at desktop and phone width.
- Not checked: logos on the portal (needs sign-in), printing.

---

## 49 · Ticket Availability: heading stays on top, logo keeps its size (30 Nov)

| Point | Now |
|---|---|
| Scrolling | The board scrolls inside its own box, sized to the window. The page title, group tabs, booth picker and the red "Tickets Availability" heading stay in view while the trips scroll under it |
| Full screen | Same: the red heading stays on top while the board scrolls |
| PITX logo | Keeps its shape and size (was squeezed by its column when the window wasn't full screen) |
| Title | "Tickets Availability" stays on one line. The legend wraps instead when space is tight |

- Checked in the local demo at 1440 x 900 as PITX Admin: board scrolled 700 to 800 px with the heading fixed at the top, logo at its true proportions, no sideways scroll.
- Not checked on a real wall screen or in full screen mode.

---

## 48 · Terminal fee rates per vehicle type (30 Nov)

The PITX rates replace the ₱100 sample fee.

| Vehicle type | Fee per dispatch |
|---|---|
| Modern Jeep | ₱11.00 |
| Cavite Bus | ₱20.00 |
| Provincial Bus | ₱100.00 |
| City Bus | ₱20.00 |
| PUJ | ₱10.00 |
| Taxi | ₱10.00 |

- Each dispatch gets its type from the trip's destination: Cavite is a Cavite bus, Metro Manila a city bus, the rest provincial. Ticketed trips are provincial today.
- Modern jeeps, PUJs and taxis aren't ticketed trips. Their dispatches come in once the TOS commuter lanes feed Terminal Fees.
- PITX Admin edits all six rates and the gateway charge on Terminal Fees. Each change is in the audit log.
- Operator Admin sees the rate card next to the wallet.
- The vehicle type shows in the dispatch list and the CSV.
- Checks: fee test now 23 checks, all pass. Seen in the local demo as PITX Admin (rates in the form) and Operator Admin (rate card, no gateway charge). The list was empty there because the sample data starts today.

---

## 47 · Terminal Fee Collection: fee per dispatch, paid from the operator's wallet (30 Nov)

New page **Terminal Fees** for the Operator Admin (own company) and the PITX Admin (all operators). Follows the "Terminal Fee Collection" slide.

| Step | Today (manual) | Now in the app |
|---|---|---|
| 1 Dispatch | Bus dispatched, fee due | Plate read at the exit when the trip leaves |
| 2 Record | Dispatcher lists vehicles by hand | Plate, time and bay logged per dispatch (read no. PR-######) |
| 3 Payment | Cash at the cashier spot | Fee taken from the operator's wallet at once (payment no. TF-######) |
| 4 Report | Totals from the list | Dispatches, fees, paid and owed match the plate reads. CSV download |
| 5 Audit | Paper forms and cash, no trail | Each fee tied to one plate read, one payment and the top-up that funded it |

**Operator Admin**
- Wallet balance and anything owed.
- **Top up wallet**: amount and GCash, Maya, bank transfer or card. Demo only, no real payment.
- A fee the wallet can't cover is **Owed** and is paid from the next top-up, oldest first.
- Never sees the gateway charge.

**PITX Admin**
- All operators or one, same list and totals.
- **Fee setting**: fee per dispatch (sample ₱100, set the real amount) and gateway charge (2%). Rates per vehicle type in entry 48.
- Extra tiles: gateway charge and net to PITX. The gateway charge is carried by PITX, since it may not be charged to operators (for Legal to confirm).

- Trips that left with no unit set have no plate to read, so no fee. They are listed for follow-up in Trip Scheduling.
- Dispatches are taken from trips that have left. The live version reads the TOS exit camera.
- Sample data starts today, so the list fills as today's trips leave. Real PITX data shows the past days too.
- Checks: new fee test (21 checks) passes. Other ticketing checks pass. The 4 older seed-test failures are still there.
- Not checked on screen: the local browser pane refused localhost again.
- Open: the real fee amount, the payment partner and wallet setup (BSP license), and Legal's view on the gateway charge.

---

## 46 · Cash reservation pay-by rules editable (29 Nov)

System Parameters was removed in entry 35, so the rules sit on **Approvals** (PITX Admin only) in a new "Cash reservation rules" box.

| Setting | Default | Allowed |
|---|---|---|
| Hold for up to | 24 hours | 1 to 72 hours |
| Pay at least, before departure | 60 minutes | 30 to 240 minutes |

- The pay-by time is still whichever comes first.
- Applies to new reservations only. Reservations already made keep their pay-by time.
- Each change is in the audit log, old and new values ("Reservation rules changed").
- Fixed in code: no reservation when less than 30 minutes would be left to pay, and 2 unpaid reservations per passenger.
- Checks: reservation test now 25 checks, all pass (teller refused, out of range refused, admin save, new hold time used, audited). Other ticketing checks pass. The 4 older seed-test failures are still there.
- Not checked on screen: the local browser pane refused localhost this time. Logic covered by the tests.

---

## 45 · Cash reservations: reserve online, pay the teller (27 Nov)

**Passenger (Book a Trip)**

| Point | Now |
|---|---|
| Cash option | "Reserve now, pay the teller at PITX". Shows the booth that sells the route (e.g. TB4, second floor) and the pay-by time |
| Pay-by | 24 hours after reserving, or 60 minutes before departure, whichever comes first |
| Too close | No reservation when less than 30 minutes would be left to pay. Pay online or buy at the booth |
| Limit | 2 unpaid reservations per passenger account |
| My trips | New "Reserved, pay in cash at the booth" section: reservation no. (PX-R######), seats, cash amount, booth, pay-by. **Cancel reservation** button (nothing to refund) |
| Expired | Not paid by the pay-by time: the seats go back on sale and it shows under "Expired and cancelled reservations" |

**Teller (POS)**

| Point | Now |
|---|---|
| Find | "Cash reservation no." box at the top of POS. Loads the trip, seats and passengers |
| Collect | Check the IDs, take the cash, record payment as usual. The sale counts in the teller's cash and Close Sales like any counter sale |
| Seats | Locked to the reservation while collecting. "Clear" to sell something else |
| After | Reservation marked Paid. The ticket keeps the reservation no. and shows in the passenger's My trips. Refunds for these are at the booth |

**Seats**
- Reserved seats are held for everyone else (POS, online) until paid, cancelled or expired.
- Ticket Availability counts reserved seats as not open.
- No ticket exists until the teller is paid, so manifest, reports and boarding only see paid tickets.

- Checked in the local demo: passenger reserved seat 12 on a Baliwag trip (TB4 shown), teller at TB4 found it, took ₱600 cash, ticket issued, reservation Paid, hold gone.
- Checks: new reservation test (19 checks) passes. All other ticketing checks pass. The 4 older seed-test failures are still there.
- Open: the counter fare applies at the booth, which can differ from the online fare shown when reserving. Pay-by rules (24 h, 60 min) are fixed in code for now (editable from entry 46).

---

## 44 · Senior / PWD rows at POS, cash paid to the teller (27 Nov)

| Change | Detail |
|---|---|
| POS seat map | Rows 1 and 2 shown in violet, "Senior / PWD only" in the legend, same as online |
| POS fare type | A seat in rows 1 and 2 starts as Senior and only offers Senior or PWD. The seat box says "Senior / PWD only" |
| POS sale check | Selling rows 1 and 2 to a Regular or Student is refused, even if the screen is bypassed |
| Online cash | No more 7-Eleven, Cebuana or M Lhuillier. Cash now means paying the teller at the booth. The payment step names the booth that sells the route (e.g. TB1 or TB4, second floor) and says seats are not held until paid |
| Online cash button | "OK, I'll pay at the booth" lets go of the held seats and goes back to the start. No ticket is made online for cash |
| Cancel refund text | Cash bookings (older ones) say "Refund in cash at the booth" |

- Checked in the local demo: POS as a teller at TB1 (violet rows, Senior/PWD only), Book a Trip cash step as a passenger (booth shown, seats released).
- Not yet: no "reserve now, pay cash at the booth" booking. Cash buyers pick seats at the booth (done in entry 45).
- Checks: all ticketing checks pass. The 4 older seed-test failures are still there.

---

## 43 · Passenger booking review, a month of sample data (26 Nov)

**Sample data to work with today**

| Change | Detail |
|---|---|
| Sample month | Trips and sales for today and the next 30 days (was 7). About 1,400 trips, 3.5 MB in the browser |
| Staff default | Staff views open on the sample month, because Trip Scheduling has no trips left today. PITX Admin: "Refresh from PITX" switches to real trips (remembered), "Use sample data" switches back |
| Seats | Sample sales are spread over the bus, not filled from seat 1. Rows 1 and 2 are only sold to seniors and PWDs |
| Saved data | Older samples (one week, or old sample tickets) are made again on load |

**Book a Trip (passenger)**

| Point | Now |
|---|---|
| When are you leaving? | Month calendar, today up to a month ahead. Days with no open trips are greyed out |
| Book again, Popular, provinces, destinations | No "from ₱900" amounts |
| Capitals | Destinations and operators in proper case ("Naga City", "Cagsawa Travel & Tours"). Acronyms stay (PITX, DLTB, C.U.L.). Labels no longer all caps |
| Sort | "Cheapest" removed (fares are the same). Earliest and Most seats stay |
| Passenger types first | Regular, Student, Senior citizen and PWD are counted in step 1, before seats |
| Rows 1 and 2 | Senior citizens and PWDs only. Shown in violet on the seat plan ("Senior / PWD only"), closed when no senior or PWD is left to seat. Checked again when paying |
| Bus class | The operator's own class name on each trip and in the class filter |
| Payment | Cash added: pay at 7-Eleven, Cebuana or M Lhuillier (demo: paid at once). Not counted in any teller's cash |
| Yellow notes | Now a small "i" tag, note on hover (payment demo note, the rows 1 and 2 note, POS "no counter") |
| My trips: cancel | "Cancel trip" on upcoming online bookings, up to 4 hours before departure (System Parameters refund cutoff). Refund at the operator's refund %, back the way they paid. Not for non-refundable operators (e.g. Cagsawa sample): go to the booth |
| Live schedule | Passengers can open Ticket Availability (the PIDS board), view only |

- Checked in the local demo (passenger view): calendar, types, no "from" prices, proper case, seat plan, Cancel trip, Ticket Availability.
- Not on the site: the senior/PWD row rule applies to online booking only. Tellers at POS can still sell rows 1 and 2 to anyone.
- Checks: new booking checks pass (31 days, rows 1 and 2, proper case, size). The 4 older seed-test failures (entry 39) are still there.

---

## 42 · PITX ticket booths TB1 to TB4 and TB6 (26 Nov)

The sample booths C01 to C08 are replaced by the real ones, from the floor plan.

| Booth | Floor | Counters | Sells now (filters the board) | Proposed (kept for reference) |
|---|---|---|---|---|
| TB1 | Second | 20 | Bicol: Aircon, Deluxe, Luxury | - |
| TB2 | Second | 10 | Bicol: non-AC / Ordinary | Laguna, Batangas, Quezon, Mindoro |
| TB3 | Second | 12 | Mindoro, Visayas, Mindanao | Visayas, Mindanao |
| TB4 | Second | 13 | Bicol, Batangas, Olongapo, Nueva Ecija | Bicol |
| TB6 | Ground | 10 | Laguna, Quezon, Baguio City | Northern Routes |

- Ticket Availability: picking a booth shows only its routes and groups, with "TB1 sells: ..." under the filter and the booth code on the board. The kiosk is not in the booth list.
- Aircon or ordinary: from the bus class ("Ordinary", "Non-AC" = non-aircon), else the aircon flag. Trip Scheduling has no aircon field yet, so real trips count as aircon unless the class says otherwise.
- Olongapo is matched by its province (Zambales), Baguio City by Benguet.
- Sample week: counter sales are made at a booth that sells the route. Two Bicol operators (Bicol Isarog, Bicol Magayon) get Ordinary buses, so TB2 has trips.
- Saved data with the old booths switches to TB1 to TB6 on load. A teller signed in at an old booth moves to TB1.
- Ticket numbers now carry the booth code (e.g. CAGSATB1-000123).
- Checks: 9 new booth checks pass. The 4 older seed-test failures (entry 39) are still there.

---

## 41 · Demo-data banner is now a small tag (26 Nov)

- The yellow banner under every page title ("Real PITX trips, operators and plates from Trip Scheduling... Sales are saved in this browser only.") is gone.
- In its place: a small "Demo data" tag next to the page title. Hover (or tab to it) to read the same note.
- Temporary: it goes when the demo data does.

---

## 40 · Ticket Availability board: tighter header, smaller text (26 Nov)

From the 26 Nov screenshot of the PITX Admin view.

| Part | Before (entry 38) | Now |
|---|---|---|
| Legend | Big white box, 3 rows | Slim row on the red, small swatches |
| Clock | Wrapped to 3 lines | One line |
| PITX logo | Red letters, lost on the red board | White |
| Title | Up to 88px | Up to 52px |
| Destination band | 32 to 76px | 22 to 44px |
| Trip rows | 26 to 60px | 18 to 36px |
| Table heads | 15 to 30px | 13 to 20px |
| "No more trips" box | Tall (64px padding) | Half the height |

- Still full width, still grows with the screen, just less.
- Not checked in the browser: the demo needs the portal sign-in.

---

## 39 · Ticket fields from the operators' manual tickets, rules per operator (26 Nov)

Based on Cagsawa's manual ticket (coupon 130233 C). No passenger address.

**Printed ticket**

| Added | From |
|---|---|
| From / To (was one route line) | Route, "PITX to" dropped |
| Class | The operator's own class name (e.g. Cagsawa: Royale, Royale Elite). Not one PITX list |
| Bus no. (body number), plus plate no. | Trip Scheduling vehicle list (`body_number`) |
| Boarding time | Departure minus the operator's check-in minutes (default 30) |
| Place of issue, Date of issue, Issued by | Booth name and code, sale time, teller (or "Online booking") |
| Restrictions | Non-refundable / refund %, Non-transferable, check-in note |
| BIR part | Placeholders: TIN, VAT status, ATP no., approved series, MIN, serial, PTU, VAT breakdown and invoice wording "to follow" |

**Rules per operator** (not set = PITX default)

| Rule | Effect |
|---|---|
| Refund % (0 = non-refundable) | Teller can't refund a non-refundable ticket. PITX Admin still can (e.g. cancelled trip), at the PITX default |
| Non-transferable | The passenger name can't be changed on a reprint |
| Check-in minutes | Boarding time on the ticket |
| Advance days | No fixed 7 days any more. Selling runs as far ahead as Trip Scheduling has the trip, unless the operator sets a limit |

- Selling until the last minute stays (cutoff 0).
- Bus class comes from the vehicle's bus type in Trip Scheduling (`bus_type`). Also shown in the POS trip list.
- Sample week: Cagsawa is set non-refundable, non-transferable, 30-minute check-in, VAT-registered, like its manual ticket.
- Where the rules are set for real data is open: Trip Scheduling's operator profile is the likely home, since Master Data was removed (entry 35).
- Checks: 10 new checks pass. 4 older sample-data checks in seed-test fail on main before this change too (company with no trips, reprint approvals, company sample trips), likely from entry 37.

---

## 38 · Ticket Availability board: full width, larger (26 Nov)

PITX Admin view of the PIDS board, made to fill the screen.

| Part | Before | Now |
|---|---|---|
| Page width | Capped at 1,300px like other pages | Full screen width (Ticket Availability only) |
| Text sizes | Fixed | Grow with the screen width, so a wall screen or TV shows it large |
| Destination band | 30px | 32 to 76px |
| Trip rows (company, time, tickets, status) | 24 to 30px | 26 to 60px |
| Table heads | Small grey caps (the shared table style was overriding them) | White, 15 to 30px, as on the PIDS |
| Title, PITX logo, legend, clock | Small | Scaled up the same way |
| Operator logos | Fixed box | Scale with the row |
| Full screen | Board could stop short of the screen | Fills the whole screen, scrolls if there are many trips |

- Not checked in the browser: the demo needs the portal sign-in.

---

## 37 · Company codes match Supabase (19 Nov)

- The demo's company codes were invented before the real codes existed. They now come
  from `operator_profiles.operator_code` in Supabase, matched by each operator's portal
  username, so a code shown in Ticketing is the same code Trip Scheduling shows.
- 17 of the 27 demo operators changed. Examples: Bicol Isarog `BIS` to `ISARG`,
  Goldtrans `GBT` to `GOLD`, A. Arandia `ARL` to `ARDIA`, Eastern Goldtrans `EGT` to
  `GTRAN`, GV Florida `GVF` to `FLOR`, Lucena Lines `LLI` to `JAMLL`, A&B Liner `ABL`
  to `A&B`. 9 were already correct (ALPS, CUL, DMS, DLTB, DMMC, ELV, JAC, JAM, JVH).
- Bicol Magayon keeps the made-up `BMG`: that account has no operator profile row in
  Supabase, so there is no real code to copy. It is the only one left unmatched.
- Changed [prototype/src/lib/ts-week.ts](prototype/src/lib/ts-week.ts) and rebuilt
  [demo/](demo/). The rebuild also picked up the shared files `sync-shared` copies:
  the 43 new route gates from Trip Scheduling and the `duplicate` LTFRB badge style.
- No migration. Nothing in Supabase changed; this reads from it.

---

## 36 · Fuller sample sales today (18 Nov)

Made-up ticketing data for today, so Overview, Reports, Manifest and Close Sales have a full day to show. Dummy data only (names, ids "demo-d2-", refs "DEMO-").

| Today's trips | Sample sales |
|---|---|
| Departed | 60 to 95% of seats sold, all boarded |
| Boarding now | 55 to 90% sold, half boarded |
| Later today | 30 to 70% sold, up to 25% more for trips leaving within the next 10 hours |
| When sold | About 3 in 4 tickets sold today from 04:00, the rest in the 3 days before |

- Sample week (as of 18 Nov, 10:30): 51 trips today, 1,704 tickets sold, 929 boarded, 27 voided, farebox revenue P1.97M, 330 online.
- Real PITX trips: sample tickets made before this entry are made again on the next load. Tickets sold in the browser stay. A signed-in Teller gets their share of today's sample sales again.
- Sample week: made again once, so sales made in the browser on the sample week today go.
- Fixed: trips more than 3 days away had sample sale times later than now. Their sales now start 2 days back.
- Only trips that Trip Scheduling has for today get sales. No trips are made up for real PITX data.

---

## 35 · Review 17 Nov: fewer pages, one Reports page, uniform terms (17 Nov)

**Terms**

| Before | Now |
|---|---|
| Sales | Farebox revenue |
| Seats sold | Tickets sold |
| Reserved (ticket status) | Ticketed. Tickets saved in the browser as Reserved load as Ticketed |
| Payment | Mode of payment |
| Fare type | Passenger type |
| Counter / Online | On-site / Online |
| "PITX to NAGA CITY" | NAGA CITY: every route leaves PITX |

**Pages**

| Page | Change |
|---|---|
| Overview | Today only. KPIs: average ticket time, on-site and online. Trips dispatched and queue count removed (dispatch is Trip Scheduling's). Trips table removed. Passengers served by route grouped by the 6 route groups, click a group for its top 5 routes |
| Reports | Tickets Sold and Daily Trips merged in, open to Teller and Operator Admin (own company). One set of filters: trip date, departure time, operator, route, region/group, boarding gate, mode of payment, passenger type, source, counter, username, status, search or scan. Tabs: Tickets sold (with transaction date and time, 50 per page), Passengers by route (all routes by group), Breakdowns, Daily trips, Remittance and KPI. Excel export follows the filters |
| Passengers served by route | Columns: trips, seats available, tickets sold, boarded, vacant seats, load factor. Load factor is now boarded over seats available (was ticketed over seats) |
| Manifest | Pick route, date and departure time. Every ticket buyer, Boarded or Not boarded. Fare column removed. No Undo. Refunded tickets drop off on their own |
| Ticket Availability | Board only. The trip list moved to Reports, Daily trips |
| Removed | Tickets Sold, Boarding (queue count, gate test), Unit Assignment, Master Data, System Parameters. Trips, operators, routes and vehicles come from Trip Scheduling. Old links redirect |

- Average ticket time online: from the first seat held to payment. On-site is unchanged (first seat picked to payment).
- No user ID filter yet: tickets only record the username.

## 34 · Ticket Availability board: provincial routes only, PITX and operator logos (17 Nov)

| | Before | Now |
|---|---|---|
| Cavite and Metro Manila trips | In Labazon | Off the board, since they aren't provincial ticketed. Labazon is Laguna, Batangas and Quezon |
| Board header | "PITX" in text | The PITX logo |
| Operator logos (real PITX data) | DLTB only | The logo each operator uploaded in its Trip Scheduling profile. Operators with no upload show their code, and DLTB keeps its file |

- Logos are read as the signed-in PITX staff user (operator_profiles and the private operator-docs bucket, links valid 12 hours, refreshed on each load).
- Sample data still has only the DLTB logo: no other logo files are in the repo.

## 33 · Daily Trips is now Ticket Availability, in the PIDS board format (17 Nov)

The page opens on a board that looks like the booth screens: red header, legend, live Manila clock, a navy band per destination, then Company (logo), Aircon, Time, Available Tickets and Status.

| | Before | Now |
|---|---|---|
| Name and link | Daily Trips, /trips | Ticket Availability, /availability (old /trips links redirect) |
| Default view | Table of every trip on a date | Board of today's trips still to leave, one route group at a time |
| Route groups | None | Bicol, Labazon, Mindoro, Visayas, Mindanao, Northern Routes (Other shows only when a destination isn't on the list yet) |
| Booth filter | None | Pick a booth to show only the bus companies assigned to it in Master Data, Counter Assignment. A booth open to all shows every trip |
| Status words | Available, Last Few Seats, Sold Out, On-Hold | As on the PIDS: Available, Selling Fast, Not Available (Sold Out in red), On Hold |
| Admin tools | Stop selling, seat marks, log | Same, under the Trip list view |

- Groups follow the destination's province (places.ts). Labazon covers Laguna, Batangas and Quezon, plus Cavite and Metro Manila. Confirm with Ops.
- Full screen button for showing the board on a monitor.

## 32 · Sample data always covers today and this week (17 Nov)

The sample week was made once, on the day the browser first opened the demo (about 11 Nov), and saved. By 17 Nov those trips were all in the past, so today and this week had no trips, sales or bookings.

| | Before | Now |
|---|---|---|
| Sample data | Made once and kept, so it went stale | Made again on the first visit of each day: today plus the next six days of trips, sales, counter work and the signed-in user's own samples |
| Kept across days | Everything | Who is signed in, and System Parameters. Sales and changes made in the browser on earlier days start over |
| Real PITX data (site, staff views) | Today and the next 2 days | Today and the next 6 days, the same week as the sample data |

- Next.js updated from 16.4.3 to 16.4.6. The build was stopping on Next.js's security check (advisory GHSA-mfr8-8qww-v76h).

## 31 · Fewer pages: Daily Trips and Boarding merged (17 Nov)

Overlapping pages are merged, and the sidebar groups from entry 30 are removed (a plain list again). The PITX Admin now has 10 links instead of 12.

| Before | Now |
|---|---|
| Daily Trips (PITX Admin) and Ticket Availability (everyone) | **Daily Trips** for PITX Admin, Operator Admin and Teller. It shows the bus company, fare, seats sold, seats left with the availability status (Available, Last Few Seats, Sold Out, On-Hold) and the trip status. Filters: All, Still to leave, and each availability status |
| Queue Count and Gate Test (PITX Admin) | **Boarding**, one page with two tabs: Queue Count and Gate Test |

- Bus company staff see only their own company's trips on Daily Trips, read only. Stop selling, seat blocks and the trip log stay with the PITX Admin.
- The remark now shows under the trip status instead of in its own column.
- Old links still work: `/availability` opens Daily Trips, `/queue` opens Boarding, and `/validate` opens Boarding on the Gate Test tab.

Sidebar now:

| Role | Links |
|---|---|
| PITX Admin | Overview, Tickets Sold, Daily Trips, Manifest, Boarding, Approvals, Reports, Master Data, System Parameters |
| Operator Admin | Overview, POS Ticketing, Tickets Sold, Daily Trips, Close Sales, Unit Assignment, Manifest |
| Teller | Overview, POS Ticketing, Tickets Sold, Daily Trips, Close Sales, Manifest |
| PITX Cashier | Daily Collection |
| Passenger | Book a Trip |

## 30 · Sidebar grouped, "Tickets Sold" (16 Nov)

"Tickets" is now **Tickets Sold**, so it doesn't get mixed up with Ticket Availability. The sidebar is also grouped by task, so the PITX Admin's 12 links read as short lists.

| Group | Pages (each role still sees only its own) |
|---|---|
| (top) | Overview, Book a Trip (Passenger) |
| Selling | POS Ticketing, Tickets Sold, Close Sales, Daily Collection, Approvals |
| Trips | Daily Trips, Unit Assignment, Ticket Availability |
| Boarding | Manifest, Queue Count, Gate Test |
| Admin | Reports, Master Data, System Parameters |

- The Tickets page title changed from "Tickets and Bookings" to "Tickets Sold".
- No pages were merged or removed, and access per role is unchanged.
- Fix: late at night, when today's trips have all left, a new passenger's "today" sample booking moves to the next trip, so they still get 5 sample bookings.

## 29 · Passenger view keeps the sample week on the site (12 Nov)

On the site, Book a Trip had almost no trips and My trips was empty. The demo swaps the sample week for real PITX trips on sign-in, but a passenger account only gets the few trips with a seat map (`list_seat_trips`), and the passenger's sample bookings were dropped with the sample trips.

| View | Before | Now |
|---|---|---|
| Passenger (own account or View as) | Real PITX trips, often only a handful, no booking history | The 7-day sample week, with the passenger's 5 sample bookings |
| Every staff view | Real PITX trips | No change. Switching back from Passenger reads PITX again |

Bookings made in the Passenger view start over after a staff view reloads real PITX data.

## 28 · Book a Trip ideas from other bus booking sites (12 Nov)

Patterns borrowed from Victory Liner, Biyaheroes, redBus and 12Go, so Book a Trip feels like the booking sites passengers already know. Nothing copied from their branding.

| Step | Added | Seen on |
|---|---|---|
| Route | Passenger count (1 to 10) before searching | Biyaheroes, redBus |
| Route | "Book again" chips from the passenger's past trips, and "Popular from PITX" (busiest routes that day) | redBus |
| Trip | Sort by Earliest, Cheapest or Most seats | redBus, 12Go |
| Trip | Bus class filter (Regular aircon, Deluxe, Super deluxe, High capacity) and the seat arrangement (2x1, 2x2) on each card | Victory Liner bus classes |
| Trip | Trips with fewer seats left than the passenger count can't be picked ("Only 2 left, you need 3") | redBus |
| Seats | "Pick 3 seats, 1 of 3 picked". Continue says how many more to pick. Picking more than the count is blocked | Biyaheroes, Victory Liner |
| Seats | Window, aisle or middle on each seat's label and on the passenger card | MakeMyTrip, redBus |
| Payment | "Seat selection: Free" in the summary, and a "Before you travel" card (QR is the boarding pass, check the bay, bring discount IDs, refunds at the counter) | Biyaheroes fees, Klook voucher notes |

Not added: pay later at 7-Eleven or over the counter (Biyaheroes). It needs an unpaid booking status and a payment deadline, so it's for the live system's payment design.

The 10-seat cap is a demo value. Confirm the real limit per booking with Ops.

## 27 · No staff modules in the Passenger view (12 Nov)

The other PITX App modules (Trip Scheduling, TOS and the rest) are staff tools, so the Passenger view no longer links to them.

| Where | Before | Now (Passenger) |
|---|---|---|
| Sidebar | "All modules" above Book a Trip | Book a Trip only |
| Account menu | "All modules" button | Removed. Staff viewing as Passenger switch back with View as |
| PITX logo | Opens the portal's module list | Opens Book a Trip |

Every other role is unchanged.

## 26 · Book a Trip by province first (11 Nov)

Step 1 of Book a Trip listed every destination at once (about 27 a day). It now shows provinces first, grouped by region, and the destinations inside a province after it's picked.

| | Before | Now |
|---|---|---|
| Step 1 | One card per destination | One card per province (about 17 on a full day), under region headings: Metro Manila, North Luzon, South Luzon, Bicol, MIMAROPA, Visayas, Mindanao. Each card shows the destinations (or the one destination's name), the number of trips and the lowest fare |
| Region filter | None | Chips to show one region only |
| Picking a province | | With one destination, goes straight to its trips. With more, shows that province's destinations, with "All provinces" to go back |
| Search | Destination name | Destination or province name. Results list the matching towns with their province |

- New `src/lib/places.ts`: the province and region of each of Trip Scheduling's 103 destinations. Trip Scheduling's list has no province, so it's kept by hand. A destination not on it shows under "Other destinations".
- **Confirm with Ops.** Six names could be more than one place, so their provinces were placed by Trip Scheduling gate and marked "guess" in the file:
  - LILOAN: Southern Leyte
  - MAGALLANES: Sorsogon
  - SABANG: Camarines Sur
  - SAN ANDRES: Quezon
  - SAN JOSE: Batangas
  - STA. CRUZ: Marinduque
- Master Data provinces are unchanged (sample routes still sit under one "Trip Scheduling destinations" province).

## 25 · A full week of bookable sample trips (11 Nov)

Passengers couldn't pick most schedules: the sample only had trips for 3 days, the third day had no units, and a third of tomorrow's trips had none either. A trip with no unit has no seat plan, so it can't be sold, and the booking date strip greyed out every day after the second.

| | Before | Now |
|---|---|---|
| Days of sample trips | Today and the next 2 | Today and the next 6 (`SAMPLE_DAYS = 7`), the companies' 7-day advance selling window. Still only the trips Trip Scheduling's demo week approves for each weekday |
| Units | All of today, two thirds of tomorrow, none the day after | Every trip, except every fourth trip on the last 2 days (25 trips), left for the Operator Admin to set in Unit Assignment |
| Trips | 152 | 323 |
| Sample tickets | About 1,900 | About 2,400. Advance sales taper off by days away: 100%, 35%, 20%, 15%, then 10% |

- All 7 days in Book a Trip can now be picked, with about 27 destinations a day.
- Data size 1.65 MB. Demo data resets once (storage key v16), so switch View as back to Passenger after the reset.

## 24 · Passenger booking like a cinema, with sample history (11 Nov)

Book a Trip (Passenger view) is now a 5-step flow, like buying a cinema ticket. A passenger also starts with a booking history of their own.

| Step | What the passenger does |
|---|---|
| 1 Route | Picks the date from a strip of the next 7 days (days with no open trips are greyed out), then the destination. Each destination card shows the number of trips and operators, the first departure and the lowest fare. Destinations can be searched |
| 2 Trip | Picks the departure. Each card shows the time, trip number, operator logo, aircon or ordinary, bus type, bay, how full it is and the fare. Filters for time of day (Morning, Afternoon, Evening) and operator |
| 3 Seats | Picks seats on a bus seat plan seen from above: front at the top, driver on the left, door on the right. Available, your pick, taken, being booked by someone else, and not for sale (CR) each have their own look |
| 4 Passengers | Name per seat, and a fare per seat: Regular, Student, Senior citizen or PWD, each showing its price and the saving. A discount asks for the ID number (RA 11314, RA 9994, RA 10754), checked at boarding. Mobile number (required, for trip updates) and email, filled in from the passenger's last booking |
| 5 Payment | GCash, Maya or credit/debit card, and an order summary: fare per seat, discount lines, insurance, total discount and total to pay |

- A basket bar stays at the bottom from step 3: seats picked, total, savings, the seat hold countdown, Back and Continue or Pay. When the hold runs out, it says so and asks to pick seats again.
- Paying is simulated: it waits a moment as if the passenger went to GCash, Maya or the bank, then makes a `DEMO-` payment reference. No reference number to type any more.
- Going back to step 1 or 2, or leaving the page, lets go of seats held but not paid for.
- My trips is its own tab, with e-ticket cards split into Upcoming and Past and cancelled. A refund shows how much went back and where. The passenger sees "Refunded" instead of Voided.
- New component `bus-seat-plan.tsx`. Counter POS keeps its own seat map.

**Sample history per passenger** (`user-samples.ts`). A passenger with no bookings gets 5 tickets taken over from the sample online bookings, so the seats match the seat plans everyone else sees:

| Booking | Status |
|---|---|
| A trip today, still to board | Reserved |
| A trip tomorrow for 2: the passenger and a senior companion, one booking ref, the senior at the discounted fare | Reserved |
| A trip today they already boarded | Boarded |
| A trip the operator cancelled | Refunded (Trip cancelled), back to the e-wallet |

The passenger's own seats are regular fare. Their contact details are made up (`0917 000 0000`, `name@example.com`). Demo data resets once (storage key v15).

## 23 · Sample data from Trip Scheduling's trips, for every user (11 Nov)

The demo's sample data is now cross-checked with Trip Scheduling. Its demo week (`scripts/trip-scheduling/seed-demo-week.mjs`) lists which operator runs which destination, at what time and on which weekdays. Ticketing's sample trips are those same trips, and every kind of user gets bookings and passengers to work with.

| Where | Before | Now |
|---|---|---|
| Companies | 6 made-up pairings (Kersteen, Lorna, Ogawa, South City, DLTB, Genesis) | The 27 operator accounts in Trip Scheduling's demo week |
| Trips | 25 hand-made trips | The trips Trip Scheduling approves for today and the next two days (about 50 a day): same operator, destination, time and trip number. Pending and rejected requests are left out, and its cancelled trip (DLTB to Daet on Fridays) is Cancelled here too. |
| Trip status | Fixed | From the time the data is made: past departures are Departed, the next 45 minutes Boarding |
| Units | Set per trip by hand | Today's trips have units, most of tomorrow's do, and the day after still needs the Operator Admin (Unit Assignment) |
| Bookings and passengers | About 460 tickets | About 1,900: counter sales at 8 booths, online bookings, discounts, refunds, boarded passengers on departed trips, and refunds on the cancelled trip |
| Counter work | None | Opening checks for every teller with sales, 4 closed shifts (2 for the PITX Cashier to count, 2 counted, one ₱100 short), 3 reprints waiting for approval, and queue counts every 2 hours |
| Fares | 7 destinations | A placeholder fare for each of the 47 destinations the demo week uses |

**Every user gets their own sample data at sign-in**

| User | What they get when they have none |
|---|---|
| Teller, Operator Admin | Up to 8 of their company's counter sales today, under their name and counter, so Tickets and Close Sales show their own |
| Company with no approved trips (LLI, whose week is all pending in Trip Scheduling) or a portal operator not in the sample | Units, routes on its Trip Scheduling destinations, and 4 sample trips with sales, marked as sample in the remark |
| Passenger | 3 online bookings: one today, one later, one already boarded |
| PITX Admin, PITX Cashier | The shared data above |

Only sample tickets (ids starting `demo-`) are ever reassigned. Portal operator accounts now also match their company by Trip Scheduling username (`dltb.ops` is DLTB) and by the distinctive words in the name.

- `scripts/sync-shared.mjs` copies the demo week into `src/lib/ts-demo-week.json` on every build. New: `ts-week.ts`, `user-samples.ts`.
- Real PITX data (live.ts) works as before: real trips still get made-up sales, now spread over the same booths.
- Not checked against the live database: the demo week is the script Trip Scheduling uses to seed it, but which week was loaded there needs a staff sign-in to see.
- Demo data resets once (storage key v14).

## 22 · Routes and trip numbers from Trip Scheduling (10 Nov)

Ticketing routes are now the specific Trip Scheduling destinations, keyed by the trip number. A Trip Scheduling trip number is the destination's 3-letter code plus the departure time (NAG1530 = NAGA CITY at 15:30), so the code tells Ticketing exactly which route a trip is.

| Where | Before | Now |
|---|---|---|
| Real trips (`live.ts`) | One route per company and route text, coded like `DLTB-NAGA-CITY` | One route per company and destination. Code = the trip number's code (`NAG`), name "PITX to NAGA CITY". A trip without a number gets its code from the destination list |
| Route group (denomination) | Region (BICOL, NORTHERN ROUTES) | The destination's Trip Scheduling gate (Gate 2, 4, 5). Labelled "Gate" in Master Data and Reports |
| Destination filter | Real data had no towns, so the POS town filter was empty | Each destination is a town, so POS can filter by it. Daily Trips filters by the specific route |
| Sample data | "PITX to BICOL", trip numbers T-0001 | Real destinations (NAGA CITY, BATANGAS CITY, BAGUIO CITY, LUCENA CITY, DAGUPAN CITY, TACLOBAN CITY, BALANGA, BATAAN) and Trip Scheduling style trip numbers (NAG0530, BA20630). Which operator runs which destination is still made up |
| Placeholder fares | By region word | By destination, then by gate (Gate 2 PHP 250, Gate 4 PHP 1,200, Gate 5 PHP 800), else PHP 500 |

How the list stays the same as Trip Scheduling's:

- `scripts/sync-shared.mjs` now also copies `ROUTES` and `ROUTE_GATES` from `docs/modules/trip-scheduling/assets/app.js` into `src/lib/trip-routes.json` before every build (committed, so the demo still builds outside the repo).
- `src/lib/trip-routes.ts` makes the codes with the same rule as Trip Scheduling's `import-vehicle-masterlist.mjs` (first 3 letters, a digit when two clash), e.g. BAGUIO CITY is BA2 because BAGAMANOC took BAG.

Checks: lint and build clean. Live-data test 36 of 36, with 8 new checks (route code from the trip number, specific destination, gate, town, no-number fallback, trip number back to destination, sample trip numbers and routes). In the browser, Daily Trips lists the 7 destinations and trip numbers like NAG0530 and BAL2145.

Not checked: real trips, since that needs a PITX staff sign-in. If Trip Scheduling's `route_trip_codes` table ever differs from the rule, the trip number still wins for real trips.

Storage key is now `pitx-tms-db-v13`, so the demo loads fresh sample data once in every browser.

---

## 21 · Steps from the Ops process map (10 Nov)

Checked the demo against the Ticketing and Boarding parts of the Terminal Ops process map ("PTX. EXE. Process Map. 2026 05 22": OPS, OPS v1 and v2 sheets, and Annex A functions 2.3.1.2 to 2.3.1.4). Added the steps that were missing.

| Process map step | What the demo now does |
|---|---|
| Ticket Booth and Counter Assignment (operator-counter designation record) | New **Counter Assignment** tab in Master Data: tick which bus companies sell at each counter (none ticked = open to all). Tellers only get their company's counters at sign-in, and selling at another company's counter is refused. Changes are in the log |
| Ticket / Boarding Pass Issuance: login, equipment, printer, QR scanner and network checks | **Open counter** checklist in POS before a Teller's first sale of the day at that counter. Selling stays blocked until every check is ticked. The checks are editable in System Parameters. Each opening is saved with name and time |
| KPI 11: boarding passes issued within the average booking time | Each counter sale is timed from the first seat picked to payment. Target in System Parameters (default 2 minutes). Overview shows the average time and % within target (a Teller sees their own), and Reports has KPI 11 by teller and counter |
| Passenger Demand Data Gathering: passengers served per route, people in line at booths and gates | New **Queue Count** page (PITX Admin) to record people in line at a booth or gate. Overview and Reports show **passengers served by route**: trips, dispatched, seats, ticketed, boarded, load factor |
| Booth Deactivation: "Sales vs Issued Tickets" report | Already there as Shift Remittance, now labelled so. Close Sales tells the Teller to hand the cash to the PITX Cashier, then sign out and lock the booth |
| Daily Operations Dashboard: passengers served vs dispatches | Overview tile "Trips dispatched" next to the route table |

Also fixed the old "Account" wording on Close Sales and Daily Collection (now PITX Cashier).

Roles: the process map's Ticketing and Boarding Supervisor, Specialist and Agents are PITX staff, which is the **PITX Admin** role in the demo. Booth tellers are the operators' employees (**Teller**).

Not done (outside Ticketing or needs other modules):

- Ticketed vs non-ticketed ridership and the Transport Engineering analytics: Trip Scheduling and TOS data.
- Manual boarding check when CTS or TOS is down (process 4.1): needs an offline mode, to plan with JM.
- Booth personnel training records (process 1.4): not a ticketing screen.

Checks: lint and build clean, live-data test 28 of 28. Tested in the browser: the counter opens only after all 5 checks, a sale was timed (3 seconds), a counter assigned to GEN moved the DLTB Teller to C02 (which asked for its own opening), queue counts save and a negative count is refused, and Reports shows the new sections.

Storage key is now `pitx-tms-db-v12`, so the demo loads fresh sample data once in every browser.

---

## 20 · Module renamed Ticketing and Boarding (10 Nov)

The module is now called **Ticketing and Boarding** (was Ticketing and Booking). Older entries below keep the old name.

| Where | Change |
|---|---|
| Demo | Sidebar label and the grey header line on every page ("Ticketing & Boarding · Overview") |
| Portal | Module card name (`docs/shared/modules.js`, logged in the shared changelog) |
| Docs | README, CONTRIBUTING, PLAN.md title, `index.html` title, this log's header, the comment at the top of `202611041000_ticketing_init.sql` |

No change to the folder (`docs/modules/ticketing/`), the `ticketing` schema, roles or links.

---

## 19 · Reserved status in the database (9 Nov)

The database now uses the same ticket statuses as the demo: **Reserved**, **Boarded**, **Voided**. Booked and Issued are gone. The migrations were not applied yet, so they were edited in place.

| File | What changed |
|---|---|
| `202611041000_ticketing_init.sql` | Tickets default to Reserved. Status check is Reserved, Boarded, Voided |
| `202611041002_ticketing_passengers.sql` | An online hold is a Reserved ticket with `hold_until` and no payment yet. When the Teller records the payment it stays Reserved. Only **unpaid** holds expire or can be cancelled by the passenger. The two checks became one: a ticket needs a payment or a hold time, unless voided |
| `202611061100_ticketing_core_links.sql` | Seats taken: an expired hold frees the seat only if it was never paid |
| `database/demo_data.sql` | Sample tickets are Reserved instead of Booked or Issued |
| `prototype/supabase/migrations/0001_cts.sql` (old draft) | Same status list |
| `database/test/test.mjs` | 4 new checks: a paid hold keeps its seat after the hold time, stays Reserved, can't be cancelled online, and Issued is refused. 78 of 78 pass |

Still different from the demo: online bookings in the database are pay-at-counter holds (no online payment yet). In the demo the passenger pays online at once.

---

## 18 · Team review changes (9 Nov)

Changes from the team's review of the demo.

| Review note | What changed |
|---|---|
| Booked with pay, booked without pay (block seats) | Picking a seat in POS or Book a Trip **holds** it. Nobody else (other tellers, counters, online buyers) can pick it until it is paid or the hold runs out. The hold time is in System Parameters (default 10 minutes). Held seats show in light blue on the seat map |
| Issued vs Booked | Merged into one status, **Reserved** (paid). The "Issue boarding pass" step for online bookings is gone |
| Refund by tellers | Tellers and Operator Admins refund directly, counter and online tickets alike, with no approval, until the bus leaves. After that only the PITX Admin can. Approvals now only has reprints |
| Reprint note | A reprinted pass has a red "REPRINT · COPY n" box saying when, by whom and why |
| Slicers in Tickets | Filters by trip date range, bus company (PITX Admin), route and counter, plus slicer buttons for status, source, payment and fare type, with counts and the sales total |
| Daily Trips | Trips come from Trip Scheduling and the status from TOS: no Add trip, no edit or cancel, no status dropdown. Stop selling, seat blocks and the log stay |
| "Selling fast" | Renamed **Last Few Seats** |
| Overlapping trip groups | Down from 9 to 6 groups, one per trip: Selling, Last Few Seats, Sold Out, Not Selling (with the reason: no unit, stopped or past departure), Departed, Cancelled |
| Graphs on the dashboard | Overview has seats sold by departure hour, sales by payment, and (PITX Admin) seats sold by bus company |
| Import tab | Removed. Trips come from Trip Scheduling |
| Users | Roles are now **PITX Admin** (was Super Admin), **PITX Cashier** (was Account), **Operator Admin** (was Bus Company and PUB Admin), **Teller**, and the new **Passenger**. Portal operator accounts can view as Operator Admin or Teller of their own company |
| Passenger, hold before payment | New **Book a Trip** page for passengers: pick a trip and seats (held while paying), pay by e-wallet or card, get the e-ticket, see "My tickets" |
| QR reader | Gate Test and the Tickets search take a USB or Bluetooth QR reader as is (it types the ticket number and presses Enter). Scanning in Tickets opens that ticket |
| BIR invoice | The boarding pass now carries the invoice part: operator name, address, TIN, MIN, serial no., PTU no., invoice no., regular fare, discount, VAT-exempt sale, "This document serves as your invoice". Finance to confirm the wording |

Not changed yet:

- **Bus size (2x2, 3x2) defined in Trip Scheduling:** for JM. Ticketing already takes the seat map from Trip Scheduling's capacity when on real data.
- **Database:** the `ticketing` migrations still used Booked and Issued. Renamed to Reserved in entry 19.

Storage key is now `pitx-tms-db-v11`, so the demo loads fresh sample data once in every browser.

## 17 · Sample data for Genesis Transport (9 Nov)

- Genesis Transport Service Inc. is now a sample company in the demo, so the team can
  explore ticketing as a real operator account (`genesis-ops`). It's on the Northern Routes
  list from Terminal Ops. Its routes, fares, plates and passengers are made up, like the
  other sample companies.
- What it has:
  - code GEN; no logo yet, so its code shows instead
  - 2 bus types (49-seat regular, 45-seat deluxe), 2 units each
  - one route, PITX to Northern Routes
  - **9 trips**: 6 today (2 departed, 1 boarding, 1 selling, 1 stopped selling, 1 waiting
    for a unit), 2 tomorrow, 1 the day after
  - **185 tickets** with cash, card and e-wallet sales, online bookings, refunds and
    boarded passengers
  - **2 requests waiting for the Ticketing Admin**: one refund, one reprint
- Signing in as `genesis-ops` opens the Bus Company role for Genesis only. Operator accounts
  now also match their company when the company's first word is in the account name
  ("genesis-ops" is GENESIS), not only on an exact name.
- The browser storage version went from v9 to v10, so every browser loads the new sample
  data once. Sales anyone made in the demo before this are cleared.
- Fixed: the avatar initials and the new name match split names on the letter "s" instead
  of on spaces, because a regex lost its backslash. "Ronald Victoria" now shows "RV".
- Checked in the browser as `genesis-ops`: Genesis only, 6 trips today, 165 tickets sold,
  ₱140,580 sales, and the Bus Company menu.

---

## 16 · Page headers, tiles and logo exactly as on TS (9 Nov)

Compared with a Trip Scheduling Overview screenshot. The differences were:
- **Page header:** TS hides the small grey label above the title. It puts a "?" next to the
  title, and the page description shows only when you click it (`tidyPageHead()` in
  `platform.js`). `PageTitle` now builds the same `.page-head`, `.help-dot` and
  `.page-help` markup.
- **Title size:** the demo forced a 28px title; it now uses the shared h1 as is.
- **Section heads:** grey sub-heads (Tickets, Trips, Waiting for you, Recently decided, To
  count, Reconciled) now use the shared `.section-head`, the small grey caps TS uses for
  "Utilization" and "By gate".
- **Tiles:** Overview tiles show a unit after the number, like TS's "20 requests": "200
  tickets", "25 passes", "84 passengers", "5 tickets".
- **Notice:** the yellow demo-data notice moved from above the title to under it, where TS
  puts its own callouts.
- **Sidebar logo:** it keeps its full size like on TS. Before, it shrank to make room for
  "Ticketing & Booking".
- A browser that still shows "Dashboard" has the old copy cached. GitHub Pages caches for
  10 minutes, and Ctrl+F5 reloads it.

---

## 15 · Overview, Inter and page headers like the other modules (9 Nov)

- "Dashboard" is now **Overview**, like Trip Scheduling and TOS. The page is titled Overview,
  with the date (and company, for operators) in the line under it.
- **Font:** the demo now loads Inter from Google Fonts, the same link and weights (500 to
  800) as the other modules' pages. Before this it fell back to the system font, because the
  shared stylesheet names Inter but doesn't load it.
- **Page headers:** every page now opens with the same block as Trip Scheduling and TOS:
  - a small grey eyebrow, "Ticketing & Booking · <page>"
  - the large title
  - the grey one-line description where the page has one

  It's done by a new `PageTitle` component (`prototype/src/components/page-title.tsx`) used
  by all 14 pages.
- Checked in the browser: Inter is loaded and used for the titles, and the sidebar, eyebrow
  and Overview page look right.

---

## 14 · Made-up sales on the real PITX trips (9 Nov)

- When the demo shows real PITX trips, each trip with no tickets yet now gets made-up sales,
  so the screens aren't empty: POS, Tickets, Manifest, Availability, Reports and Close Sales
  ([prototype/src/lib/demo-sales.ts](prototype/src/lib/demo-sales.ts)).
- Where they come from:
  - Passengers come from the sample name list (Sample, Tester, Demo and the like).
  - Ids start with `demo-`, and booking, payment and ID refs with `DEMO-`.
  - The fare comes from the route's placeholder fare. Student, Senior and PWD are 20% off.
- How the sales are spread:
  - Departed trips are 55 to 95% sold and marked Boarded. Later trips are 10 to 70% sold.
  - Mostly cash at the counter, about one in five sold online, and a few refunds.
- Seats that are blocked, or that passengers requested through Trip Scheduling, are never
  used.
- A bus with no known seat count gets sales for 45 seats. Its trip still shows no seat map
  in POS.
- The same trip always gets the same sales. A refresh doesn't double them, and a trip
  someone already sold on gets none.
- The banner says passengers and sales are made up.
- Tested: the live loader test, now 28/28, adds checks for the made-up sales, no doubles on
  refresh, and seat rules. Not seen with a real staff account.

---

## 13 · Same look as Trip Scheduling and TOS (9 Nov)

- The demo now uses the PITX App design: the shared stylesheet (`docs/shared/styles.css`)
  and the same sidebar and topbar markup as `renderNav`. That means the dark rail with the
  same icons, Inter, grey background, white cards, PITX blue, and the avatar menu top right.
- Kept as a single source: `prototype/scripts/sync-shared.mjs` copies `styles.css` and the
  `ICONS` from `platform.js` into the demo before every dev run and build. The copies
  (`src/app/pitx-shared.css`, `src/lib/pitx-icons.json`) are committed so the demo also
  builds outside the repo; don't edit them by hand.
- The shared styles sit in their own CSS layer, between Tailwind's reset and its utilities.
  Tailwind's colours, corners and font now point at the shared tokens (slate greys, brand
  and accent are PITX blue, 10px buttons, 16px cards). So the 16 screens follow the same
  palette without being rewritten one by one.
- Page titles, section headings and table headers follow the shared h1, h2 and th styles.
  The summary tiles on the Dashboard and Reports now use the shared `.kpi` tiles.
- The account menu (avatar, top right) holds the name, role, company and counter, plus:
  - "View as"
  - "Refresh from PITX" and "Reset demo data" (Super Admin)
  - "All modules"

  The bus company's logo shows in the topbar.
- Checked in the browser against a Trip Scheduling page, at 1366 px wide: Dashboard,
  Master Data, POS (seat map) and Tickets, plus the account menu. Not checked: every
  screen at phone width.

---

## 12 · Real PITX data in the demo, and a Bus Company role for operators (6 Nov)

**Real data from the other modules** (`prototype/src/lib/live.ts`)

The demo reads real data on open, then again on "Refresh from PITX". It reads as the portal
user, through the other modules' functions only:

| Function | Gives | Who can read it |
|---|---|---|
| `tos_trip_feed(date)` | Approved trips for today and the next 2 days, with plate and bay | PITX staff |
| `tos_vehicle_masterfile()` | Approved vehicles per operator | PITX staff |
| `list_seat_trips(date)` | Seat count of a trip's bus | Anyone |
| `get_trip_seats(booking)` | Seats passengers requested, held in the demo | Anyone |

How the real data becomes demo data:
- Operators become companies (DLTB, KRS and the others keep their logo and code).
- Each route is labelled the way Trip Scheduling names it.
- Trip times come from the 15-minute slots.
- Trips whose slot has passed show as Departed.
- Not in the other modules, so set as placeholders:
  - fares, by destination keyword (they can be changed in Master Data)
  - PTU/TIN ("Not set")
  - seat maps for buses with no known seat count. Those trips show no seat map until one
    is set.
- Tickets sold on the same real trips are kept on refresh.
- The banner says which data is showing. With nothing readable (no trips, or not staff),
  the sample data stays.

**Bus Company role** (from your message of 6 Nov)
- An operator account on the portal (`profiles.role = 'operator'`, e.g. `genesis-ops`) now
  opens Ticketing as **Bus Company**: Teller and PUB Admin in one role, for its own company only.
- The Bus Company role covers POS, Tickets, Availability, Close Sales, Unit Assignment and
  Manifest. It has no "View as" switch.
- An operator not yet in the data gets its own empty company, so it never sees another
  company's trips.
- PITX staff and Ticketing Admins keep "View as". When a different portal user signs in,
  the role starts again at Super Admin.
- `docs/shared/modules.js`: the Ticketing card now also shows for `operator`. Operators now
  land on the module list (2 modules) instead of going straight to Trip Scheduling.
- Per-user roles come later.

**For JM** ([database/for-trip-scheduling.sql](database/for-trip-scheduling.sql), section 2)
- Proposal: let `tos_trip_feed` and `tos_vehicle_masterfile` also return an operator's own
  rows, not only staff's, with the same signatures.
- Until that's in, an operator sees only real trips whose bus has a seat map. There are
  none today, so operators see their own sample company or an empty one.

**Tested**
- Live loader against a fake PITX feed: 21/21. Covers staff feed, seat maps, held seats,
  placeholders, keeping tickets on refresh, non-staff, and nothing real.
- Locally in the browser:
  - an operator matching a sample company sees only its trips
  - a new operator (Genesis) gets its own empty company
  - a staff user after an operator starts at Super Admin
- Database test: 74/74, now also checking that JM's proposed functions compile.
- Real data not seen: no staff account was used, and `list_seat_trips` returns no trips
  for the next 4 days.

---

## 11 · One sign-in: the portal (6 Nov)

- The demo's own sign-in form is gone on the site. You sign in once on the PITX App portal,
  and clicking Ticketing and Booking opens the demo already signed in with your name.
- [index.html](index.html) checks the portal sign-in:
  - not signed in: goes to the portal login
  - signed in, but not `staff` or `ticketing`: goes to the module list
  - signed in with either role: passes your name to the demo
- In the demo:
  - "View as" in the sidebar switches the role (Teller, PUB Admin, Account, Super Admin).
    It starts as Super Admin, and Teller and PUB Admin get the first active counter and
    company.
  - "All modules" replaces "Sign out" and goes back to the portal.
  - Signed out of the portal, any demo page sends you to the portal login.
- Source: new `prototype/src/lib/portal.ts`, changes in `prototype/src/components/app-shell.tsx`.
  The demo was rebuilt from it. Run locally, the prototype keeps its own sign-in form.
- Tested locally under `/PITX-App/` with a stand-in portal session: signed out goes to login,
  signed in opens the dashboard with no form, "View as" Teller shows the Teller pages,
  deep links (POS) work, and signing out of the portal sends you back to login.
- Not tested with a real portal account: the handoff from `index.html` needs a real sign-in.
- Still the prototype: sample data in each browser, not Supabase.

---

## 10 · Ticketing and Booking card live on the portal (6 Nov)

- Added [index.html](index.html), the module home, so the card can leave "Coming soon" (the
  condition in the plan approval above). For now it opens the demo,
  <https://jm-jaramillo.github.io/PITX-App/modules/ticketing/demo/>.
- Removed "Coming soon" from the Ticketing and Booking card (`docs/shared/modules.js`, logged
  in `docs/shared/CHANGELOG.md`). PITX `staff` and the Ticketing Admin role (`ticketing`)
  see the card.
- It is still the prototype: sample data kept in each browser, not Supabase. The Supabase
  pages replace it as they are built.

---

## 9 · Back in the shared project, linked to core (6 Nov)

- Decision: follow JM's merge plan ([docs/MERGE_PROMPTS.md](../../MERGE_PROMPTS.md),
  `e2b512b`). Ticketing goes back in the shared project and links to the `core` layer.
  This reverses entry 6; no separate project is needed.
- Moved `202611041000_ticketing_init.sql` and `202611041002_ticketing_passengers.sql` into
  `supabase/migrations/`. They run before JM's `202611061000_core_shared_master_data.sql`.
- Demo data is no longer a migration. It is now [database/demo_data.sql](database/demo_data.sql),
  run by hand on dev only.
- Added [`202611061100_ticketing_core_links.sql`](../../../supabase/migrations/202611061100_ticketing_core_links.sql),
  covering the 4 items in JM's prompt:
  1. **Link review.** `ticketing.link_review` lists unlinked or wrong real rows:
     - companies with no operator
     - buses with no vehicle, with a note when no vehicle or several vehicles share the plate
     - buses whose vehicle belongs to another operator
     - buses whose capacity doesn't match the seat layout
     - routes with no destination
     - real trips with no booking

     [database/link_fix.sql](database/link_fix.sql) has the hand fixes, then validates
     `companies_operator_fk`, `buses_vehicle_fk`, `routes_destination_fk` and the new
     `trips_booking_fk`.
  2. **Core is the source of truth.**
     - Pages get plate, capacity and status from `core.vehicles`, through
       `ticketing.bus_units`.
     - Operator names come from `core.operators`.
     - A bus can only link to its company operator's vehicle.
     - A linked bus whose capacity doesn't match its seat layout isn't sold online.
  3. **Booking links.**
     - `trips.booking_id` now references `public.bookings`.
     - Ticketing treats seats requested through `request_seats()` as taken.
     - New `ticketing_taken_seats(booking_id)` and `ticketing_booking_vehicle(booking_id)`
       let Trip Scheduling do the same in reverse.
     - The `request_seats()` and `get_trip_seats()` change itself is JM's:
       [database/for-trip-scheduling.sql](database/for-trip-scheduling.sql) is a proposal.
       No Trip Scheduling or TOS table or function was changed.
  4. **Demo data separate.**
     - New `settings.demo_mode`, off by default.
     - With it off, demo rows are hidden from the snapshot, online trips, bookings and
       reports.
     - Demo rows can't link to real operators, vehicles or bookings.
- Accounts with `profiles.role = 'ticketing'` (from 0051) count as Ticketing Admin.
- `remove_from_trip_scheduling.sql` is now [database/reset_old_copy.sql](database/reset_old_copy.sql).
  It drops the 4 Nov copy before the migrations are applied fresh.
- Tested on PGlite with stand-ins for the Trip Scheduling and TOS tables: **74/74 pass**.
  This includes core's own migration and the `request_seats()` proposal.
- **Nothing applied to any project.** The order is:
  1. JM reviews and applies core on a dev branch.
  2. Then the reset, the ticketing migrations and `link_fix.sql`.

  The production data still has to be reviewed: what `link_review` shows there can't be
  known until core is applied.

---

## 8 · Database tested on PGlite (4 Nov)

- Added [database/test/test.mjs](database/test/test.mjs): runs the three migrations on
  PGlite (Postgres 16 in Node) with Supabase stand-ins and checks 38 things. All pass:
  - demo data loads (231 tickets, 16 trips)
  - not signed in: can list bookable trips and taken seats, without names; can't read
    tables or book
  - passengers: must register first; discount fares need an ID; can't take a held seat,
    pick a seat twice, pick a seat not on the bus, book more than 5, or book a departed
    trip
  - passengers see and cancel only their own bookings, and never see ID numbers
  - expired holds are voided and free the seat; cancelled seats free up
  - passengers can't open the staff snapshot; the admin can
  - clear-demo removes everything demo
- Fixed: online bookings on demo trips are now marked demo. Before, they blocked
  `ticketing_clear_demo()` with a foreign-key error.
- Not covered: two passengers booking the same seat at the exact same moment. The row lock
  plus the unique seat index should stop it, but PGlite runs one connection only.

---

## 7 · Passenger accounts and online booking (4 Nov)

- Added [`202611041002_ticketing_passengers.sql`](database/migrations/202611041002_ticketing_passengers.sql)
  for the Ticketing project (not applied yet: the project doesn't exist).
- Passengers sign up through the project's Auth and register with a name and contact
  number (`ticketing.passengers`). They are not staff `members` and can't read any table.
- Anyone can list bookable trips and see a trip's taken seats. A signed-in passenger can
  book up to 5 seats per trip, see their own bookings and cancel unpaid ones. Functions
  are listed in [database/README.md](database/README.md#passengers).
- A booking is a 30-minute hold (`Reserved`), paid and issued at a PITX counter. Holds that
  run out free their seats. Online booking closes 60 minutes before departure. All three
  limits are in System Parameters (`online_hold_min`, `online_cutoff_min`,
  `online_max_seats`), plus an `online_booking` on/off switch.
- Tickets gain `booked_by`, `hold_until` and the `Reserved` status. Payment method is now
  required only once a ticket is paid.
- Not done: the passenger pages, the Teller step that turns a hold into a paid ticket,
  and online payment. (Tested in entry 8.)
- Overlap to settle with @jm-jaramillo: Trip Scheduling already has passenger seat
  requests (0051). Both should not stay.

---

## 6 · Own database, off the Trip Scheduling project (4 Nov)

> Replaced by entry 9: Ticketing is back in the shared project, linked to core.

- Decision: Ticketing and Booking gets its **own Supabase project** in the Megawide
  Construction Corporation org. It does not use the PITX Trip Scheduling project.
- Moved the two migrations from `supabase/migrations/` (the Trip Scheduling project's
  runner) to [database/migrations/](database/migrations/). See
  [database/README.md](database/README.md) for setup.
- `202611041000_ticketing_init.sql` no longer uses Trip Scheduling's `profiles`,
  `is_ticketing()` or `is_staff()`. It adds `ticketing.members` with the four Ticketing
  roles (`teller`, `pub_admin`, `account`, `admin`) and `ticketing.is_member()` /
  `my_role()`. `ticketing_snapshot` also returns the caller's membership.
- [database/remove_from_trip_scheduling.sql](database/remove_from_trip_scheduling.sql)
  drops the copy applied to the Trip Scheduling project in entry 5. Checked first: only
  the 17 Ticketing tables, demo rows only, nothing outside depends on them.
- Not done yet: the new project. Creating it in the Megawide org needs the org owner or
  an admin; the owner's account doesn't have that permission.

---

## 5 · Ticketing database on Supabase (4 Nov)

> Replaced by entry 6: this went to the Trip Scheduling project by mistake.

- Applied to the shared Supabase project (`nuezknlzwfkfxlicrgol`) from the owner's
  dashboard login, at the owner's request. No dev project was used.
- [`202611041000_ticketing_init.sql`](../../../supabase/migrations/202611041000_ticketing_init.sql):
  new `ticketing` schema with 17 tables (settings, provinces, towns, companies, counters,
  bus types, buses, routes, counter fares, trips, seat marks, tickets, reprints, requests,
  close codes, closings, audit log). RLS is on for all of them; only `ticketing` and `staff`
  accounts can read. The schema is not exposed to the REST API; pages read it through
  `public.ticketing_snapshot(p_from, p_to)`. A unique index stops two counters selling
  the same seat.
- [`202611041001_ticketing_demo_data.sql`](../../../supabase/migrations/202611041001_ticketing_demo_data.sql):
  the prototype's dummy data. 5 operators, 3 counters, 10 bus types, 20 buses, 6 routes,
  16 trips (4 to 6 Nov) and 231 tickets. Every row has `is_demo = true`, and
  `public.ticketing_clear_demo()` removes them all (Ticketing Admin only).
- Checked after applying: row counts match the prototype, RLS is on for every table, and
  the public key gets 401 on `ticketing_snapshot` and 406 on the tables.
- Trips are Ticketing's own demo trips for now. Once Trip Scheduling's feed from
  [#3](https://github.com/jm-jaramillo/PITX-App/issues/3) exists, real trips come from it,
  with `trips.booking_id` pointing at the booking.
- Not changed: `profiles` (no `teller`/`account` roles yet), `bookings`, `vehicles`,
  `shared/`. The write functions (sell, refund, reprint, close sales) come with the pages.

---

## 4 · Asked for Supabase access (3 Nov)

- Opened [#3](https://github.com/jm-jaramillo/PITX-App/issues/3) for @jm-jaramillo (cc
  @Jcbllanto16): Supabase access or a dev project, OK on the `teller` and `account` roles
  and `profiles.operator_id`, OK on the `ticketing` schema, and the Trip Scheduling feed
  functions Ticketing needs.
- Checked the shared project with the public key: the seat layouts are readable, but no
  upcoming approved trip has a plate with a seat layout yet, and `tos_trip_feed` is staff
  only. So the demo stays on dummy data until #3 is settled.
- No pages, shared files or migrations changed.

---

## 3 · Prototype viewable on the site (3 Nov)

- The prototype now runs on the live site as a demo:
  <https://jm-jaramillo.github.io/PITX-App/modules/ticketing/demo/>
- [demo/](demo/) is the prototype built as static files (no build step on Pages). Data is
  still dummy data kept in each visitor's browser; no Supabase.
- Source changes so it can be built as static files: ticket and group pages take the id
  from the address (`ticket/?id=`) instead of the path, image paths follow the site
  sub-folder, and `STATIC_EXPORT_BASE_PATH` switches the build to static output.
- [prototype/README.md](prototype/README.md) explains how to rebuild the demo.
- Tested locally under the same sub-folder: sign in, sell a ticket, boarding pass, open a
  ticket, reload. Some background page preloads return 404 and fall back to normal page
  loads; nothing visible breaks.
- No shared files or migrations changed.

---

## 2 · Prototype added for reference (3 Nov)

- Added the Next.js prototype at [prototype/](prototype/), as committed on the
  owner's PC (`96310d6`). Only tracked files; no dependencies, build output or env files.
- It is reference only: not linked from the site, no Supabase, dummy browser data.
  Its draft SQL is not read by the team's migration runner.
- Added [prototype/README.md](prototype/README.md) on how to run it and where the rules are.
- No pages, shared files or migrations changed.

---

## 1 · Build plan (3 Nov)

- Added [PLAN.md](PLAN.md): scope, the trip data Ticketing needs from Trip Scheduling,
  proposed roles, the `ticketing` schema, pages and order of work, with open questions
  for @jm-jaramillo and @Jcbllanto16.
- Added this CHANGELOG.
- No pages, shared files or migrations changed.

---

## Before the repo: prototype (28 Oct to 3 Nov)

- The ticketing rules were built and tested as a separate prototype (Next.js, data kept
  in the browser only) on the owner's PC. It is the reference for the screens and rules
  here, and is now in [prototype/](prototype/).
- It covered POS with multi-seat sales and the 8 seat layouts, boarding passes with QR,
  refunds and reprints with approvals, Close Sales and blind Daily Collection,
  manifests, ticket availability, reports with Excel export, and System Parameters.
