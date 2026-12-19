import {
  Anchor,
  ArrowDown,
  ArrowUp,
  ClipboardList,
  ExternalLink,
  House,
  Mail,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AdminButton } from "@/components/admin/AdminButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CAPITAINERIE_EMAIL_MAX_LENGTH,
  CAPITAINERIE_MAX_PHONES,
  CAPITAINERIE_PHONE_MAX_LENGTH,
  PORT_CONTENT_FIELDS,
  PORT_CONTENT_GROUPS,
  checkPortValue,
  cleanPortText,
  isValidContactEmail,
  portValueProblemMessage,
  resolvePortContent,
  samePortValue,
  splitPortList,
  type CapitainerieContacts,
  type PortContentField,
  type PortContentGroup,
  type PortContentKey,
  type PortContentOverrides,
  type PortValueProblem,
} from "@/data/portContent";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { Localized } from "@/lib/i18n/locale";
import type { PortContentChange } from "@/lib/services/portContentService";
import { cn } from "@/lib/utils";

type Texts = Record<PortContentKey, Localized>;
type Language = "fr" | "en";

export type PortContentTab = PortContentGroup | "contacts";

const TAB_ICONS: Record<PortContentTab, LucideIcon> = {
  home: House,
  port: Anchor,
  formalites: ClipboardList,
  contacts: Phone,
};

function effectiveTexts(overrides: PortContentOverrides): Texts {
  return Object.fromEntries(
    PORT_CONTENT_FIELDS.map((field) => [field.key, resolvePortContent(overrides, field.key)]),
  ) as Texts;
}

function isListField(field: PortContentField) {
  return field.kind === "list";
}

function fieldDomId(key: string) {
  return `port-content-field-${key}`;
}

/** Tall enough to show the whole original text (about 60 characters a line). */
function textareaRows(field: PortContentField) {
  const longest = Math.max(field.defaults.fr.length, field.defaults.en.length);
  return Math.min(9, Math.max(3, Math.ceil(longest / 60)));
}

function useWarnBeforeLeaving(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

// ---- Tabs: the three pages and the harbour office contacts -------------------------------

type PortContentAdminProps = {
  initialOverrides: PortContentOverrides;
  /** null when the contact details could not be loaded. */
  initialContacts: CapitainerieContacts | null;
  disabled?: boolean;
  onSaveTexts: (changes: PortContentChange[]) => Promise<PortContentOverrides>;
  onSaveContacts: (contacts: CapitainerieContacts) => Promise<CapitainerieContacts>;
};

/**
 * One tab per page (homepage, marina page, formalities) and one for the harbour office
 * contacts. Texts changed in several tabs are saved together with one "Save" button.
 */
export function PortContentAdmin({
  initialOverrides,
  initialContacts,
  disabled = false,
  onSaveTexts,
  onSaveContacts,
}: PortContentAdminProps) {
  const { t, pick } = useI18n();
  const [tab, setTab] = useState<PortContentTab>("home");
  const [saved, setSaved] = useState<PortContentOverrides>(initialOverrides);
  const [drafts, setDrafts] = useState<Texts>(() => effectiveTexts(initialOverrides));
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [contactsChanged, setContactsChanged] = useState(false);
  // A field to bring into view once its tab is shown (the first one in red).
  const [scrollTarget, setScrollTarget] = useState<PortContentKey | null>(null);

  const current = useMemo(() => effectiveTexts(saved), [saved]);
  const changedFields = PORT_CONTENT_FIELDS.filter(
    (field) => !samePortValue(field, drafts[field.key], current[field.key]),
  );
  const problems = new Map<PortContentKey, PortValueProblem>();
  for (const field of changedFields) {
    const { problem } = checkPortValue(field, drafts[field.key]);
    if (problem) problems.set(field.key, problem);
  }
  const changedGroups = PORT_CONTENT_GROUPS.filter((group) =>
    changedFields.some((field) => field.group === group.group),
  );
  const hasChanges = changedFields.length > 0;
  useWarnBeforeLeaving(hasChanges);

  useEffect(() => {
    if (!scrollTarget) return;
    document
      .getElementById(fieldDomId(scrollTarget))
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setScrollTarget(null);
  }, [scrollTarget]);

  const updateDraft = (key: PortContentKey, update: (previous: Localized) => Localized) => {
    setDrafts((previous) => ({ ...previous, [key]: update(previous[key]) }));
  };

  const cancelChanges = () => {
    setDrafts(effectiveTexts(saved));
    setShowErrors(false);
  };

  const save = async () => {
    if (!hasChanges) return;
    if (problems.size > 0) {
      setShowErrors(true);
      const firstWithProblem = changedFields.find((field) => problems.has(field.key));
      if (firstWithProblem) {
        setTab(firstWithProblem.group);
        setScrollTarget(firstWithProblem.key);
      }
      toast.error(
        t(
          "Corrigez les champs en rouge avant d'enregistrer.",
          "Fix the fields in red before saving.",
        ),
      );
      return;
    }

    setSaving(true);
    try {
      const next = await onSaveTexts(
        changedFields.map((field) => ({ key: field.key, value: drafts[field.key] })),
      );
      setSaved(next);
      setDrafts(effectiveTexts(next));
      setShowErrors(false);
      toast.success(
        t(
          "Textes enregistrés. Ils sont visibles sur le site.",
          "Texts saved. They are now shown on the website.",
        ),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Erreur inconnue.", "Unknown error."));
    } finally {
      setSaving(false);
    }
  };

  const tabs: ReadonlyArray<{ id: PortContentTab; label: string; unsaved: boolean }> = [
    ...PORT_CONTENT_GROUPS.map((group) => ({
      id: group.group,
      label: pick(group.tabLabel),
      unsaved: changedGroups.includes(group),
    })),
    { id: "contacts", label: t("Coordonnées", "Contact details"), unsaved: contactsChanged },
  ];

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as PortContentTab)}>
      <TabsList className="mb-4 h-auto flex-wrap gap-1 p-1">
        {tabs.map((item) => {
          const Icon = TAB_ICONS[item.id];
          return (
            <TabsTrigger key={item.id} value={item.id} className="gap-2 px-4 py-2">
              <Icon className="size-4" />
              {item.label}
              {item.unsaved && (
                <span
                  className="size-2 rounded-full bg-accent"
                  title={t("Modifications non enregistrées", "Unsaved changes")}
                >
                  <span className="sr-only">
                    {t("(modifications non enregistrées)", "(unsaved changes)")}
                  </span>
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {PORT_CONTENT_GROUPS.map((group) => (
        <TabsContent key={group.group} value={group.group} className="mt-0">
          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <div className="h-1.5 bg-gradient-to-r from-accent via-turquoise to-primary" />
            <div className="p-4 md:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-primary">{pick(group.title)}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{pick(group.description)}</p>
                </div>
                <a
                  href={group.pagePath}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-bold text-primary transition hover:border-accent hover:bg-accent/10"
                >
                  <ExternalLink className="size-3.5" />
                  {t("Voir la page", "View the page")}
                </a>
              </div>

              <div className="space-y-4">
                {PORT_CONTENT_FIELDS.filter((field) => field.group === group.group).map((field) => {
                  const fieldProps = {
                    field,
                    draft: drafts[field.key],
                    isSavedChange: saved[field.key] !== undefined,
                    isEdited: changedFields.includes(field),
                    problem: showErrors ? (problems.get(field.key) ?? null) : null,
                    disabled: disabled || saving,
                    onUpdate: (update: (previous: Localized) => Localized) =>
                      updateDraft(field.key, update),
                  };
                  return isListField(field) ? (
                    <PortListField key={field.key} {...fieldProps} />
                  ) : (
                    <PortTextField key={field.key} {...fieldProps} />
                  );
                })}
              </div>
            </div>
          </section>
        </TabsContent>
      ))}

      {/* Always mounted, so contact changes are kept while another tab is open. */}
      <TabsContent value="contacts" forceMount className="mt-0 data-[state=inactive]:hidden">
        {initialContacts ? (
          <CapitainerieContactsEditor
            initialContacts={initialContacts}
            disabled={disabled}
            onSave={onSaveContacts}
            onChangedStateChange={setContactsChanged}
          />
        ) : (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            {t(
              "Les coordonnées n'ont pas pu être chargées.",
              "The contact details could not be loaded.",
            )}
          </p>
        )}
      </TabsContent>

      {/* Buttons on the left: notifications appear at the bottom right. */}
      {tab !== "contacts" && (
        <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="flex flex-wrap gap-2">
            <AdminButton
              variant="primary"
              size="sm"
              loading={saving}
              disabled={!hasChanges || disabled}
              onClick={() => void save()}
              icon={<Save className="size-3.5" />}
            >
              {t("Enregistrer", "Save")}
            </AdminButton>
            <AdminButton
              variant="ghost"
              size="sm"
              disabled={!hasChanges || saving || disabled}
              onClick={cancelChanges}
              icon={<Undo2 className="size-3.5" />}
            >
              {t("Annuler les modifications", "Discard changes")}
            </AdminButton>
          </div>
          <p className="text-sm font-semibold text-muted-foreground">
            {hasChanges
              ? t(
                  `${changedFields.length} modification(s) pas encore enregistrée(s) : ${changedGroups.map((group) => group.tabLabel.fr).join(", ")}.`,
                  `${changedFields.length} change(s) not saved yet: ${changedGroups.map((group) => group.tabLabel.en).join(", ")}.`,
                )
              : t("Aucune modification en attente.", "No pending changes.")}
          </p>
        </div>
      )}
    </Tabs>
  );
}

// ---- One text, or one list --------------------------------------------------------------

type FieldEditorProps = {
  field: PortContentField;
  draft: Localized;
  isSavedChange: boolean;
  isEdited: boolean;
  /** Shown in red; null when there is nothing to show. */
  problem: PortValueProblem | null;
  disabled: boolean;
  onUpdate: (update: (previous: Localized) => Localized) => void;
};

function FieldFrame({
  field,
  draft,
  isSavedChange,
  isEdited,
  problem,
  disabled,
  onUpdate,
  children,
  original,
}: FieldEditorProps & { children: ReactNode; original: ReactNode }) {
  const { t, pick } = useI18n();
  const differsFromOriginal = !samePortValue(field, draft, field.defaults);
  const message = problem ? portValueProblemMessage(problem, field) : null;

  return (
    <div
      id={fieldDomId(field.key)}
      className={cn(
        "rounded-lg border p-4 transition",
        problem
          ? "border-destructive/50 bg-destructive/5"
          : isEdited
            ? "border-accent/60 bg-accent/5"
            : "border-border bg-background/60",
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-primary">{pick(field.label)}</span>
          {isSavedChange && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-primary">
              {t("Modifié sur le site", "Changed on the website")}
            </span>
          )}
          {isEdited && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-accent-foreground">
              {t("Non enregistré", "Not saved")}
            </span>
          )}
        </div>
        {differsFromOriginal && (
          <button
            type="button"
            onClick={() => onUpdate(() => ({ ...field.defaults }))}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground transition hover:text-primary disabled:opacity-50"
          >
            <RotateCcw className="size-3.5" />
            {isListField(field)
              ? t("Remettre la liste d'origine", "Put back the original list")
              : t("Remettre le texte d'origine", "Put back the original text")}
          </button>
        )}
      </div>

      {field.help && (
        <p className="-mt-1 mb-3 text-xs leading-5 text-muted-foreground">{pick(field.help)}</p>
      )}

      {children}

      {message && <p className="mt-2 text-xs font-semibold text-destructive">{pick(message)}</p>}

      {differsFromOriginal && original}
    </div>
  );
}

function PortTextField(props: FieldEditorProps) {
  const { field, draft, disabled, onUpdate } = props;
  const { t } = useI18n();
  const languages: ReadonlyArray<{ id: Language; label: string }> = field.sameInBothLanguages
    ? [{ id: "fr", label: t("Français et anglais", "French and English") }]
    : [
        { id: "fr", label: t("Français", "French") },
        { id: "en", label: t("Anglais", "English") },
      ];
  const onChange = (language: Language, value: string) =>
    onUpdate((previous) =>
      field.sameInBothLanguages ? { fr: value, en: value } : { ...previous, [language]: value },
    );

  return (
    <FieldFrame
      {...props}
      original={
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          <span className="font-semibold">{t("Texte d'origine :", "Original text:")}</span>{" "}
          {field.sameInBothLanguages
            ? field.defaults.fr
            : `${field.defaults.fr} / ${field.defaults.en}`}
        </p>
      }
    >
      <div className={cn("grid gap-3", !field.sameInBothLanguages && "md:grid-cols-2")}>
        {languages.map((language) => {
          const inputId = `port-content-${field.key}-${language.id}`;
          return (
            <div key={language.id}>
              <label
                htmlFor={inputId}
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
              >
                {language.label}
              </label>
              {field.multiline ? (
                <textarea
                  id={inputId}
                  value={draft[language.id]}
                  maxLength={field.maxLength}
                  disabled={disabled}
                  onChange={(event) => onChange(language.id, event.target.value)}
                  rows={textareaRows(field)}
                  className="admin-input"
                />
              ) : (
                <input
                  id={inputId}
                  value={draft[language.id]}
                  maxLength={field.maxLength}
                  disabled={disabled}
                  onChange={(event) => onChange(language.id, event.target.value)}
                  className={cn("admin-input", field.sameInBothLanguages && "max-w-40")}
                />
              )}
            </div>
          );
        })}
      </div>
    </FieldFrame>
  );
}

type ListRow = Localized;

/** A list value as rows: line N in French goes with line N in English. */
function toRows(value: Localized): ListRow[] {
  const fr = value.fr.split("\n");
  const en = value.en.split("\n");
  return Array.from({ length: Math.max(fr.length, en.length) }, (_, index) => ({
    fr: fr[index] ?? "",
    en: en[index] ?? "",
  }));
}

function fromRows(rows: ListRow[]): Localized {
  return {
    fr: rows.map((row) => row.fr).join("\n"),
    en: rows.map((row) => row.en).join("\n"),
  };
}

function PortListField(props: FieldEditorProps) {
  const { field, draft, problem, disabled, onUpdate } = props;
  const { t, pick } = useI18n();
  const rows = toRows(draft);
  const maxItems = field.maxItems ?? 12;
  const languages: ReadonlyArray<{ id: Language; short: string; label: string }> = [
    { id: "fr", short: "FR", label: t("français", "French") },
    { id: "en", short: "EN", label: t("anglais", "English") },
  ];
  const originalFr = splitPortList(field.defaults.fr);
  const originalEn = splitPortList(field.defaults.en);

  const changeRows = (change: (rows: ListRow[]) => ListRow[]) =>
    onUpdate((previous) => fromRows(change(toRows(previous))));
  const setCell = (index: number, language: Language, value: string) =>
    changeRows((current) =>
      current.map((row, i) => (i === index ? { ...row, [language]: value } : row)),
    );
  const moveRow = (index: number, step: -1 | 1) =>
    changeRows((current) => {
      const next = [...current];
      const target = index + step;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  return (
    <FieldFrame
      {...props}
      original={
        <details className="mt-3 text-xs leading-5 text-muted-foreground">
          <summary className="cursor-pointer font-semibold">
            {t("Voir la liste d'origine", "See the original list")}
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {originalFr.map((item, index) => (
              <li key={index}>
                {item} / {originalEn[index]}
              </li>
            ))}
          </ol>
        </details>
      }
    >
      <p className="mb-2 text-xs leading-5 text-muted-foreground">
        {t(
          "Une ligne = un élément de la liste, en français et en anglais.",
          "One line = one item of the list, in French and in English.",
        )}
      </p>
      <ol className="space-y-2">
        {rows.map((row, index) => {
          // Filled in one language only.
          const incomplete =
            problem === "rowIncomplete" &&
            Boolean(cleanPortText(row.fr)) !== Boolean(cleanPortText(row.en));
          return (
            <li
              key={index}
              className={cn(
                "flex flex-col gap-2 rounded-md border bg-card p-2 md:flex-row md:items-center",
                incomplete ? "border-destructive/60" : "border-border/70",
              )}
            >
              <div className="flex flex-1 items-start gap-2 md:items-center">
                <span className="mt-2.5 w-5 shrink-0 text-center text-xs font-black text-muted-foreground md:mt-0">
                  {index + 1}
                </span>
                <div className="grid flex-1 gap-2">
                  {languages.map((language) => (
                    <div key={language.id} className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-[10px] font-black tracking-[0.1em] text-muted-foreground">
                        {language.short}
                      </span>
                      <input
                        id={`port-content-${field.key}-${index}-${language.id}`}
                        aria-label={`${pick(field.label)}, ${t("ligne", "line")} ${index + 1}, ${language.label}`}
                        value={row[language.id]}
                        maxLength={field.maxItemLength}
                        disabled={disabled}
                        onChange={(event) => setCell(index, language.id, event.target.value)}
                        className="admin-input"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex shrink-0 justify-end gap-1">
                <AdminButton
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  ariaLabel={t(`Monter la ligne ${index + 1}`, `Move line ${index + 1} up`)}
                  disabled={disabled || index === 0}
                  onClick={() => moveRow(index, -1)}
                  icon={<ArrowUp className="size-4" />}
                />
                <AdminButton
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  ariaLabel={t(`Descendre la ligne ${index + 1}`, `Move line ${index + 1} down`)}
                  disabled={disabled || index === rows.length - 1}
                  onClick={() => moveRow(index, 1)}
                  icon={<ArrowDown className="size-4" />}
                />
                <AdminButton
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  ariaLabel={t(`Supprimer la ligne ${index + 1}`, `Remove line ${index + 1}`)}
                  disabled={disabled || rows.length <= 1}
                  onClick={() => changeRows((current) => current.filter((_, i) => i !== index))}
                  icon={<Trash2 className="size-4" />}
                />
              </div>
            </li>
          );
        })}
      </ol>
      <AdminButton
        variant="outline"
        size="sm"
        className="mt-2"
        disabled={disabled || rows.length >= maxItems}
        onClick={() => changeRows((current) => [...current, { fr: "", en: "" }])}
        icon={<Plus className="size-3.5" />}
      >
        {t("Ajouter une ligne", "Add a line")} ({rows.length}/{maxItems})
      </AdminButton>
    </FieldFrame>
  );
}

// ---- Capitainerie phones / email -------------------------------------------------------------

type CapitainerieContactsEditorProps = {
  initialContacts: CapitainerieContacts;
  disabled?: boolean;
  onSave: (contacts: CapitainerieContacts) => Promise<CapitainerieContacts>;
  /** Told whether there are unsaved changes (for the dot on the tab). */
  onChangedStateChange?: (changed: boolean) => void;
};

function CapitainerieContactsEditor({
  initialContacts,
  disabled = false,
  onSave,
  onChangedStateChange,
}: CapitainerieContactsEditorProps) {
  const { t } = useI18n();
  const [saved, setSaved] = useState<CapitainerieContacts>(initialContacts);
  const [email, setEmail] = useState(initialContacts.email);
  const [phones, setPhones] = useState<string[]>(
    initialContacts.phones.length > 0 ? initialContacts.phones : [""],
  );
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const cleanEmail = email.trim();
  const cleanPhones = phones.map(cleanPortText).filter(Boolean);
  const hasChanges =
    cleanEmail !== saved.email || cleanPhones.join("\n") !== saved.phones.join("\n");
  const emailError = !isValidContactEmail(cleanEmail);
  const phonesError =
    cleanPhones.length < 1 ||
    cleanPhones.some(
      (phone) => phone.length > CAPITAINERIE_PHONE_MAX_LENGTH || phone.includes(","),
    );
  useWarnBeforeLeaving(hasChanges);
  useEffect(() => {
    onChangedStateChange?.(hasChanges);
  }, [hasChanges, onChangedStateChange]);

  const setPhone = (index: number, value: string) => {
    setPhones((previous) => previous.map((phone, i) => (i === index ? value : phone)));
  };

  const cancelChanges = () => {
    setEmail(saved.email);
    setPhones(saved.phones.length > 0 ? saved.phones : [""]);
    setShowErrors(false);
  };

  const save = async () => {
    if (!hasChanges) return;
    if (emailError || phonesError) {
      setShowErrors(true);
      return;
    }

    setSaving(true);
    try {
      const next = await onSave({ email: cleanEmail, phones: cleanPhones });
      setSaved(next);
      setEmail(next.email);
      setPhones(next.phones.length > 0 ? next.phones : [""]);
      setShowErrors(false);
      toast.success(
        t(
          "Coordonnées enregistrées. Elles sont visibles sur le site.",
          "Contact details saved. They are now shown on the website.",
        ),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("Erreur inconnue.", "Unknown error."));
    } finally {
      setSaving(false);
    }
  };

  const locked = disabled || saving;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
      <div className="h-1.5 bg-gradient-to-r from-primary to-turquoise" />
      <div className="p-4 md:p-6">
        <h2 className="text-lg font-black text-primary">
          {t("Coordonnées de la capitainerie", "Harbour office contact details")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(
            "Affichées dans le pied de page de l'accueil, sur les pages Tarifs, Formalités et Réservation du port, et sur la page Contact.",
            "Shown in the homepage footer, on the marina Rates, Formalities and Booking pages, and on the Contact page.",
          )}
        </p>
        <p className="mt-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs leading-5 text-muted-foreground">
          {t(
            "Changer l'email ici modifie seulement l'affichage : les demandes de réservation du port continuent d'arriver à la même adresse qu'aujourd'hui.",
            "Changing the email here only changes what is shown: marina booking requests keep arriving at the same address as today.",
          )}
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <label
              htmlFor="capitainerie-email"
              className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <Mail className="size-3.5" />
              {t("Email", "Email")}
            </label>
            <input
              id="capitainerie-email"
              type="email"
              value={email}
              maxLength={CAPITAINERIE_EMAIL_MAX_LENGTH}
              disabled={locked}
              onChange={(event) => setEmail(event.target.value)}
              className="admin-input"
            />
            {showErrors && emailError && (
              <p className="mt-1.5 text-xs font-semibold text-destructive">
                {t("Adresse email invalide.", "Invalid email address.")}
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <Phone className="size-3.5" />
              {t("Téléphones", "Phones")}
            </span>
            <div className="space-y-2">
              {phones.map((phone, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    aria-label={t(`Téléphone ${index + 1}`, `Phone ${index + 1}`)}
                    value={phone}
                    maxLength={CAPITAINERIE_PHONE_MAX_LENGTH}
                    disabled={locked}
                    onChange={(event) => setPhone(index, event.target.value)}
                    placeholder="(+216) 73 00 00 00"
                    className="admin-input"
                  />
                  <AdminButton
                    variant="ghost"
                    size="icon"
                    ariaLabel={t("Supprimer ce numéro", "Remove this number")}
                    disabled={locked || phones.length <= 1}
                    onClick={() => setPhones((previous) => previous.filter((_, i) => i !== index))}
                    icon={<Trash2 className="size-4" />}
                  />
                </div>
              ))}
            </div>
            <AdminButton
              variant="outline"
              size="sm"
              className="mt-2"
              disabled={locked || phones.length >= CAPITAINERIE_MAX_PHONES}
              onClick={() => setPhones((previous) => [...previous, ""])}
              icon={<Plus className="size-3.5" />}
            >
              {t("Ajouter un numéro", "Add a number")}
            </AdminButton>
            {showErrors && phonesError && (
              <p className="mt-1.5 text-xs font-semibold text-destructive">
                {t(
                  "Indiquez au moins un numéro, un seul numéro par ligne (sans virgule).",
                  "Give at least one number, one number per line (no comma).",
                )}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <AdminButton
            variant="primary"
            size="sm"
            loading={saving}
            disabled={!hasChanges || disabled}
            onClick={() => void save()}
            icon={<Save className="size-3.5" />}
          >
            {t("Enregistrer les coordonnées", "Save contact details")}
          </AdminButton>
          <AdminButton
            variant="ghost"
            size="sm"
            disabled={!hasChanges || locked}
            onClick={cancelChanges}
            icon={<Undo2 className="size-3.5" />}
          >
            {t("Annuler", "Cancel")}
          </AdminButton>
        </div>
      </div>
    </section>
  );
}
