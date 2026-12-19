import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Ban,
  CalendarRange,
  Check,
  CircleCheck,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  Sparkles,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/I18nProvider";
import {
  buildGroups,
  countFollowUps,
  findPossibleDuplicates,
  followUpState,
  formatDay,
  groupKeyOf,
  groupMatchesFilter,
  isNewRequest,
  mailtoHref,
  matchesPeriod,
  matchesSearch,
  stayTiming,
  telHref,
  tunisDateTime,
  whatsappHref,
  type FollowUpFilter,
  type FollowUpState,
  type GroupKey,
  type PeriodFilter,
  type SortKey,
  type StayTiming,
} from "@/lib/portBookingFollowUp";
import type {
  BoatStay,
  BoatStayFollowUp,
  BoatStayFollowUpAction,
} from "@/lib/services/boatStayService";
import { tunisToday } from "@/lib/tunis-date";
import { cn } from "@/lib/utils";

function statusBadge(status: string) {
  const map: Record<string, { label: string; color: string }> = {
    expected: { label: "Attendu", color: "bg-blue-100 text-blue-800" },
    arrived: { label: "En escale", color: "bg-green-100 text-green-800" },
    departed: { label: "Parti", color: "bg-gray-100 text-gray-700" },
    cancelled: { label: "Annulé", color: "bg-red-100 text-red-700" },
  };
  const s = map[status] ?? { label: status, color: "bg-gray-100 text-gray-700" };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.color}`}
    >
      {s.label}
    </span>
  );
}

/** Undo of each button, used by the "Défaire" link of the confirmation message. */
const UNDO_ACTION: Record<BoatStayFollowUpAction, BoatStayFollowUpAction> = {
  handled: "to_handle",
  to_handle: "handled",
  cancelled: "restored",
  restored: "cancelled",
};

/** Same columns for the header and the rows, from 1280 px; cards below. */
const ROW_GRID =
  "md:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.35fr)_minmax(0,0.55fr)_minmax(12.5rem,0.95fr)]";

const GROUP_STRIPE: Record<GroupKey, string> = {
  to_handle: "border-l-sky-500",
  to_handle_past: "border-l-amber-500",
  handled: "border-l-green-500",
  cancelled: "border-l-red-400",
};

const GROUP_DOT: Record<GroupKey, string> = {
  to_handle: "bg-sky-500",
  to_handle_past: "bg-amber-500",
  handled: "bg-green-500",
  cancelled: "bg-red-400",
};

/**
 * Content of /admin/port-reservations: search, filters, sorting, groups and the
 * "Traitée" / "Annulée" buttons. The page passes the data and the save function.
 */
export function PortReservationsBoard({
  initialStays: loadedStays,
  error,
  now,
  onChangeFollowUp,
}: {
  initialStays: BoatStay[];
  error: string | null;
  /** ISO time of the page load: the same on the server and in the browser. */
  now: string;
  onChangeFollowUp: (stayId: string, action: BoatStayFollowUpAction) => Promise<BoatStayFollowUp>;
}) {
  const { t } = useI18n();

  // Local copy, so a button updates its row at once; reset when the page data reloads.
  const [sourceStays, setSourceStays] = useState(loadedStays);
  const [stays, setStays] = useState(loadedStays);
  if (sourceStays !== loadedStays) {
    setSourceStays(loadedStays);
    setStays(loadedStays);
  }

  const [search, setSearch] = useState("");
  const [followUpFilter, setFollowUpFilter] = useState<FollowUpFilter>("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("arrival");
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(() => new Set());
  const savingRef = useRef(new Set<string>());

  const today = tunisToday(new Date(now));
  const nowMs = Date.parse(now);

  const duplicates = useMemo(() => findPossibleDuplicates(stays), [stays]);
  const searched = useMemo(
    () => stays.filter((s) => matchesSearch(s, search) && matchesPeriod(s, period, today)),
    [stays, search, period, today],
  );
  const counts = countFollowUps(searched);
  const groups = useMemo(
    () =>
      buildGroups(searched, today, sortKey).filter(
        (group) => group.items.length > 0 && groupMatchesFilter(group.key, followUpFilter),
      ),
    [searched, today, sortKey, followUpFilter],
  );
  const shownCount = groups.reduce((total, group) => total + group.items.length, 0);
  const filtersChanged =
    search !== "" || followUpFilter !== "all" || period !== "all" || sortKey !== "arrival";

  function resetFilters() {
    setSearch("");
    setFollowUpFilter("all");
    setPeriod("all");
    setSortKey("arrival");
  }

  function followUpMessage(action: BoatStayFollowUpAction, reference: string) {
    switch (action) {
      case "handled":
        return t(`${reference} marquée traitée.`, `${reference} marked as handled.`);
      case "to_handle":
        return t(`${reference} remise à traiter.`, `${reference} moved back to “To handle”.`);
      case "cancelled":
        return t(`${reference} marquée annulée.`, `${reference} marked as cancelled.`);
      case "restored":
        return t(`${reference} rétablie.`, `${reference} restored.`);
    }
  }

  async function changeFollowUp(stay: BoatStay, action: BoatStayFollowUpAction, isUndo = false) {
    if (savingRef.current.has(stay.id)) return;
    savingRef.current.add(stay.id);
    setSavingIds(new Set(savingRef.current));
    try {
      const result = await onChangeFollowUp(stay.id, action);
      setStays((list) => list.map((s) => (s.id === stay.id ? { ...s, ...result } : s)));
      const message = followUpMessage(action, stay.reservationNumber);
      if (isUndo) {
        toast.success(message);
      } else {
        toast.success(message, {
          action: {
            label: t("Défaire", "Undo"),
            onClick: () => void changeFollowUp(stay, UNDO_ACTION[action], true),
          },
        });
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("Enregistrement impossible.", "Could not save."),
      );
    } finally {
      savingRef.current.delete(stay.id);
      setSavingIds(new Set(savingRef.current));
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold text-primary">
          {t("Réservations Port", "Port bookings")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "Toutes les escales enregistrées au port de plaisance",
            "All registered boat stays at the marina",
          )}
        </p>
      </div>

      {/* Search, filters and sorting */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <label className="relative block flex-1">
            <span className="sr-only">{t("Rechercher", "Search")}</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder={t(
                "Rechercher par bateau, propriétaire, téléphone...",
                "Search by boat, owner, phone...",
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-lg border border-border bg-background pl-9 pr-4 text-sm shadow-sm outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          <label className="flex flex-col gap-1 md:w-64">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {t("Trier par", "Sort by")}
            </span>
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="h-11 rounded-lg border border-border bg-background px-3 text-sm shadow-sm outline-none focus:ring-2 focus:ring-accent/40"
            >
              <option value="arrival">{t("Arrivée la plus proche", "Nearest arrival")}</option>
              <option value="departure">{t("Départ le plus proche", "Nearest departure")}</option>
              <option value="received">
                {t("Demande la plus récente", "Most recent request")}
              </option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center xl:gap-x-10">
          <FilterPills
            label={t("Suivi", "Follow-up")}
            value={followUpFilter}
            onChange={setFollowUpFilter}
            options={[
              { value: "all", label: t("Toutes", "All"), count: counts.all },
              { value: "to_handle", label: t("À traiter", "To handle"), count: counts.to_handle },
              { value: "handled", label: t("Traitées", "Handled"), count: counts.handled },
              { value: "cancelled", label: t("Annulées", "Cancelled"), count: counts.cancelled },
            ]}
          />
          <FilterPills
            label={t("Période", "Period")}
            value={period}
            onChange={setPeriod}
            options={[
              { value: "all", label: t("Toutes", "All") },
              { value: "upcoming", label: t("À venir", "Upcoming") },
              { value: "current", label: t("En cours", "In progress") },
              { value: "ended", label: t("Passées", "Past") },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-3 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between">
          <p>
            {t(
              "« Traitée » : la capitainerie a contacté le client. « Annulée » : doublon ou client qui a renoncé. Chaque bouton peut être défait.",
              "“Handled”: the harbour office has contacted the client. “Cancelled”: duplicate, or the client gave up. Every button can be undone.",
            )}
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-sm">
              {shownCount} {t("escale(s)", "booking(s)")}
            </span>
            {filtersChanged && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-foreground transition hover:border-accent hover:bg-accent/10"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {t("Réinitialiser", "Reset")}
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {groups.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
          {stays.length === 0
            ? t("Aucune escale enregistrée", "No boat stays recorded")
            : t("Aucune escale ne correspond à ces filtres", "No booking matches these filters")}
        </div>
      ) : (
        groups.map((group) => (
          <StayGroup key={group.key} groupKey={group.key} count={group.items.length}>
            {group.items.map((stay) => (
              <StayRow
                key={stay.id}
                stay={stay}
                today={today}
                nowMs={nowMs}
                duplicateOf={duplicates.get(stay.id)}
                saving={savingIds.has(stay.id)}
                onAction={(action) => void changeFollowUp(stay, action)}
              />
            ))}
          </StayGroup>
        ))
      )}
    </div>
  );
}

function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
}) {
  const labelId = useId();
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={labelId}>
      <span
        id={labelId}
        className="w-full text-xs font-semibold uppercase tracking-widest text-muted-foreground sm:w-auto sm:pr-1"
      >
        {label}
      </span>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:border-accent hover:bg-accent/10",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span
                className={cn(
                  "min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5",
                  active ? "bg-white/20" : "bg-secondary",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function StayGroup({
  groupKey,
  count,
  children,
}: {
  groupKey: GroupKey;
  count: number;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const headingId = `port-bookings-${groupKey}`;
  const title = {
    to_handle: t("À traiter", "To handle"),
    to_handle_past: t("À traiter — dates passées", "To handle — dates passed"),
    handled: t("Traitées", "Handled"),
    cancelled: t("Annulées", "Cancelled"),
  }[groupKey];

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-1">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-primary"
        >
          <span className={cn("size-2.5 rounded-full", GROUP_DOT[groupKey])} aria-hidden="true" />
          {title}
          <span className="rounded-full bg-secondary px-2 text-xs font-bold text-muted-foreground">
            {count}
          </span>
        </h2>
        {groupKey === "to_handle_past" && (
          <p className="text-xs text-amber-800">
            {t(
              "Ces demandes n'ont jamais été marquées et leur séjour est terminé : marquez-les traitées ou annulées.",
              "These requests were never marked and their stay is over: mark them as handled or cancelled.",
            )}
          </p>
        )}
      </div>

      <div
        className={cn(
          "hidden gap-4 border-l-4 border-transparent px-4 text-xs font-black uppercase tracking-widest text-muted-foreground xl:grid",
          ROW_GRID,
        )}
        aria-hidden="true"
      >
        <span>{t("Bateau", "Boat")}</span>
        <span>{t("Propriétaire", "Owner")}</span>
        <span>{t("Séjour", "Stay")}</span>
        <span>{t("Acompte", "Deposit")}</span>
        <span>{t("Suivi", "Follow-up")}</span>
      </div>

      <ul className="space-y-3">{children}</ul>
    </section>
  );
}

const BADGE_TONES = {
  sky: "bg-sky-100 text-sky-800",
  green: "bg-green-100 text-green-800",
  amber: "bg-amber-100 text-amber-900",
  orange: "bg-orange-100 text-orange-800",
  red: "bg-red-100 text-red-700",
  gray: "bg-gray-100 text-gray-700",
} as const;

function Badge({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: keyof typeof BADGE_TONES;
  icon?: LucideIcon;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        BADGE_TONES[tone],
      )}
    >
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

function TimingBadge({ timing }: { timing: StayTiming }) {
  const { t } = useI18n();
  if (timing.daysToArrival === null) return null;

  if (timing.phase === "upcoming") {
    const days = timing.daysToArrival;
    return (
      <Badge tone={days <= 7 ? "orange" : "sky"}>
        {days === 1
          ? t("Arrivée demain", "Arrives tomorrow")
          : t(`Arrivée dans ${days} jours`, `Arrives in ${days} days`)}
      </Badge>
    );
  }

  if (timing.phase === "current") {
    if (timing.arrivesToday) {
      return <Badge tone="orange">{t("Arrivée aujourd'hui", "Arriving today")}</Badge>;
    }
    if (timing.leavesToday) {
      return <Badge tone="green">{t("Départ aujourd'hui", "Leaving today")}</Badge>;
    }
    return <Badge tone="green">{t("Séjour en cours", "Stay in progress")}</Badge>;
  }

  const days = timing.daysSinceDeparture ?? 0;
  return (
    <Badge tone="gray">
      {days <= 1
        ? t("Terminé hier", "Ended yesterday")
        : t(`Terminé il y a ${days} jours`, `Ended ${days} days ago`)}
    </Badge>
  );
}

function StayRow({
  stay,
  today,
  nowMs,
  duplicateOf,
  saving,
  onAction,
}: {
  stay: BoatStay;
  today: string;
  nowMs: number;
  duplicateOf: string[] | undefined;
  saving: boolean;
  onAction: (action: BoatStayFollowUpAction) => void;
}) {
  const { t, locale } = useI18n();
  const state = followUpState(stay);
  const groupKey = groupKeyOf(stay, today);
  const timing = stayTiming(stay, today);
  const received = tunisDateTime(stay.createdAt);
  const isNew = isNewRequest(stay, nowMs);
  const phoneLink = telHref(stay.ownerPhone);
  const whatsappLink = whatsappHref(stay.ownerPhone);
  const mailLink = mailtoHref(
    stay.ownerEmail,
    `${t("Réservation port", "Port booking")} ${stay.reservationNumber} – Marina Cap Monastir`,
  );
  const dimmed = state !== "to_handle";
  const nights = timing.nights;
  const dimensions = [
    stay.length ? `${stay.length}m` : "—",
    stay.width ? ` × ${stay.width}m` : "",
    stay.draught ? ` · T: ${stay.draught}m` : "",
  ].join("");
  const boatDetails = [stay.boatType, stay.flag, stay.boatRegistration].filter(Boolean).join(" · ");

  return (
    <li
      className={cn(
        "overflow-hidden rounded-xl border border-l-4 border-border shadow-sm",
        GROUP_STRIPE[groupKey],
        dimmed ? "bg-secondary/40" : "bg-card",
      )}
    >
      <div className={cn("grid gap-4 p-4", ROW_GRID)}>
        {/* Boat */}
        <div className={cn("min-w-0 space-y-1", dimmed && "opacity-80")}>
          <span className="sr-only">{t("Bateau", "Boat")} : </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary/80">
              {stay.reservationNumber}
            </span>
            {duplicateOf && (
              <Badge tone="amber" icon={Copy}>
                {t("Doublon ?", "Duplicate?")}
              </Badge>
            )}
          </div>
          <h3 className="break-words font-semibold text-primary">{stay.boatName}</h3>
          {boatDetails && <p className="text-xs text-muted-foreground">{boatDetails}</p>}
          <p className="text-xs text-muted-foreground">{dimensions}</p>
        </div>

        {/* Owner and contact */}
        <div className={cn("min-w-0 space-y-1", dimmed && "opacity-80")}>
          <span className="sr-only">{t("Propriétaire", "Owner")} : </span>
          <p className="break-words font-medium">{stay.ownerFullName}</p>
          {stay.nationality && stay.nationality !== "—" && (
            <p className="text-xs text-muted-foreground">{stay.nationality}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {phoneLink ? (
              <a
                href={phoneLink}
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline"
              >
                <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                {stay.ownerPhone}
              </a>
            ) : (
              <span>{stay.ownerPhone}</span>
            )}
            {whatsappLink && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-green-700 underline-offset-2 hover:underline"
              >
                <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
                WhatsApp
              </a>
            )}
          </div>
          {mailLink ? (
            <a
              href={mailLink}
              className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
            >
              <Mail className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="break-all">{stay.ownerEmail}</span>
            </a>
          ) : (
            <p className="text-xs text-muted-foreground">{stay.ownerEmail}</p>
          )}
        </div>

        {/* Stay */}
        <div className={cn("min-w-0 space-y-1.5", dimmed && "opacity-80")}>
          <span className="sr-only">{t("Séjour", "Stay")} : </span>
          <p className="flex items-start gap-1.5 text-sm font-medium">
            <CalendarRange
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span>
              <span className="whitespace-nowrap">{formatDay(stay.arrivalDate, locale)} →</span>{" "}
              <span className="whitespace-nowrap">{formatDay(stay.departureDate, locale)}</span>
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {nights !== null && nights > 0 && (
              <span className="text-muted-foreground">
                {nights === 1 ? t("1 nuit", "1 night") : t(`${nights} nuits`, `${nights} nights`)}
              </span>
            )}
            {state !== "cancelled" && <TimingBadge timing={timing} />}
            {stay.status && stay.status !== "expected" && statusBadge(stay.status)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {received && (
              <span>
                {t(
                  `Reçue le ${received.date} à ${received.time}`,
                  `Received ${received.date} at ${received.time}`,
                )}
              </span>
            )}
            {isNew && (
              <Badge tone="sky" icon={Sparkles}>
                {t("Nouveau", "New")}
              </Badge>
            )}
          </div>
        </div>

        {/* Deposit */}
        <div className={cn("text-sm font-semibold", dimmed && "opacity-80")}>
          <span className="text-xs font-normal text-muted-foreground xl:sr-only">
            {t("Acompte : ", "Deposit: ")}
          </span>
          {stay.depositAmount != null ? `${stay.depositAmount} ${stay.depositCurrency}` : "—"}
        </div>

        {/* Follow-up */}
        <FollowUpCell stay={stay} state={state} saving={saving} onAction={onAction} />
      </div>

      {(stay.specialRequirements || duplicateOf) && (
        <div className="space-y-1.5 border-t border-border/70 bg-background/60 px-4 py-3 text-xs">
          {stay.specialRequirements && (
            <p className="whitespace-pre-line break-words">
              <span className="font-semibold">
                {t("Demandes particulières :", "Special requests:")}
              </span>{" "}
              {stay.specialRequirements}
            </p>
          )}
          {duplicateOf && (
            <p className="flex items-start gap-1.5 text-amber-900">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t(
                  `Doublon possible avec ${duplicateOf.join(", ")} (même email ou même bateau, mêmes dates). Si c'est la même demande, gardez-en une seule et marquez le reste comme annulé.`,
                  `Possible duplicate of ${duplicateOf.join(", ")} (same email or boat, same dates). If it is the same request, keep only one and mark the rest as cancelled.`,
                )}
              </span>
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function FollowUpCell({
  stay,
  state,
  saving,
  onAction,
}: {
  stay: BoatStay;
  state: FollowUpState;
  saving: boolean;
  onAction: (action: BoatStayFollowUpAction) => void;
}) {
  const { t } = useI18n();
  const handled = tunisDateTime(stay.handledAt);
  const cancelled = tunisDateTime(stay.cancelledAt);
  const reference = <span className="sr-only"> – {stay.reservationNumber}</span>;

  return (
    <div className="space-y-2 md:col-span-2 xl:col-span-1">
      <span className="sr-only">{t("Suivi", "Follow-up")} : </span>
      {/* No badge for "à traiter": the group title already says it. */}
      {state === "handled" && (
        <Badge
          tone="green"
          icon={CircleCheck}
          title={
            handled
              ? t(`${handled.date} à ${handled.time}`, `${handled.date} at ${handled.time}`)
              : undefined
          }
        >
          {handled
            ? t(`Traitée le ${handled.date}`, `Handled on ${handled.date}`)
            : t("Traitée", "Handled")}
        </Badge>
      )}
      {state === "cancelled" && (
        <Badge
          tone="red"
          icon={Ban}
          title={
            cancelled
              ? t(`${cancelled.date} à ${cancelled.time}`, `${cancelled.date} at ${cancelled.time}`)
              : undefined
          }
        >
          {cancelled
            ? t(`Annulée le ${cancelled.date}`, `Cancelled on ${cancelled.date}`)
            : t("Annulée", "Cancelled")}
        </Badge>
      )}
      <div className="flex flex-wrap gap-2">
        {state === "to_handle" && (
          <>
            <ActionButton primary icon={Check} saving={saving} onClick={() => onAction("handled")}>
              {t("Marquer traitée", "Mark handled")}
              {reference}
            </ActionButton>
            <ActionButton
              icon={Ban}
              saving={saving}
              onClick={() => onAction("cancelled")}
              title={t("Doublon ou client qui a renoncé", "Duplicate, or the client gave up")}
            >
              {t("Marquer annulée", "Mark cancelled")}
              {reference}
            </ActionButton>
          </>
        )}
        {state === "handled" && (
          <>
            <ActionButton icon={RotateCcw} saving={saving} onClick={() => onAction("to_handle")}>
              {t("Remettre à traiter", "Back to “To handle”")}
              {reference}
            </ActionButton>
            <ActionButton
              icon={Ban}
              saving={saving}
              onClick={() => onAction("cancelled")}
              title={t("Doublon ou client qui a renoncé", "Duplicate, or the client gave up")}
            >
              {t("Marquer annulée", "Mark cancelled")}
              {reference}
            </ActionButton>
          </>
        )}
        {state === "cancelled" && (
          <ActionButton icon={Undo2} saving={saving} onClick={() => onAction("restored")}>
            {t("Rétablir", "Restore")}
            {reference}
          </ActionButton>
        )}
      </div>
    </div>
  );
}

function ActionButton({
  primary = false,
  icon: Icon,
  saving,
  onClick,
  title,
  children,
}: {
  primary?: boolean;
  icon: LucideIcon;
  saving: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      title={title}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold shadow-sm transition disabled:cursor-wait disabled:opacity-60",
        primary
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-border bg-background text-foreground hover:border-accent hover:bg-accent/10",
      )}
    >
      {saving ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <Icon className="size-3.5" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}
