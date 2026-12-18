// Field names follow the CTS tab of the PITX App Work Program.

export type Status = "Active" | "Inactive";

export interface Province {
  id: string;
  code: string;
  description: string;
  status: Status;
}

export interface Town {
  id: string;
  code: string;
  description: string;
  provinceId: string;
  status: Status;
}

export interface Company {
  id: string;
  code: string;
  name: string;
  description?: string;
  logo?: string;
  registrationNo: string;
  ptuNo: string;
  tin: string;
  serialNo?: string;
  minNo?: string;
  ticketCode: string;
  /** Days ahead the company sells. Not set: no limit (entry 39). */
  advanceDays?: number;
  // Ticket rules per operator (entry 39). Not set: the PITX defaults.
  /** Refund % of the fare. 0 = non-refundable. */
  refundPercent?: number;
  /** false = non-transferable: the passenger name can't be changed. */
  transferable?: boolean;
  /** Check-in this many minutes before departure (boarding time on the ticket). */
  checkInMinutes?: number;
  /** Line and heading color of the printed ticket, like the operator's own coupon (entry 50). Not set: PITX blue. */
  ticketColor?: string;
  // BIR details: placeholders until Finance confirms (entry 39).
  vatRegistered?: boolean;
  atpNo?: string;
  approvedSeries?: string;
  /** BIR accreditation no. of the ticketing system ("Acc Reg No" on the invoice, entry 67). */
  accreditationNo?: string;
  /** Printed on the e-invoice header and footer (entry 67). */
  phone?: string;
  serviceEmail?: string;
  address: string;
  contactPerson: string;
  mobileNo: string;
  status: Status;
}

export interface Counter {
  id: string;
  code: string;
  description: string;
  ticketCode: string;
  kiosk: boolean;
  counterCount?: number; // How many teller counters (PCs) the booth has (entry 105)
  townId: string;
  allowInternet?: boolean;
  counterDisplay?: boolean;
  kioskDisplay?: boolean;
  remark?: string;
  // Operators designated to sell at this booth (process map: booth and counter assignment).
  // Empty or missing means any operator.
  companyIds?: string[];
  /** PITX ticket booths (entry 42): "Second floor" or "Ground floor". */
  floor?: string;
  /** Number of counter windows in the booth. */
  windows?: number;
  /** Routes the booth sells now. Missing means every route. */
  serves?: BoothServe[];
  /** Routes proposed for the booth (not used for filtering yet). */
  proposed?: BoothServe[];
  status: Status;
}

/**
 * One line of a booth's assignment, e.g. "Bicol (Aircon, Deluxe, Luxury)": a route group or
 * provinces, optionally aircon or non-aircon buses only.
 */
export interface BoothServe {
  label: string;
  group?: string;
  provinces?: string[];
  aircon?: boolean;
}

export interface BusType {
  id: string;
  companyId: string;
  code: string;
  description: string;
  layoutId: string;
  blockedSeats?: string; // e.g. "44, 45" for CR seats
  remark?: string;
  status: Status;
}

export const CHARTER_TYPES = ["Not Chartered", "Monthly Chartered", "Special Chartered"] as const;
export type Charter = (typeof CHARTER_TYPES)[number];

export interface Bus {
  id: string;
  companyId: string;
  plateNo: string;
  /** The operator's body number ("Bus No." on the ticket). */
  bodyNo?: string;
  /** The operator's own class name (e.g. "Royale Elite"). Each operator has its own. */
  busClass?: string;
  description: string;
  busTypeId: string;
  aircon: boolean;
  charter?: Charter;
  status: Status;
}

/** Route setup for one counter. Blank fares fall back to the route's fares. */
export interface CounterFare {
  counterId: string;
  selling: boolean;
  adult?: number;
  student?: number;
  senior?: number;
  pwd?: number;
}

export interface Route {
  id: string;
  companyId: string;
  operatorRouteId: string;
  code: string;
  description: string;
  denomination?: string; // Route group: the Trip Scheduling gate of the destination, e.g. Gate 4
  provinceId: string;
  townId?: string; // Destination town
  mileage: number;
  price: number; // Adult fare
  // Blank category fares fall back to 20% off the Adult fare.
  studentFare?: number;
  seniorFare?: number;
  pwdFare?: number;
  message?: string; // "Msg to Cust", printed on the boarding pass
  authorizedAgent?: string;
  seatConfirm?: boolean;
  counterFares?: CounterFare[];
  status: Status;
}

export const TRIP_STATUSES = ["Scheduled", "Boarding", "Departed", "Cancelled"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export interface Trip {
  id: string;
  tripNo: string;
  date: string; // YYYY-MM-DD, Asia/Manila
  time: string; // HH:mm
  routeId: string;
  busId: string; // Empty until the Operator Admin assigns the unit
  bay: string;
  status: TripStatus;
  stopSelling?: boolean;
  remark?: string;
  cancelRemark?: string;
  /** Crew from Trip Scheduling, printed on the e-invoice (entry 67). */
  driver?: string;
  conductor?: string;
  seatMarks?: SeatMark[];
  holds?: SeatHold[];
}

/** A seat someone picked but hasn't paid for yet. Nobody else can pick it until it runs out. */
export interface SeatHold {
  seatNo: number;
  holder: string; // holderKey() of the teller, admin or passenger
  holderName: string;
  until: string; // ISO timestamp
}

export const FARE_TYPES = ["Adult", "Student", "Senior", "PWD"] as const;
export type FareType = (typeof FARE_TYPES)[number];
/** What people call it (entry 69): "Adult" is stored, "Regular" is shown. */
export const fareLabel = (fare: FareType | string): string => (fare === "Adult" ? "Regular" : fare);

export const PAYMENT_METHODS = ["Cash", "Card", "E-Wallet"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/**
 * What people see (entry 121): "E-Wallet" is stored, "QR Ph" is shown, since online and booth
 * e-wallet and bank QR payments all go through QR Ph. Old demo tickets read the same way.
 */
export const paymentLabel = (method: PaymentMethod | string | undefined): string => (method === "E-Wallet" ? "QR Ph" : method ?? "");

// Ticketed = paid, at the counter or online, so the seat is the passenger's. Booked and
// Issued were merged into it at the 9 Nov review (called Reserved until entry 35). Picked
// but unpaid seats are SeatHolds.
export type TicketStatus = "Ticketed" | "Boarded" | "Voided";
export type TicketSource = "Counter" | "Online";

export interface Ticket {
  id: string;
  ticketNo: string;
  groupId?: string; // Tickets bought together in one payment
  source: TicketSource;
  bookingRef?: string;
  tripId: string;
  counterId?: string;
  soldBy?: string; // The teller profile (booth account), e.g. "GNSIS Teller 1"
  staffIdNo?: string; // The person on shift at that teller (entry 99)
  staffName?: string;
  seatNo: number;
  seatPicked?: boolean; // Seat picked on the seat map online (entry 120). Else a passenger number (Pax No.)
  passengerName: string;
  // Personal details: keep these and idNo off printed passes, manifests and exports.
  contactNo?: string;
  email?: string;
  address?: string; // Optional, online bookings (entry 54)
  fareType: FareType;
  fare: number;
  idNo?: string; // Discount ID
  paymentMethod: PaymentMethod;
  tendered?: number;
  paymentRef?: string;
  issuedAt: string; // ISO timestamp
  status: TicketStatus;
  voidReason?: string;
  voidedBy?: string;
  refundAmount?: number;
  refundMethod?: PaymentMethod;
  refundRef?: string;
  refundCategory?: string;
  insurance?: number;
  printed?: boolean;
  reprints?: TicketReprint[];
  bookedBy?: string; // Passenger account that bought it online
  serviceSeconds?: number; // First seat picked (counter) or held (online) to payment, for KPI 11
  // Bay and time when sold, to alert the passenger in the app if Trip Scheduling changes them (entry 57).
  bookedBay?: string;
  bookedTime?: string;
}

export interface TicketReprint {
  at: string;
  by: string;
  counterId?: string;
  category: string;
  remark: string;
  charge: number;
}

export type ApprovalMode = "None" | "Admin" | "Password";

/** Set by the PITX Admin on the System Parameters screen. */
export interface SystemParams {
  defaultCounterId: string;
  counterCutoffMinutes: number; // Stop selling at counters this long before departure
  kioskCutoffMinutes: number;
  checkInBeforeMinutes: number; // Gate window around departure
  checkInAfterMinutes: number;
  insurancePrice: number; // Added per ticket
  seatTransferCheckRoute: boolean; // Only transfer within the same route
  refundCutoffHours: number; // Closer than this, a Teller needs the PITX Admin
  refundPercent: number;
  refundApproval: ApprovalMode;
  refundReasons: string[];
  reprintAllowed: boolean;
  reprintCharge: number;
  reprintApproval: ApprovalMode;
  reprintReasons: string[];
  seatHoldMinutes: number; // How long a picked, unpaid seat stays held
  reserveHours?: number; // Cash reservations (entry 45): held this long at most (default 24)
  reservePayByMinutes?: number; // and paid at the booth at least this long before departure (default 60)
  terminalRates?: Record<string, number>; // Terminal fee per dispatch by vehicle type (entries 47, 48)
  gatewayPercent?: number; // Payment gateway charge on each fee, carried by PITX, not the operator (default 2)
  issueTargetSeconds: number; // KPI 11: one counter sale should take at most this long
  openingChecks: string[]; // Booth activation checks a Teller ticks before the first sale of the day
  approvalPassword: string; // Demo only: real accounts must replace this
}

export interface ApprovalRequest {
  id: string;
  type: "Refund" | "Reprint";
  ticketId: string;
  category: string;
  remark: string;
  requestedBy: string;
  counterId?: string;
  requestedAt: string;
  status: "Pending" | "Approved" | "Rejected";
  decidedBy?: string;
  refundMethod?: PaymentMethod;
  refundRef?: string;
  passengerName?: string;
  contactNo?: string;
}

export interface CloseCode {
  code: string;
  issuedAt: string;
  issuedBy: string;
  used: boolean;
  companyId?: string; // The Operator Admin's company: only its tellers can use it (entry 70)
  teller?: string; // Only this teller can use it (entry 71)
}

/** The PITX Cashier flags a counter to the bus company (entry 71). */
export interface CounterFlag {
  id: string;
  date: string;
  teller: string;
  counterId: string;
  companyId?: string;
  note: string;
  by: string;
  at: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

/**
 * A teller profile (entries 70, 99): one booth account of an operator, made by the PITX Admin.
 * The operator sets what it may do; the person selling signs in to it with their ID no. and PIN.
 */
export interface TellerAccess {
  companyId: string;
  name: string;
  counterId?: string; // Only this counter, when set
  counterNo?: number; // Counter no. inside the booth, e.g. Ticket Booth 1 · Counter 3 (entry 105)
  sell: boolean;
  refund: boolean; // Refunds and voids
  reprint: boolean; // Reprint requests
  move?: boolean; // Move a passenger to another seat or trip (entry 71). Undefined = allowed
  closer?: boolean; // Gives close codes to other tellers when the Operator Admin is away (entry 71)
  active: boolean;
  closed?: boolean; // Closed by the PITX Admin, e.g. the lease ended (entry 99)
  createdBy?: string;
  updatedBy?: string;
  updatedAt?: string;
}

/** A person who sells for an operator (entry 99): their ID no. and PIN start a shift at a teller. */
export interface TellerStaff {
  id: string;
  companyId: string;
  idNo: string;
  name: string;
  pinHash: string; // Prototype only: a real PIN check belongs on the server
  active: boolean;
  failedTries: number; // 5 wrong PINs lock it until the Operator Admin resets it
  updatedBy?: string;
  updatedAt?: string;
}

/** One person's time at one teller profile (entry 99). */
export interface TellerShift {
  id: string;
  date: string;
  companyId: string;
  teller: string; // Teller profile name
  counterId?: string;
  idNo: string;
  staffName: string;
  startedAt: string;
  endedAt?: string;
  leftOpen?: boolean; // Never ended; closed when the next shift started
  cashCounted?: number; // The teller's blind count at End shift (entry 100)
  cashExpected?: number; // Cash the system says the shift took, kept at End shift (entry 100)
}

export interface SalesClosing {
  id: string;
  date: string;
  teller: string;
  counterId: string;
  closedAt: string;
  tellerCount: number;
  companyId?: string; // The teller's company: its Operator Admin receives the cash (entry 70)
  // Filled when Account submits its own count, which is when the totals become visible.
  accountCount?: number;
  accountBy?: string;
  systemCash?: number;
  reconciledAt?: string;
}

/** Booth activation: the Teller ran the opening checks at this counter today. */
export interface CounterOpening {
  id: string;
  date: string;
  teller: string;
  counterId: string;
  openedAt: string;
  checks: string[];
}

export const QUEUE_PLACES = ["Ticket booth", "Boarding gate"] as const;
export type QueuePlace = (typeof QUEUE_PLACES)[number];

/** Passengers counted waiting in line, for the Passenger Demand Report. */
export interface QueueCount {
  id: string;
  at: string;
  by: string;
  place: QueuePlace;
  spot: string; // Counter code or gate name
  count: number;
}

export const SEAT_MARK_TYPES = ["Permanent Block", "Temporary Block", "Temporary Release"] as const;
export type SeatMarkType = (typeof SEAT_MARK_TYPES)[number];

export interface SeatMark {
  id: string;
  seatNo: number;
  type: SeatMarkType;
  until?: string; // ISO timestamp for temporary marks
}

// The five users from the 9 Nov review (see roles.ts). Portal operator accounts
// (e.g. genesis-ops) are Operator Admins of their own company.
export const ROLES = ["PITX Admin", "PITX Cashier", "Operator Admin", "Teller", "Passenger"] as const;
export type Role = (typeof ROLES)[number];

export interface Session {
  name: string;
  role: Role;
  counterId?: string;
  companyId?: string; // Set for operator staff, who only see their own company
  account?: string; // The portal sign-in behind this session (entry 78), e.g. genesis.ops viewing as its teller
  passengerId?: string; // Passenger account (accounts.ts, entry 119)
  guest?: boolean; // Passenger booking without an account (entry 120): regular fares only
}

export interface AuditEntry {
  id: string;
  at: string; // ISO timestamp
  by: string;
  action: string;
  ticketId?: string;
  tripId?: string;
  detail: string;
}

/** A seat reserved online, paid in cash to the teller at the booth (entry 45). */
/** How an operator loads its terminal fee wallet (entry 47). Demo only: no real payment. */
export const WALLET_METHODS = ["GCash", "Maya", "Bank transfer", "Card"] as const;
export type WalletMethod = (typeof WALLET_METHODS)[number];

/** Money an operator puts in its terminal fee wallet. Fees are taken from it at each dispatch. */
export interface WalletTopUp {
  id: string;
  ref: string; // WT-######
  companyId: string;
  amount: number;
  method: WalletMethod;
  at: string; // ISO timestamp
  by: string;
}

export interface Reservation {
  id: string;
  ref: string; // Shown to the passenger and typed in at POS, e.g. JAM-261201-TUG0530-01 (entry 55; PX-R###### before)
  tripId: string;
  passengers: {
    seatNo: number;
    passengerName: string;
    contactNo: string;
    email: string;
    fareType: FareType;
    idNo: string;
    address?: string;
  }[];
  bookedBy: string; // Passenger account name
  createdAt: string;
  payBy: string; // After this the seats go back on sale
  status: "Open" | "Paid" | "Cancelled"; // Open past payBy reads as Expired
  groupId?: string; // The tickets once paid
  paidAt?: string;
  paidBy?: string;
  bookedBay?: string; // Bay and time when reserved, for in-app alerts (entry 57)
  bookedTime?: string;
}

/**
 * A passenger's discount ID request (entries 117, 118). Online discounts are for the verified
 * account owner only, one discounted seat per booking. PITX staff check the physical ID on site.
 * No ID number or photo is stored: only the type, the name and the ID's valid-until date.
 */
export type DiscountType = Exclude<FareType, "Adult">;
export type DiscountStatus = "Pending" | "Verified" | "Rejected";
export interface DiscountApplication {
  id: string;
  account: string; // Passenger account (session name)
  fareType: DiscountType;
  fullName: string; // As printed on the ID, confirmed by staff
  code: string; // Shown to staff at the on-site check, e.g. DID-4821
  expiry?: string; // YYYY-MM-DD, set by staff from the ID when verified (students: end of the school year)
  submittedAt: string;
  status: DiscountStatus;
  decidedAt?: string;
  decidedBy?: string;
  note?: string; // Reason when rejected
}

export interface Db {
  provinces: Province[];
  towns: Town[];
  companies: Company[];
  counters: Counter[];
  busTypes: BusType[];
  buses: Bus[];
  routes: Route[];
  trips: Trip[];
  tickets: Ticket[];
  audit: AuditEntry[];
  session: Session | null;
  settings: SystemParams;
  requests: ApprovalRequest[];
  closeCodes: CloseCode[];
  closings: SalesClosing[];
  openings: CounterOpening[];
  tellerAccess?: TellerAccess[]; // Set by each Operator Admin (entry 70)
  counterFlags?: CounterFlag[]; // Raised by the PITX Cashier (entry 71)
  staff?: TellerStaff[]; // Each operator's people (entry 99)
  shifts?: TellerShift[]; // Who sold at which teller profile, when (entry 99)
  queueCounts: QueueCount[];
  reservations?: Reservation[]; // Missing in data saved before entry 45
  walletTopUps?: WalletTopUp[]; // Terminal fee wallets (entry 47)
  discountIds?: DiscountApplication[]; // Passenger discount ID applications (entry 117)
  source?: "sample" | "pitx"; // pitx: masterfiles and trips read from the other modules (live.ts)
  loadedAt?: string; // ISO timestamp of the last read from PITX
  seededOn?: string; // Manila date the sample week was made: a new day makes a new week
}
