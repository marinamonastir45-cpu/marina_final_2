import { getSupabaseOrNull } from "@/lib/supabase/serviceHelpers";
import { tr } from "@/lib/i18n/locale";

export type BoatStay = {
  id: string;
  reservationNumber: string;
  boatName: string;
  boatRegistration?: string | null;
  flag: string;
  boatType: string;
  length: number;
  width: number;
  draught: number;
  arrivalDate: string;
  departureDate: string;
  depositAmount: number;
  depositCurrency: string;
  status: string;
  specialRequirements?: string | null;
  newsletter?: boolean;
  ownerFullName: string;
  ownerPhone: string;
  ownerEmail: string;
  nationality?: string | null;
  createdAt: string;
  /** "Traité": when the harbour office marked the request as handled (null = not yet). */
  handledAt: string | null;
  /** "Annulé": duplicate request, or the client gave up (null = not cancelled). */
  cancelledAt: string | null;
};

/** What the buttons of /admin/port-reservations ask the database to do. */
export type BoatStayFollowUpAction = "handled" | "to_handle" | "cancelled" | "restored";

export type BoatStayFollowUp = Pick<BoatStay, "handledAt" | "cancelledAt">;

async function requireSupabaseClient() {
  const supabase = await getSupabaseOrNull();
  if (!supabase) {
    throw new Error(
      tr("Connexion Supabase indisponible.", "Supabase connection unavailable."),
    );
  }
  return supabase;
}

export async function listBoatStays(): Promise<BoatStay[]> {
  const supabase = await requireSupabaseClient();
  const { data, error } = await supabase
    .from("boat_stays")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row: any) => ({
    id: row.id,
    reservationNumber: row.reservation_number || `PORT-${row.id.slice(0, 8)}`,
    boatName: row.boat_name,
    boatRegistration: row.boat_registration,
    flag: row.flag || "TN",
    boatType: row.boat_type || "Bateau",
    length: Number(row.boat_length || row.length || 0),
    width: Number(row.boat_width || row.width || 0),
    draught: Number(row.boat_draught || row.draught || 0),
    arrivalDate: row.arrival_date,
    departureDate: row.departure_date,
    depositAmount: Number(row.deposit_amount || 0),
    depositCurrency: row.deposit_currency || "EUR",
    status: row.status || "expected",
    specialRequirements: row.special_requirements,
    newsletter: Boolean(row.newsletter),
    ownerFullName: row.owner_full_name || "—",
    ownerPhone: row.owner_phone || "—",
    ownerEmail: row.owner_email || "—",
    nationality: row.nationality || "—",
    createdAt: row.created_at,
    // Empty until the follow-up SQL update has been run on the database.
    handledAt: row.handled_at ?? null,
    cancelledAt: row.cancelled_at ?? null,
  }));
}

/**
 * Marks or unmarks one port booking request as handled / cancelled.
 * Only the follow-up columns change (see set_boat_stay_follow_up in the SQL update).
 */
export async function setBoatStayFollowUp(
  stayId: string,
  action: BoatStayFollowUpAction,
): Promise<BoatStayFollowUp> {
  const supabase = await requireSupabaseClient();
  const { data, error } = await supabase.rpc("set_boat_stay_follow_up", {
    p_stay_id: stayId,
    p_action: action,
  });

  if (error) {
    throw mapFollowUpError(error);
  }

  const result = (data ?? {}) as { handled_at?: string | null; cancelled_at?: string | null };
  return {
    handledAt: result.handled_at ?? null,
    cancelledAt: result.cancelled_at ?? null,
  };
}

function mapFollowUpError(error: { code?: string; message?: string; details?: string }) {
  const code = error.code ?? "";
  const haystack = [error.message, error.details, code].filter(Boolean).join(" ").toLowerCase();

  // Function not created yet: the SQL update has not been run on this database.
  if (code === "PGRST202" || code === "42883" || haystack.includes("could not find the function")) {
    return new Error(
      tr(
        "Le suivi des demandes n'est pas encore installé sur la base de données.",
        "Request follow-up is not installed on the database yet.",
      ),
    );
  }

  if (code === "42501" || haystack.includes("not allowed") || haystack.includes("permission")) {
    return new Error(
      tr(
        "Permission refusée : ce compte ne peut pas modifier le suivi des réservations port (reconnectez-vous si besoin).",
        "Permission denied: this account cannot change the port booking follow-up (sign in again if needed).",
      ),
    );
  }

  if (code === "P0002" || haystack.includes("booking not found")) {
    return new Error(
      tr(
        "Cette demande n'existe plus. Actualisez la page.",
        "This request no longer exists. Reload the page.",
      ),
    );
  }

  return new Error(error.message || tr("Erreur Supabase inconnue.", "Unknown Supabase error."));
}
