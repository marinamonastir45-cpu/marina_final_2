import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { AdminButton } from "@/components/admin/AdminButton";
import { AdminLayout } from "@/components/admin/admin-layout";
import { PortContentAdmin } from "@/components/admin/PortContentEditor";
import type { CapitainerieContacts, PortContentOverrides } from "@/data/portContent";
import { headT } from "@/lib/i18n/head";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { tr } from "@/lib/i18n/locale";
import {
  getCapitainerieContactsForAdmin,
  listPortContentForAdmin,
  savePortContentChanges,
  updateCapitainerieContacts,
} from "@/lib/services/portContentService";

function errorMessage(reason: unknown) {
  return reason instanceof Error
    ? reason.message
    : tr("Erreur Supabase inconnue.", "Unknown Supabase error.");
}

export const Route = createFileRoute("/admin/port-contenu")({
  loader: async () => {
    const [texts, contacts] = await Promise.allSettled([
      listPortContentForAdmin(),
      getCapitainerieContactsForAdmin(),
    ]);
    const failure = [texts, contacts].find((result) => result.status === "rejected");
    return {
      overrides: texts.status === "fulfilled" ? texts.value : ({} as PortContentOverrides),
      contacts:
        contacts.status === "fulfilled" ? contacts.value : (null as CapitainerieContacts | null),
      error: failure && failure.status === "rejected" ? errorMessage(failure.reason) : null,
    };
  },
  head: () => ({
    meta: [
      {
        title: headT("Contenu Port - Marina Cap Monastir", "Marina content - Marina Cap Monastir"),
      },
    ],
  }),
  component: AdminPortContenuPage,
});

function AdminPortContenuPage() {
  const loaderData = Route.useLoaderData();
  const router = useRouter();
  const { t } = useI18n();
  const blocked = Boolean(loaderData.error);

  return (
    <AdminLayout
      title={t("Contenu du port", "Marina content")}
      description={t(
        "Modifiez les textes du port affichés sur l'accueil, sur la page Port de plaisance et sur la page Formalités, et les coordonnées de la capitainerie. Tant que rien n'est modifié, le site garde ses textes actuels.",
        "Edit the marina texts shown on the homepage, on the Marina page and on the Formalities page, and the harbour office contact details. As long as nothing is changed, the website keeps its current texts.",
      )}
    >
      {loaderData.error && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive shadow-sm">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="flex-1 font-semibold">{loaderData.error}</span>
          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => void router.invalidate()}
            icon={<RefreshCw className="size-3.5" />}
          >
            {t("Réessayer", "Try again")}
          </AdminButton>
        </div>
      )}

      {/* After "Try again" succeeds, the editor starts over from the data just loaded. */}
      <PortContentAdmin
        key={blocked ? "blocked" : "ready"}
        initialOverrides={loaderData.overrides}
        initialContacts={loaderData.contacts}
        disabled={blocked}
        onSaveTexts={savePortContentChanges}
        onSaveContacts={updateCapitainerieContacts}
      />
    </AdminLayout>
  );
}
