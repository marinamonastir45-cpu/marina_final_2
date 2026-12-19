import type { Localized } from "@/lib/i18n/locale";

/**
 * Port texts the port admin (role capitainerie) can change from /admin/port-contenu.
 *
 * `defaults` are the texts the website shows today. The table `port_content` only
 * keeps the texts he changed: while it has no row for a key, the page shows the
 * default text, so the pages stay exactly as they are until he saves a change.
 */
export type PortContentGroup = "home" | "port" | "formalites";

export type PortContentField = {
  key: string;
  group: PortContentGroup;
  label: Localized;
  defaults: Localized;
  /** Text: most characters. List: most characters of the whole list in one language. */
  maxLength: number;
  multiline?: boolean;
  /** One value shown in both languages (a figure such as "+200"). */
  sameInBothLanguages?: boolean;
  /** A short explanation shown under the label in the editor. */
  help?: Localized;
  /** "list": several lines, each line is one item (stored one item per line). */
  kind?: "text" | "list";
  maxItems?: number;
  maxItemLength?: number;
};

export const PORT_CONTENT_GROUPS: ReadonlyArray<{
  group: PortContentGroup;
  tabLabel: Localized;
  title: Localized;
  description: Localized;
  pagePath: string;
}> = [
  {
    group: "home",
    tabLabel: { fr: "Accueil", en: "Homepage" },
    title: { fr: "Page d'accueil", en: "Homepage" },
    description: {
      fr: "Le chiffre des bateaux (bande bleue) et la section « Port de plaisance ».",
      en: "The boats figure (blue band) and the “Marina” section.",
    },
    pagePath: "/",
  },
  {
    group: "port",
    tabLabel: { fr: "Page Port", en: "Marina page" },
    title: { fr: "Page Port de plaisance", en: "Marina page" },
    description: {
      fr: "Le haut de la page, les points forts et les services du port.",
      en: "The top of the page, the key points and the marina services.",
    },
    pagePath: "/port-de-plaisance",
  },
  {
    group: "formalites",
    tabLabel: { fr: "Formalités", en: "Formalities" },
    title: { fr: "Page Formalités d'entrée et de sortie", en: "Entry and exit formalities page" },
    description: {
      fr: "Les textes, les listes et les numéros d'urgence de la page. Les titres des sections restent les mêmes.",
      en: "The texts, the lists and the emergency numbers of the page. The section titles stay the same.",
    },
    pagePath: "/port-de-plaisance/formalites",
  },
];

/** A list field's default value: one item per line, in each language. */
function listDefaults(items: ReadonlyArray<Localized>): Localized {
  return {
    fr: items.map((item) => item.fr).join("\n"),
    en: items.map((item) => item.en).join("\n"),
  };
}

const LIST_LIMITS = { kind: "list", maxItems: 12, maxItemLength: 150, maxLength: 1900 } as const;

export const PORT_CONTENT_FIELDS = [
  // ---- Homepage -------------------------------------------------------------
  {
    key: "home.stat.boats.value",
    group: "home",
    label: { fr: "Chiffre des bateaux (bande bleue)", en: "Boats figure (blue band)" },
    defaults: { fr: "+200", en: "+200" },
    maxLength: 12,
    sameInBothLanguages: true,
  },
  {
    key: "home.stat.boats.label",
    group: "home",
    label: { fr: "Texte sous le chiffre des bateaux", en: "Text under the boats figure" },
    defaults: { fr: "Bateaux sur le port", en: "Boats in the marina" },
    maxLength: 60,
  },
  {
    key: "home.port.title",
    group: "home",
    label: { fr: "Titre de la section Port", en: "Marina section title" },
    defaults: {
      fr: "Port d'escale, de passage et d'hivernage",
      en: "A port of call, transit and wintering",
    },
    maxLength: 160,
  },
  {
    key: "home.port.text",
    group: "home",
    label: { fr: "Texte de la section Port", en: "Marina section text" },
    defaults: {
      fr: "Le port de plaisance de Marina Cap Monastir accueille plaisanciers, clubs nautiques et séjours au long cours dans un cadre surveillé et certifié.",
      en: "The Marina Cap Monastir harbour welcomes yachtsmen, sailing clubs and long stays in a supervised, certified setting.",
    },
    maxLength: 600,
    multiline: true,
  },
  {
    key: "home.port.card1",
    group: "home",
    label: { fr: "Encadré 1", en: "Box 1" },
    defaults: { fr: "300 anneaux", en: "300 berths" },
    maxLength: 80,
  },
  {
    key: "home.port.card2",
    group: "home",
    label: { fr: "Encadré 2", en: "Box 2" },
    defaults: { fr: "Surveillance 24h/24", en: "24/7 security" },
    maxLength: 80,
  },
  {
    key: "home.port.card3",
    group: "home",
    label: { fr: "Encadré 3", en: "Box 3" },
    defaults: { fr: "Certification ISO 14001 V 2015", en: "ISO 14001:2015 certified" },
    maxLength: 80,
  },
  {
    key: "home.port.card4",
    group: "home",
    label: { fr: "Encadré 4", en: "Box 4" },
    defaults: { fr: "Capitainerie", en: "Harbour office" },
    maxLength: 80,
  },

  // ---- Page /port-de-plaisance ---------------------------------------------------
  {
    key: "port.hero.title",
    group: "port",
    label: { fr: "Grand titre (haut de page)", en: "Main title (top of page)" },
    defaults: { fr: "Marina Cap Monastir côté mer", en: "Marina Cap Monastir from the sea" },
    maxLength: 160,
  },
  {
    key: "port.hero.text",
    group: "port",
    label: { fr: "Texte sous le grand titre", en: "Text under the main title" },
    defaults: {
      fr: "Le port de plaisance de Marina Cap Monastir est à la fois un port d'escale, de passage, d'hivernage et de régates. Il constitue un point de rencontre privilégié pour les plaisanciers et les clubs nautiques.",
      en: "The Marina Cap Monastir harbour is a port of call, transit, wintering and regattas — a favourite meeting place for boaters and sailing clubs.",
    },
    maxLength: 600,
    multiline: true,
  },
  {
    key: "port.fact1",
    group: "port",
    label: { fr: "Point fort 1", en: "Key point 1" },
    defaults: { fr: "300 anneaux", en: "300 berths" },
    maxLength: 80,
  },
  {
    key: "port.fact2",
    group: "port",
    label: { fr: "Point fort 2", en: "Key point 2" },
    defaults: { fr: "Port d'escale", en: "Port of call" },
    maxLength: 80,
  },
  {
    key: "port.fact3",
    group: "port",
    label: { fr: "Point fort 3", en: "Key point 3" },
    defaults: { fr: "Port de passage", en: "Transit port" },
    maxLength: 80,
  },
  {
    key: "port.fact4",
    group: "port",
    label: { fr: "Point fort 4", en: "Key point 4" },
    defaults: { fr: "Hivernage", en: "Wintering" },
    maxLength: 80,
  },
  {
    key: "port.fact5",
    group: "port",
    label: { fr: "Point fort 5", en: "Key point 5" },
    defaults: { fr: "Régates", en: "Regattas" },
    maxLength: 80,
  },
  {
    key: "port.fact6",
    group: "port",
    label: { fr: "Point fort 6", en: "Key point 6" },
    defaults: { fr: "Surveillance 24h/24", en: "24/7 security" },
    maxLength: 80,
  },
  {
    key: "port.fact7",
    group: "port",
    label: { fr: "Point fort 7", en: "Key point 7" },
    defaults: { fr: "Agents de sécurité", en: "Security staff" },
    maxLength: 80,
  },
  {
    key: "port.fact8",
    group: "port",
    label: { fr: "Point fort 8", en: "Key point 8" },
    defaults: { fr: "Certification ISO 14001 V 2015", en: "ISO 14001:2015 certified" },
    maxLength: 80,
  },
  {
    key: "port.services.title",
    group: "port",
    label: { fr: "Titre de la section Services", en: "Services section title" },
    defaults: {
      fr: "Une marina organisée pour les plaisanciers",
      en: "A marina designed for boaters",
    },
    maxLength: 160,
  },
  {
    key: "port.service1",
    group: "port",
    label: { fr: "Carte service 1", en: "Service card 1" },
    defaults: { fr: "Sécurité 24h/24", en: "24/7 security" },
    maxLength: 80,
  },
  {
    key: "port.service2",
    group: "port",
    label: { fr: "Carte service 2", en: "Service card 2" },
    defaults: { fr: "300 anneaux", en: "300 berths" },
    maxLength: 80,
  },
  {
    key: "port.service3",
    group: "port",
    label: { fr: "Carte service 3", en: "Service card 3" },
    defaults: { fr: "Services plaisanciers", en: "Services for boaters" },
    maxLength: 80,
  },
  {
    key: "port.service4",
    group: "port",
    label: { fr: "Carte service 4", en: "Service card 4" },
    defaults: { fr: "Environnement certifié", en: "Certified environment" },
    maxLength: 80,
  },
  {
    key: "port.service5",
    group: "port",
    label: { fr: "Carte service 5", en: "Service card 5" },
    defaults: { fr: "Capitainerie", en: "Harbour office" },
    maxLength: 80,
  },
  {
    key: "port.service6",
    group: "port",
    label: { fr: "Carte service 6", en: "Service card 6" },
    defaults: { fr: "Plan du port", en: "Marina map" },
    maxLength: 80,
  },

  // ---- Page /port-de-plaisance/formalites ------------------------------------------
  {
    key: "formalites.title",
    group: "formalites",
    label: { fr: "Titre de la page", en: "Page title" },
    defaults: { fr: "Formalités d'entrée et de sortie", en: "Entry and exit formalities" },
    maxLength: 160,
  },
  {
    key: "formalites.subtitle",
    group: "formalites",
    label: { fr: "Texte sous le titre", en: "Text under the title" },
    defaults: {
      fr: "Procédures et documents requis pour les plaisanciers à Marina Cap Monastir.",
      en: "Procedures and documents required for boaters at Marina Cap Monastir.",
    },
    maxLength: 300,
    multiline: true,
  },
  {
    key: "formalites.vhf.before",
    group: "formalites",
    label: { fr: "Contact VHF : début du texte", en: "VHF contact: start of the text" },
    help: {
      fr: "Sur la page, il est suivi du canal (en gras), puis de la fin du texte.",
      en: "On the page it is followed by the channel (in bold), then by the end of the text.",
    },
    defaults: {
      fr: "À l'approche du port, appelez la capitainerie sur le",
      en: "When approaching the harbour, call the harbour office on",
    },
    maxLength: 200,
  },
  {
    key: "formalites.vhf.channel",
    group: "formalites",
    label: { fr: "Contact VHF : canal (en gras)", en: "VHF contact: channel (in bold)" },
    help: {
      fr: "Affiché en gras, entre le début et la fin du texte.",
      en: "Shown in bold, between the start and the end of the text.",
    },
    defaults: { fr: "canal VHF 09", en: "VHF channel 09" },
    maxLength: 60,
  },
  {
    key: "formalites.vhf.after",
    group: "formalites",
    label: { fr: "Contact VHF : fin du texte", en: "VHF contact: end of the text" },
    help: {
      fr: "Affichée juste après le canal en gras.",
      en: "Shown right after the channel in bold.",
    },
    defaults: {
      fr: "(ou canal 16 en secours). Un agent vous guidera pour l'accostage et vous attribuera un poste à quai.",
      en: "(or channel 16 as a backup). An agent will guide you in and assign you a berth.",
    },
    maxLength: 400,
    multiline: true,
  },
  {
    key: "formalites.police.text",
    group: "formalites",
    label: { fr: "Police Frontière : texte", en: "Border police: text" },
    defaults: {
      fr: "Les formalités de police de frontière pour les plaisanciers en provenance de l'étranger concernant les membres de l'équipage et les passagers doivent être exécutées avant accès à terre et avant départ pour l'étranger. Ainsi une déclaration d'entrée est formulée par le capitaine du navire et visée par la police de frontière. Cette déclaration, qui sera présentée à toute réquisition des autorités dans les autres ports d'escale, vous dispensera de toute autre formalité.",
      en: "For boaters arriving from abroad, border police formalities for crew and passengers must be completed before going ashore and before leaving for a foreign destination. The skipper fills in an entry declaration, which is stamped by the border police. Show this declaration whenever the authorities ask for it in other ports of call; no other formality will be required.",
    },
    maxLength: 1200,
    multiline: true,
  },
  {
    key: "formalites.police.docs",
    group: "formalites",
    label: {
      fr: "Police Frontière : documents à présenter",
      en: "Border police: documents to show",
    },
    defaults: listDefaults([
      { fr: "Papiers du bateau", en: "Boat papers" },
      {
        fr: "Passeport des passagers en cours de validité",
        en: "Valid passports for passengers",
      },
    ]),
    ...LIST_LIMITS,
  },
  {
    key: "formalites.arrival.steps",
    group: "formalites",
    label: { fr: "Procédure d'arrivée : étapes", en: "Arrival procedure: steps" },
    defaults: listDefaults([
      {
        fr: "Appeler la capitainerie sur VHF 09/16 à l'approche du port.",
        en: "Call the harbour office on VHF 09/16 when approaching the harbour.",
      },
      {
        fr: "Accoster au quai d'accueil désigné par la capitainerie.",
        en: "Moor at the reception quay designated by the harbour office.",
      },
      {
        fr: "Se présenter au guichet de la capitainerie dans les 2 heures suivant l'arrivée.",
        en: "Report to the harbour office desk within 2 hours of arrival.",
      },
      {
        fr: "Remettre les documents requis et régler l'acompte demandé.",
        en: "Hand in the required documents and pay the requested deposit.",
      },
      {
        fr: "Retirer votre badge d'accès aux sanitaires et équipements communs.",
        en: "Collect your access badge for the toilets and shared facilities.",
      },
    ]),
    ...LIST_LIMITS,
  },
  {
    key: "formalites.arrival.docs",
    group: "formalites",
    label: {
      fr: "Procédure d'arrivée : documents à remettre",
      en: "Arrival procedure: documents to hand in",
    },
    defaults: listDefaults([
      {
        fr: "Titre de navigation du bateau (acte de francisation ou certificat d'immatriculation)",
        en: "Boat navigation papers (certificate of registry or registration certificate)",
      },
      {
        fr: "Passeports en cours de validité de tous les membres d'équipage",
        en: "Valid passports for all crew members",
      },
      {
        fr: "Rôle d'équipage (liste des personnes à bord)",
        en: "Crew list (everyone on board)",
      },
      {
        fr: "Police d'assurance du bateau couvrant la responsabilité civile",
        en: "Boat insurance policy covering third-party liability",
      },
    ]),
    ...LIST_LIMITS,
  },
  {
    key: "formalites.departure.items",
    group: "formalites",
    label: { fr: "Procédure de départ", en: "Departure procedure" },
    defaults: listDefaults([
      {
        fr: "Règlement intégral des droits de port (escale, services, suppléments)",
        en: "Full payment of harbour dues (stay, services, extras)",
      },
      {
        fr: "Avis d'appareillage à la garde maritime",
        en: "Departure notice to the maritime guard",
      },
      {
        fr: "Notification préalable au minimum 2 h avant l'appareillage",
        en: "Notice at least 2 hours before departure",
      },
    ]),
    ...LIST_LIMITS,
  },
  {
    key: "formalites.rules",
    group: "formalites",
    label: { fr: "Consignes de sécurité & règlement", en: "Safety rules & regulations" },
    defaults: listDefaults([
      { fr: "5 nœuds vitesse maximale", en: "Maximum speed in the harbour: 5 knots" },
      { fr: "Amarrage interdit hors des postes désignés", en: "Mooring only at designated berths" },
      {
        fr: "Interdiction de rejets d'hydrocarbures ou déchets à l'eau",
        en: "No discharge of fuel or waste into the water",
      },
      { fr: "Respect du silence nocturne de 22h à 7h", en: "Quiet hours from 10 pm to 7 am" },
      { fr: "Interdiction de feu nu sur les pontons", en: "No open flames on the pontoons" },
      {
        fr: "Présence obligatoire d'extincteur à bord",
        en: "A fire extinguisher on board is mandatory",
      },
      {
        fr: "Port du gilet de sauvetage recommandé pour les enfants",
        en: "Life jackets recommended for children",
      },
      {
        fr: "Accès aux pontons réservé aux plaisanciers accrédités",
        en: "Pontoon access for registered boaters only",
      },
    ]),
    ...LIST_LIMITS,
  },
  {
    key: "formalites.emergency.sar",
    group: "formalites",
    label: { fr: "Urgences : numéro SAR Tunisie", en: "Emergencies: SAR Tunisia number" },
    defaults: { fr: "70 717 171", en: "70 717 171" },
    maxLength: 30,
    sameInBothLanguages: true,
  },
  {
    key: "formalites.emergency.samu",
    group: "formalites",
    label: { fr: "Urgences : numéro SAMU", en: "Emergencies: ambulance (SAMU) number" },
    defaults: { fr: "190", en: "190" },
    maxLength: 30,
    sameInBothLanguages: true,
  },
  {
    key: "formalites.emergency.police",
    group: "formalites",
    label: { fr: "Urgences : numéro Police", en: "Emergencies: police number" },
    defaults: { fr: "197", en: "197" },
    maxLength: 30,
    sameInBothLanguages: true,
  },
  {
    key: "formalites.emergency.firefighters",
    group: "formalites",
    label: { fr: "Urgences : numéro Pompiers", en: "Emergencies: fire brigade number" },
    defaults: { fr: "198", en: "198" },
    maxLength: 30,
    sameInBothLanguages: true,
  },
] as const satisfies readonly PortContentField[];

export type PortContentKey = (typeof PORT_CONTENT_FIELDS)[number]["key"];

/** Texts saved by the port admin, by key. A missing key means "show the default text". */
export type PortContentOverrides = Partial<Record<PortContentKey, Localized>>;

export const PORT_CONTENT_BY_KEY = Object.fromEntries(
  PORT_CONTENT_FIELDS.map((field) => [field.key, field]),
) as Record<PortContentKey, PortContentField>;

export function isPortContentKey(value: string): value is PortContentKey {
  return Object.prototype.hasOwnProperty.call(PORT_CONTENT_BY_KEY, value);
}

/** The text a page shows for `key`: the saved text when there is one, else the default text. */
export function resolvePortContent(
  overrides: PortContentOverrides | null | undefined,
  key: PortContentKey,
): Localized {
  const defaults = PORT_CONTENT_BY_KEY[key].defaults;
  const saved = overrides?.[key];
  return {
    fr: saved?.fr?.trim() ? saved.fr : defaults.fr,
    en: saved?.en?.trim() ? saved.en : defaults.en,
  };
}

/** Text as it is stored: line breaks and repeated spaces become one space, no spaces around. */
export function cleanPortText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** The items of a list value (one item per line), empty lines left out. */
export function splitPortList(value: string): string[] {
  return value.split("\n").map(cleanPortText).filter(Boolean);
}

/** The items a page shows for a list field, in each language. */
export function resolvePortList(
  overrides: PortContentOverrides | null | undefined,
  key: PortContentKey,
): Localized<string[]> {
  const value = resolvePortContent(overrides, key);
  return { fr: splitPortList(value.fr), en: splitPortList(value.en) };
}

export type PortValueProblem =
  "empty" | "tooLong" | "rowIncomplete" | "tooManyItems" | "itemTooLong";

/**
 * Cleans a value the way it is stored and says what is wrong with it, if anything.
 * Lists are checked line by line: line N in French goes with line N in English.
 */
export function checkPortValue(
  field: PortContentField,
  raw: Localized,
): { value: Localized; problem: PortValueProblem | null } {
  if (field.kind === "list") {
    const frLines = raw.fr.split("\n");
    const enLines = raw.en.split("\n");
    const rows: Array<[string, string]> = [];
    let rowIncomplete = false;
    for (let index = 0; index < Math.max(frLines.length, enLines.length); index++) {
      const fr = cleanPortText(frLines[index] ?? "");
      const en = cleanPortText(enLines[index] ?? "");
      if (!fr && !en) continue;
      if (!fr || !en) rowIncomplete = true;
      rows.push([fr, en]);
    }
    const value = {
      fr: rows.map((row) => row[0]).join("\n"),
      en: rows.map((row) => row[1]).join("\n"),
    };
    let problem: PortValueProblem | null = null;
    if (rowIncomplete) problem = "rowIncomplete";
    else if (rows.length === 0) problem = "empty";
    else if (field.maxItems && rows.length > field.maxItems) problem = "tooManyItems";
    else if (
      field.maxItemLength &&
      rows.some((row) => row.some((item) => item.length > field.maxItemLength!))
    )
      problem = "itemTooLong";
    else if (value.fr.length > field.maxLength || value.en.length > field.maxLength)
      problem = "tooLong";
    return { value, problem };
  }

  const fr = cleanPortText(raw.fr);
  const en = field.sameInBothLanguages ? fr : cleanPortText(raw.en);
  let problem: PortValueProblem | null = null;
  if (!fr || !en) problem = "empty";
  else if (fr.length > field.maxLength || en.length > field.maxLength) problem = "tooLong";
  return { value: { fr, en }, problem };
}

/** True when both values are the same once cleaned the way they are stored. */
export function samePortValue(field: PortContentField, a: Localized, b: Localized) {
  const left = checkPortValue(field, a).value;
  const right = checkPortValue(field, b).value;
  return left.fr === right.fr && left.en === right.en;
}

export function portValueProblemMessage(
  problem: PortValueProblem,
  field: PortContentField,
): Localized {
  switch (problem) {
    case "empty":
      return field.kind === "list"
        ? { fr: "Gardez au moins une ligne.", en: "Keep at least one line." }
        : {
            fr: "Remplissez le texte en français et en anglais.",
            en: "Fill in the text in French and in English.",
          };
    case "rowIncomplete":
      return {
        fr: "Chaque ligne doit être remplie en français et en anglais (ou supprimée).",
        en: "Each line must be filled in, in French and in English (or removed).",
      };
    case "tooManyItems":
      return {
        fr: `${field.maxItems} lignes au maximum.`,
        en: `${field.maxItems} lines at most.`,
      };
    case "itemTooLong":
      return {
        fr: `Une ligne est trop longue (${field.maxItemLength} caractères au maximum).`,
        en: `A line is too long (${field.maxItemLength} characters at most).`,
      };
    case "tooLong":
      return {
        fr: `Texte trop long (${field.maxLength} caractères au maximum).`,
        en: `Text too long (${field.maxLength} characters at most).`,
      };
  }
}

// ---- Capitainerie phones / email ------------------------------------------------

export type CapitainerieContacts = { email: string; phones: string[] };

/** The phones and email the port pages show today; used when the database cannot be read. */
export const CAPITAINERIE_CONTACT_DEFAULTS: Readonly<{
  email: string;
  phones: readonly string[];
}> = {
  email: "capitainerie@marinamonastir.tn",
  phones: ["(+216) 73 46 23 05", "(+216) 73 46 20 66"],
};

export const CAPITAINERIE_MAX_PHONES = 4;
export const CAPITAINERIE_PHONE_MAX_LENGTH = 40;
export const CAPITAINERIE_EMAIL_MAX_LENGTH = 200;

/** Same rule as the database function update_capitainerie_contacts. */
export function isValidContactEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= CAPITAINERIE_EMAIL_MAX_LENGTH;
}

/** "(+216) 73 46 23 05" -> "tel:+21673462305" (same rule as the contact page). */
export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
