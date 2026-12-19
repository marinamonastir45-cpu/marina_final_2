import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "@/components/admin/admin-layout";
import { PortReservationsBoard } from "@/components/admin/PortReservationsBoard";
import { headT } from "@/lib/i18n/head";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { listBoatStays, setBoatStayFollowUp, type BoatStay } from "@/lib/services/boatStayService";

export const Route = createFileRoute("/admin/port-reservations")({
  head: () => ({
    meta: [
      {
        title: headT(
          "Réservations Port - Marina Cap Monastir",
          "Port bookings - Marina Cap Monastir",
        ),
      },
    ],
  }),
  loader: async () => {
    // One "now" for the server render and the browser, so dates and badges are the same.
    const now = new Date().toISOString();
    try {
      const stays = await listBoatStays();
      return { stays, error: null as string | null, now };
    } catch (err) {
      return {
        stays: [] as BoatStay[],
        error: err instanceof Error ? err.message : "Erreur de chargement",
        now,
      };
    }
  },
  component: AdminPortReservationsPage,
});

function AdminPortReservationsPage() {
  const { t } = useI18n();
  const { stays, error, now } = Route.useLoaderData();

  return (
    <AdminLayout title={t("Réservations Port", "Port bookings")}>
      <PortReservationsBoard
        initialStays={stays}
        error={error}
        now={now}
        onChangeFollowUp={setBoatStayFollowUp}
      />
    </AdminLayout>
  );
}
