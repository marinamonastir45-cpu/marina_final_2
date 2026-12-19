import {
  CAPITAINERIE_CONTACT_DEFAULTS,
  CAPITAINERIE_MAX_PHONES,
  CAPITAINERIE_PHONE_MAX_LENGTH,
  PORT_CONTENT_BY_KEY,
  checkPortValue,
  cleanPortText,
  isPortContentKey,
  isValidContactEmail,
  portValueProblemMessage,
  type CapitainerieContacts,
  type PortContentKey,
  type PortContentOverrides,
} from "@/data/portContent";
import { tr, type Localized } from "@/lib/i18n/locale";
import { getSupabaseOrNull } from "@/lib/supabase/serviceHelpers";

/** Public pages never wait longer than this for these small queries: after it, original texts. */
const PUBLIC_QUERY_TIMEOUT_MS = 4000;

type SupabaseClient = NonNullable<Awaited<ReturnType<typeof getSupabaseOrNull>>>;
type PortContentRow = { key: string; fr: string; en: string };

// ---- Public pages (never throw) --------------------------------------------------

/**
 * Texts saved by the port admin, for the public pages.
 * Never throws: on any problem (table not created yet, network...) it returns {}
 * and the pages show their original texts.
 */
export async function getPortContentOverrides(): Promise<PortContentOverrides> {
  const supabase = await getSupabaseOrNull();
  if (!supabase) return {};

  try {
    return await readPortContent(supabase, publicTimeoutSignal());
  } catch (error) {
    warnOnce("port_content query", error);
    return {};
  }
}

/**
 * Capitainerie phones and email, for the public pages.
 * Never throws: on any problem it returns the phones and email the pages show today.
 */
export async function getCapitainerieContacts(): Promise<CapitainerieContacts> {
  const supabase = await getSupabaseOrNull();
  if (!supabase) return defaultContacts();

  try {
    return await readCapitainerieContacts(supabase, publicTimeoutSignal());
  } catch (error) {
    warnOnce("capitainerie contacts query", error);
    return defaultContacts();
  }
}

// ---- Admin page (errors are thrown, so the page can show them) -------------------

export async function listPortContentForAdmin(): Promise<PortContentOverrides> {
  const supabase = await requireSupabaseClient();
  return readPortContent(supabase);
}

export async function getCapitainerieContactsForAdmin(): Promise<CapitainerieContacts> {
  const supabase = await requireSupabaseClient();
  return readCapitainerieContacts(supabase);
}

export type PortContentChange = { key: PortContentKey; value: Localized };

/**
 * Saves edited texts. A text equal to the original is removed from the table (the page
 * shows the original again); any other text is stored. Returns what the database holds
 * afterwards, read back to be sure the save really happened.
 */
export async function savePortContentChanges(
  changes: PortContentChange[],
): Promise<PortContentOverrides> {
  const supabase = await requireSupabaseClient();
  const toStore: PortContentRow[] = [];
  const toRemove: PortContentKey[] = [];

  for (const change of changes) {
    const field = PORT_CONTENT_BY_KEY[change.key];
    // Same rules as the editor: cleaned the way it is stored, lists checked line by line.
    const { value, problem } = checkPortValue(field, change.value);
    if (problem) {
      const message = portValueProblemMessage(problem, field);
      throw new Error(`${tr(field.label.fr, field.label.en)} : ${tr(message.fr, message.en)}`);
    }

    if (value.fr === field.defaults.fr && value.en === field.defaults.en) toRemove.push(change.key);
    else toStore.push({ key: change.key, fr: value.fr, en: value.en });
  }

  if (toStore.length > 0) {
    const { error } = await supabase.from("port_content").upsert(toStore, { onConflict: "key" });
    if (error) throw mapPortContentError(error);
  }

  if (toRemove.length > 0) {
    const { error } = await supabase.from("port_content").delete().in("key", toRemove);
    if (error) throw mapPortContentError(error);
  }

  // Row-level security can skip a write without any error: check what is really saved.
  const saved = await readPortContent(supabase);
  const notSaved =
    toStore.some((row) => {
      const current = isPortContentKey(row.key) ? saved[row.key] : undefined;
      return current?.fr !== row.fr || current?.en !== row.en;
    }) || toRemove.some((key) => saved[key] !== undefined);
  if (notSaved) throw new Error(permissionMessage());

  return saved;
}

/**
 * Changes the capitainerie phones and email (only these two settings) through the
 * database function update_capitainerie_contacts. Returns the saved values.
 */
export async function updateCapitainerieContacts(
  input: CapitainerieContacts,
): Promise<CapitainerieContacts> {
  const supabase = await requireSupabaseClient();
  const email = input.email.trim();
  const phones = input.phones.map(cleanPortText).filter(Boolean);

  if (!isValidContactEmail(email)) {
    throw new Error(tr("Adresse email invalide.", "Invalid email address."));
  }
  if (phones.length < 1 || phones.length > CAPITAINERIE_MAX_PHONES) {
    throw new Error(
      tr(
        `Indiquez entre 1 et ${CAPITAINERIE_MAX_PHONES} numéros de téléphone.`,
        `Give between 1 and ${CAPITAINERIE_MAX_PHONES} phone numbers.`,
      ),
    );
  }
  if (phones.some((phone) => phone.length > CAPITAINERIE_PHONE_MAX_LENGTH)) {
    throw new Error(tr("Numéro de téléphone trop long.", "Phone number too long."));
  }

  const { error } = await supabase.rpc("update_capitainerie_contacts", {
    p_email: email,
    p_phones: phones,
  });
  if (error) throw mapPortContentError(error);

  const saved = await readCapitainerieContacts(supabase);
  if (saved.email !== email || saved.phones.join("\n") !== phones.join("\n")) {
    throw new Error(permissionMessage());
  }
  return saved;
}

// ---- Helpers -------------------------------------------------------------------------

async function readPortContent(
  supabase: SupabaseClient,
  signal?: AbortSignal,
): Promise<PortContentOverrides> {
  let query = supabase.from("port_content").select("key, fr, en");
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw mapPortContentError(error);

  const overrides: PortContentOverrides = {};
  for (const row of (data ?? []) as PortContentRow[]) {
    // Keys this version of the site does not know are ignored.
    if (isPortContentKey(row.key)) overrides[row.key] = { fr: row.fr, en: row.en };
  }
  return overrides;
}

async function readCapitainerieContacts(
  supabase: SupabaseClient,
  signal?: AbortSignal,
): Promise<CapitainerieContacts> {
  // Same row as the rest of the site: the first hotel_settings row by created_at.
  let query = supabase
    .from("hotel_settings")
    .select("capitainerie_email, capitainerie_phones")
    .order("created_at")
    .limit(1);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw mapPortContentError(error);

  const email = data?.capitainerie_email?.trim();
  const phones = (data?.capitainerie_phones ?? []).map(cleanPortText).filter(Boolean);
  const defaults = defaultContacts();
  return {
    email: email || defaults.email,
    phones: phones.length > 0 ? phones : defaults.phones,
  };
}

/** A signal that aborts the query after PUBLIC_QUERY_TIMEOUT_MS (none on very old browsers). */
function publicTimeoutSignal(): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(PUBLIC_QUERY_TIMEOUT_MS)
    : undefined;
}

function defaultContacts(): CapitainerieContacts {
  return {
    email: CAPITAINERIE_CONTACT_DEFAULTS.email,
    phones: [...CAPITAINERIE_CONTACT_DEFAULTS.phones],
  };
}

async function requireSupabaseClient() {
  const supabase = await getSupabaseOrNull();
  if (!supabase) {
    throw new Error(tr("Supabase n'est pas configuré.", "Supabase is not configured."));
  }
  return supabase;
}

const warnedScopes = new Set<string>();

/** Logs a failed public read once per scope, so a missing table does not flood the logs. */
function warnOnce(scope: string, error: unknown) {
  if (warnedScopes.has(scope)) return;
  warnedScopes.add(scope);
  console.warn(`[portContent] ${scope} failed; showing the original values.`, error);
}

function permissionMessage() {
  return tr(
    "Permission refusée : ce compte ne peut pas modifier le contenu du port.",
    "Permission denied: this account cannot edit the marina content.",
  );
}

function mapPortContentError(error: unknown) {
  const maybe = error as { code?: string; status?: number; message?: string; details?: string };
  const code = maybe?.code ?? "";
  const haystack = [maybe?.message, maybe?.details, code].filter(Boolean).join(" ").toLowerCase();

  // Table or function not created yet: the SQL update has not been run on this database.
  if (
    code === "PGRST205" ||
    code === "PGRST202" ||
    code === "42P01" ||
    code === "42883" ||
    haystack.includes("could not find the table") ||
    haystack.includes("could not find the function")
  ) {
    return new Error(
      tr(
        "La mise à jour de la base de données pour « Contenu Port » n'est pas encore installée.",
        "The database update for “Marina content” is not installed yet.",
      ),
    );
  }

  if (
    code === "42501" ||
    maybe?.status === 401 ||
    maybe?.status === 403 ||
    haystack.includes("permission") ||
    haystack.includes("row-level security") ||
    haystack.includes("not allowed")
  ) {
    return new Error(permissionMessage());
  }

  if (code === "22023" || code === "23514") {
    return new Error(
      tr(
        "Valeur refusée par la base de données : vérifiez les champs.",
        "Value refused by the database: check the fields.",
      ),
    );
  }

  if (error instanceof Error) return error;
  const detail = [maybe?.message, maybe?.details, code].filter(Boolean).join(" | ");
  return new Error(detail || tr("Erreur Supabase inconnue.", "Unknown Supabase error."));
}
