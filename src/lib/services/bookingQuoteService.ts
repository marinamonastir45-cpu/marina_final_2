import type { PriceBreakdown, Room } from "@/data/hotel";
import { calculateTotal } from "@/data/hotel";
import {
  buildNightlyRateBreakdown,
  calculateDateRangeTotal,
  getRoomDateRangeRules,
  type DateRangeRules,
  type NightlyRateBreakdown,
} from "@/lib/services/rateCalendarService";
import { tr } from "@/lib/i18n/locale";
import { getRoomAvailabilityDetails } from "@/lib/services/roomService";
import { tunisToday } from "@/lib/tunis-date";

export type BookingQuote = {
  breakdown: PriceBreakdown;
  availability: number;
  canBook: boolean;
  loading: boolean;
  minNights: number;
  rules: DateRangeRules;
  nightlyRates: NightlyRateBreakdown[];
  reason: string | null;
};

export async function getBookingQuote(
  room: Room,
  checkIn?: string,
  checkOut?: string,
): Promise<BookingQuote> {
  const fallbackBreakdown = calculateTotal(room, checkIn, checkOut);
  const emptyRules: DateRangeRules = {
    rates: [],
    priceByDate: new Map(),
    statusByDate: new Map(),
    minNights: 1,
    blockingDates: [],
  };

  if (!checkIn || !checkOut) {
    return {
      breakdown: fallbackBreakdown,
      availability: 0,
      canBook: false,
      loading: false,
      minNights: 1,
      rules: emptyRules,
      nightlyRates: [],
      reason: null,
    };
  }

  if (checkIn >= checkOut) {
    return {
      breakdown: fallbackBreakdown,
      availability: 0,
      canBook: false,
      loading: false,
      minNights: 1,
      rules: emptyRules,
      nightlyRates: [],
      reason: tr(
        "La date de départ doit être supérieure à la date d'arrivée.",
        "The check-out date must be after the check-in date.",
      ),
    };
  }

  // Guests cannot book a stay that has already started (the admin new-booking form can).
  if (checkIn < tunisToday()) {
    const arrival = checkIn.split("-").reverse().join("/");
    return {
      breakdown: fallbackBreakdown,
      availability: 0,
      canBook: false,
      loading: false,
      minNights: 1,
      rules: emptyRules,
      nightlyRates: [],
      reason: tr(
        `La date d'arrivée (${arrival}) est déjà passée. Merci de choisir une date à partir d'aujourd'hui.`,
        `The arrival date (${arrival}) has already passed. Please choose a date from today.`,
      ),
    };
  }

  const rules = await getRoomDateRangeRules(room.id, checkIn, checkOut);
  const breakdown = calculateDateRangeTotal(rules, checkIn, checkOut, room.pricePerNight);
  const nightlyRates = buildNightlyRateBreakdown(rules, checkIn, checkOut, room.pricePerNight);
  const { units: availability, fullDates } = await getRoomAvailabilityDetails(
    room,
    checkIn,
    checkOut,
  );
  const reason = getUnbookableReason(breakdown, availability, rules, fullDates);

  return {
    breakdown,
    availability,
    canBook: !reason,
    loading: false,
    minNights: rules.minNights,
    rules,
    nightlyRates,
    reason,
  };
}

function getUnbookableReason(
  breakdown: PriceBreakdown,
  availability: number,
  rules: DateRangeRules,
  fullDates: string[] = [],
) {
  if (breakdown.nights <= 0) return tr("Sélectionnez des dates valides.", "Select valid dates.");
  if (rules.blockingDates.length > 0) {
    return formatBlockedDatesMessage(rules.blockingDates);
  }
  if (breakdown.nights < rules.minNights) {
    return tr(
      `Séjour minimum de ${rules.minNights} nuit${rules.minNights > 1 ? "s" : ""} sur ces dates.`,
      `Minimum stay of ${rules.minNights} night${rules.minNights > 1 ? "s" : ""} on these dates.`,
    );
  }
  if (availability <= 0) {
    if (fullDates.length > 0) return formatFullDatesMessage(fullDates);
    return tr("Aucune unité disponible pour ces dates.", "No units available for these dates.");
  }
  return null;
}

/** "Complet le 02/01/2027…": the nights of the stay where every unit for sale is booked. */
function formatFullDatesMessage(fullDates: string[]) {
  const dates = [...fullDates].sort();
  const long = (iso: string) => iso.split("-").reverse().join("/");
  const short = (iso: string) => long(iso).slice(0, 5);
  const consecutive = dates.every(
    (date, index) =>
      index === 0 ||
      Math.round(
        (new Date(`${date}T12:00:00`).getTime() -
          new Date(`${dates[index - 1]}T12:00:00`).getTime()) /
          86_400_000,
      ) === 1,
  );

  if (dates.length === 1) {
    return tr(
      `Complet le ${long(dates[0])}. Merci de choisir d'autres dates.`,
      `Fully booked on ${long(dates[0])}. Please choose other dates.`,
    );
  }
  if (consecutive) {
    const from = short(dates[0]);
    const to = long(dates[dates.length - 1]);
    return tr(
      `Complet du ${from} au ${to}. Merci de choisir d'autres dates.`,
      `Fully booked from ${from} to ${to}. Please choose other dates.`,
    );
  }
  const list = dates.map(long).join(", ");
  return tr(
    `Complet les ${list}. Merci de choisir d'autres dates.`,
    `Fully booked on ${list}. Please choose other dates.`,
  );
}

function formatBlockedDatesMessage(
  blockingDates: Array<{ date: string; availabilityStatus: string }>,
): string {
  if (blockingDates.length === 0) return tr("Dates indisponibles.", "Dates unavailable.");

  const dates = blockingDates.map((b) => b.date).sort();
  const formatDateFr = (isoStr: string) => {
    const [y, m, d] = isoStr.split("-");
    return `${d}/${m}/${y}`;
  };
  const formatDateShortFr = (isoStr: string) => {
    const [y, m, d] = isoStr.split("-");
    return `${d}/${m}`;
  };

  if (dates.length === 1) {
    return tr(
      `La date du ${formatDateFr(dates[0])} est indisponible. Veuillez consulter le calendrier.`,
      `${formatDateFr(dates[0])} is unavailable. Please check the calendar.`,
    );
  }

  // Check if dates are consecutive
  let isConsecutive = true;
  for (let i = 0; i < dates.length - 1; i++) {
    const current = new Date(`${dates[i]}T12:00:00`);
    const next = new Date(`${dates[i + 1]}T12:00:00`);
    const diff = (next.getTime() - current.getTime()) / (1000 * 60 * 60 * 24);
    if (Math.round(diff) !== 1) {
      isConsecutive = false;
      break;
    }
  }

  if (isConsecutive) {
    const start = formatDateShortFr(dates[0]);
    const end = formatDateFr(dates[dates.length - 1]);
    return tr(
      `Dates indisponibles du ${start} au ${end}. Veuillez consulter le calendrier.`,
      `Dates unavailable from ${start} to ${end}. Please check the calendar.`,
    );
  }

  const listStr = dates.map(formatDateShortFr).join(", ");
  return tr(
    `Dates indisponibles (${listStr}). Veuillez consulter le calendrier.`,
    `Dates unavailable (${listStr}). Please check the calendar.`,
  );
}
