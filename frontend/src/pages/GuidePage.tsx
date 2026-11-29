/* Farming Guide: one place for crop pages, disease library, tips, weather and the farming calendar.
   Everything here comes from cited sources and works offline after it was opened once. */
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CloudSun, Lightbulb, ScanLine, Sprout, type LucideIcon } from "lucide-react";
import { Link } from "react-router";

import { PageShell } from "../components/PageShell";
import { ErrorBanner, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api, type CropSummary } from "../lib/api";

function CropCard({ crop }: { crop: CropSummary }) {
  const { t } = useI18n();
  const pending = crop.status === "pending";
  return (
    <Link to={`/crops/${crop.id}`} className="flex h-full flex-col gap-1 rounded-2xl bg-white p-4 shadow-sm transition hover:ring-4 hover:ring-brand-200" data-testid={`guide-crop-${crop.id}`}>
      <span className="flex items-center gap-2">
        <Sprout className="h-5 w-5 text-brand-700" aria-hidden="true" />
        <span className="text-lg font-bold text-gray-900">{crop.name.en}</span>
        <span lang="ur" dir="rtl" className="urdu font-semibold text-gray-700">{crop.name.ur}</span>
      </span>
      <span className="text-xs text-gray-600">{crop.season.en}</span>
      <span className={`mt-auto w-fit rounded-full px-2.5 py-0.5 text-xs font-bold ${pending ? "bg-amber-100 text-amber-900" : crop.scanner_supported ? "bg-brand-100 text-brand-800" : "bg-gray-100 text-gray-700"}`}>
        {pending ? t("field.pending") : crop.scanner_supported ? t("crops.scannerYes") : t("crops.scannerNo")}
      </span>
    </Link>
  );
}

const LINKS: { to: string; key: string; body: string; icon: LucideIcon }[] = [
  { to: "/calendar", key: "nav.calendar", body: "guide.calendarBody", icon: CalendarDays },
  { to: "/tips", key: "nav.tips", body: "guide.tipsBody", icon: Lightbulb },
  { to: "/library", key: "nav.library", body: "guide.libraryBody", icon: BookOpen },
  { to: "/weather", key: "nav.weather", body: "guide.weatherBody", icon: CloudSun },
  { to: "/live", key: "nav.scan", body: "guide.scanBody", icon: ScanLine },
];

export function GuidePage() {
  const { t } = useI18n();
  const crops = useQuery({ queryKey: ["crops"], queryFn: api.crops, staleTime: Infinity });
  const gb = new Set(crops.data?.meta.gb_crops ?? []);
  const local = (crops.data?.items ?? []).filter((c) => gb.has(c.id));
  const other = (crops.data?.items ?? []).filter((c) => !gb.has(c.id));
  return (
    <PageShell title={t("guide.title")} lead={t("guide.lead")}>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="guide-links">
        {LINKS.map(({ to, key, body, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex h-full items-start gap-3 rounded-2xl bg-white p-4 shadow-sm transition hover:ring-4 hover:ring-brand-200">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white" aria-hidden="true">
                <Icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-bold text-gray-900">{t(key)}</span>
                <span className="block text-sm text-gray-600">{t(body)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {crops.isPending && <Skeleton className="h-64 w-full" />}
      {crops.isError && <ErrorBanner error={crops.error} onRetry={() => crops.refetch()} />}
      {crops.data && (
        <>
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900">{t("guide.gbCrops")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="guide-gb-crops">
              {local.map((c) => (
                <li key={c.id}>
                  <CropCard crop={c} />
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900">{t("guide.otherCrops")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {other.map((c) => (
                <li key={c.id}>
                  <CropCard crop={c} />
                </li>
              ))}
            </ul>
          </section>
          <p className="text-sm text-gray-700">{t("guide.offlineNote")}</p>
        </>
      )}
    </PageShell>
  );
}
