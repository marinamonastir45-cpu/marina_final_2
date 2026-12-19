/**
 * Pure helpers for /admin/port-reservations: follow-up state ("à traiter" / "traitée" /
 * "annulée"), stay timing, groups, sorting, possible duplicates and contact links.
 * No imports, so they can be tested on their own.
 */

export type PortBookingLike = {
  id: string;
  reservationNumber: string;
  boatName: string;
  ownerEmail: string;
  arrivalDate: string;
  departureDate: string;
  createdAt: string;
  handledAt: string | null;
  cancelledAt: string | null;
};

export type SearchablePortBooking = PortBookingLike & {
  ownerFullName: string;
  ownerPhone: string;
  boatRegistration?: string | null;
};

// ---------------------------------------------------------------------------------------
// Follow-up state
// ---------------------------------------------------------------------------------------

export type FollowUpState = "to_handle" | "handled" | "cancelled";

/** "Annulée" wins over "Traitée": a handled request can still be cancelled afterwards. */
export function followUpState(
  stay: Pick<PortBookingLike, "handledAt" | "cancelledAt">,
): FollowUpState {
  if (stay.cancelledAt) return "cancelled";
  if (stay.handledAt) return "handled";
  return "to_handle";
}

// ---------------------------------------------------------------------------------------
// Stay timing (dates are YYYY-MM-DD, "today" is the date in Tunisia)
// ---------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

function dayNumber(date: string | null | undefined): number | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(date ?? "");
  if (!match) return null;
  const ms = Date.parse(`${match[1]}T12:00:00Z`);
  return Number.isNaN(ms) ? null : Math.round(ms / DAY_MS);
}

export type StayPhase = "upcoming" | "current" | "ended";

export type StayTiming = {
  /** upcoming: arrival after today · current: today between arrival and departure · ended: departure before today. */
  phase: StayPhase;
  /** Days from today to the arrival (0 = today, negative once the stay has started). */
  daysToArrival: number | null;
  /** Days since the departure, only for an ended stay. */
  daysSinceDeparture: number | null;
  nights: number | null;
  arrivesToday: boolean;
  leavesToday: boolean;
};

export function stayTiming(
  stay: Pick<PortBookingLike, "arrivalDate" | "departureDate">,
  today: string,
): StayTiming {
  const now = dayNumber(today);
  const arrival = dayNumber(stay.arrivalDate);
  const departure = dayNumber(stay.departureDate);
  const nights =
    arrival !== null && departure !== null && departure >= arrival ? departure - arrival : null;

  if (now === null || arrival === null) {
    return {
      phase: "upcoming",
      daysToArrival: null,
      daysSinceDeparture: null,
      nights,
      arrivesToday: false,
      leavesToday: false,
    };
  }

  const end = departure !== null && departure >= arrival ? departure : arrival;
  const phase: StayPhase = arrival > now ? "upcoming" : end < now ? "ended" : "current";
  return {
    phase,
    daysToArrival: arrival - now,
    daysSinceDeparture: phase === "ended" ? now - end : null,
    nights,
    arrivesToday: arrival === now,
    leavesToday: end === now,
  };
}

// ---------------------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------------------

export type FollowUpFilter = "all" | FollowUpState;
export type PeriodFilter = "all" | StayPhase;

export function matchesPeriod(
  stay: Pick<PortBookingLike, "arrivalDate" | "departureDate">,
  period: PeriodFilter,
  today: string,
) {
  return period === "all" || stayTiming(stay, today).phase === period;
}

/** Same fields as before (boat, owner, phone, email, reference) plus the registration. */
export function matchesSearch(stay: SearchablePortBooking, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const texts = [
    stay.boatName,
    stay.ownerFullName,
    stay.ownerPhone,
    stay.ownerEmail,
    stay.reservationNumber,
    stay.boatRegistration ?? "",
  ];
  if (texts.some((text) => (text ?? "").toLowerCase().includes(q))) return true;

  // "+33 6 12" finds "+33612345678": compare the digits of a phone-like query.
  if (/^[\d\s+().-]+$/.test(q)) {
    const digits = q.replace(/\D/g, "");
    return digits.length >= 3 && (stay.ownerPhone ?? "").replace(/\D/g, "").includes(digits);
  }
  return false;
}

export function countFollowUps(stays: Pick<PortBookingLike, "handledAt" | "cancelledAt">[]) {
  const counts: Record<FollowUpFilter, number> = {
    all: stays.length,
    to_handle: 0,
    handled: 0,
    cancelled: 0,
  };
  for (const stay of stays) counts[followUpState(stay)] += 1;
  return counts;
}

// ---------------------------------------------------------------------------------------
// Groups and sorting
// ---------------------------------------------------------------------------------------

/** Page order: to handle, to handle with an ended stay, handled, cancelled. */
export type GroupKey = "to_handle" | "to_handle_past" | "handled" | "cancelled";
export const GROUP_ORDER: readonly GroupKey[] = [
  "to_handle",
  "to_handle_past",
  "handled",
  "cancelled",
];

export function groupKeyOf(stay: PortBookingLike, today: string): GroupKey {
  const state = followUpState(stay);
  if (state !== "to_handle") return state;
  return stayTiming(stay, today).phase === "ended" ? "to_handle_past" : "to_handle";
}

export function groupMatchesFilter(key: GroupKey, filter: FollowUpFilter) {
  if (filter === "all") return true;
  if (filter === "to_handle") return key === "to_handle" || key === "to_handle_past";
  return key === filter;
}

export type SortKey = "arrival" | "departure" | "received";

function compareText(a: string | null | undefined, b: string | null | undefined) {
  const x = a ?? "";
  const y = b ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}

function timeOf(iso: string | null | undefined) {
  const ms = Date.parse(iso ?? "");
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * arrival / departure: stays not ended first, nearest date first; ended stays after them,
 * the most recently ended first. received: newest request first.
 */
export function compareStays(
  a: PortBookingLike,
  b: PortBookingLike,
  sortKey: SortKey,
  today: string,
) {
  const byReceived =
    timeOf(b.createdAt) - timeOf(a.createdAt) ||
    compareText(a.reservationNumber, b.reservationNumber);
  if (sortKey === "received") return byReceived;

  const aEnded = stayTiming(a, today).phase === "ended";
  const bEnded = stayTiming(b, today).phase === "ended";
  if (aEnded !== bEnded) return aEnded ? 1 : -1;

  const first = sortKey === "arrival" ? "arrivalDate" : "departureDate";
  const second = sortKey === "arrival" ? "departureDate" : "arrivalDate";
  const byDates = compareText(a[first], b[first]) || compareText(a[second], b[second]);
  return (aEnded ? -byDates : byDates) || byReceived;
}

export function buildGroups<T extends PortBookingLike>(
  stays: T[],
  today: string,
  sortKey: SortKey,
) {
  const groups: Record<GroupKey, T[]> = {
    to_handle: [],
    to_handle_past: [],
    handled: [],
    cancelled: [],
  };
  for (const stay of stays) groups[groupKeyOf(stay, today)].push(stay);
  return GROUP_ORDER.map((key) => ({
    key,
    items: groups[key].sort((a, b) => compareStays(a, b, sortKey, today)),
  }));
}

// ---------------------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------------------

/**
 * Possible duplicates: requests not cancelled with the same dates and the same email or
 * the same boat name. Returns, for each such request, the references of the others.
 */
export function findPossibleDuplicates(stays: PortBookingLike[]): Map<string, string[]> {
  const buckets = new Map<string, PortBookingLike[]>();
  const add = (key: string, stay: PortBookingLike) => {
    const list = buckets.get(key);
    if (list) list.push(stay);
    else buckets.set(key, [stay]);
  };

  for (const stay of stays) {
    if (stay.cancelledAt) continue;
    const dates = `${stay.arrivalDate}|${stay.departureDate}`;
    const email = (stay.ownerEmail ?? "").trim().toLowerCase();
    if (email.includes("@")) add(`email|${email}|${dates}`, stay);
    const boat = (stay.boatName ?? "").trim().toLowerCase();
    if (boat) add(`boat|${boat}|${dates}`, stay);
  }

  const others = new Map<string, Set<string>>();
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    for (const stay of list) {
      const refs = others.get(stay.id) ?? new Set<string>();
      for (const other of list) {
        if (other.id !== stay.id) refs.add(other.reservationNumber);
      }
      others.set(stay.id, refs);
    }
  }
  return new Map([...others].map(([id, refs]) => [id, [...refs].sort()]));
}

export const NEW_REQUEST_HOURS = 48;

/** "Nouveau": received less than 48 h ago and not handled or cancelled yet. */
export function isNewRequest(stay: PortBookingLike, nowMs: number) {
  if (followUpState(stay) !== "to_handle") return false;
  const created = Date.parse(stay.createdAt ?? "");
  if (Number.isNaN(created) || Number.isNaN(nowMs)) return false;
  const age = nowMs - created;
  return age > -5 * 60_000 && age < NEW_REQUEST_HOURS * 3_600_000;
}

// ---------------------------------------------------------------------------------------
// Contact links
// ---------------------------------------------------------------------------------------

export function telHref(phone: string | null | undefined): string | null {
  const cleaned = (phone ?? "").replace(/[^\d+]/g, "");
  return /\d{6,}/.test(cleaned) ? `tel:${cleaned}` : null;
}

/**
 * wa.me needs the international number. Kept: "+…" and "00…" numbers, and 8-digit numbers
 * (Tunisia, +216). Other local numbers (e.g. 06… without country code) get no WhatsApp link.
 */
export function whatsappHref(phone: string | null | undefined): string | null {
  const raw = (phone ?? "").trim();
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.length === 8) {
    digits = `216${digits}`;
  } else {
    return null;
  }
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

export function mailtoHref(email: string | null | undefined, subject: string): string | null {
  const address = (email ?? "").trim();
  if (!/^[^\s@?#&%]+@[^\s@?#&%]+\.[^\s@?#&%]+$/.test(address)) return null;
  return `mailto:${address}?subject=${encodeURIComponent(subject)}`;
}

// ---------------------------------------------------------------------------------------
// Dates shown on the page (same text on the server and in the browser)
// ---------------------------------------------------------------------------------------

const MONTHS: Record<"fr" | "en", readonly string[]> = {
  fr: [
    "janv.",
    "févr.",
    "mars",
    "avr.",
    "mai",
    "juin",
    "juil.",
    "août",
    "sept.",
    "oct.",
    "nov.",
    "déc.",
  ],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** "2027-06-01" → "1 juin 2027" / "1 Jun 2027". */
export function formatDay(date: string | null | undefined, locale: "fr" | "en") {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "");
  const month = match ? MONTHS[locale][Number(match[2]) - 1] : undefined;
  if (!match || !month) return date || "—";
  return `${Number(match[3])} ${month} ${match[1]}`;
}

let tunisFormatter: Intl.DateTimeFormat | null = null;

/** A timestamp as date and time in Tunisia: { date: "19/12/2026", time: "14:05" }. */
export function tunisDateTime(
  iso: string | null | undefined,
): { date: string; time: string } | null {
  if (!iso) return null;
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return null;
  tunisFormatter ??= new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Tunis",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const part of tunisFormatter.formatToParts(value)) parts[part.type] = part.value;
  return {
    date: `${parts.day}/${parts.month}/${parts.year}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}
