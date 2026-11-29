import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bot,
  CloudSun,
  FlaskConical,
  History,
  Languages,
  Lightbulb,
  Microscope,
  Sprout,
  Tractor,
  TriangleAlert,
  Upload,
  UserRound,
  Video,
  Wheat,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { WeatherCard } from "../components/WeatherCard";
import { TipCard } from "./TipsPage";

import { Hero } from "../components/Hero";
import { HowItWorksCard, RecentStatsCard } from "../components/InfoCards";
import { Card, ErrorBanner, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { asNumber, formatDate, percent } from "../lib/format";
import { useDistrict } from "../state/district";
import { useFarm } from "../state/farm";
import { LeafMark } from "../components/Logo";
import { ACTIVITY_ICONS } from "./FarmPage";

export function KeyFacts() {
  const { t } = useI18n();
  const model = useQuery({ queryKey: ["model"], queryFn: api.model, staleTime: Infinity });
  if (model.isPending) return <Skeleton className="h-28 w-full" />;
  if (model.isError) return <ErrorBanner error={model.error} onRetry={() => model.refetch()} />;
  if (!model.data.model_loaded) return <ErrorBanner error={{}} />;
  const metrics = model.data.model_card.metrics ?? {};
  const facts = [
    { label: t("home.testAccuracy"), value: percent(asNumber(metrics.test_accuracy)) },
    ...(asNumber(metrics.field_test_accuracy) !== null
      ? [{ label: t("home.fieldAccuracy"), value: percent(asNumber(metrics.field_test_accuracy)) }]
      : [{ label: t("home.macroF1"), value: asNumber(metrics.test_macro_f1)?.toFixed(3) ?? "—" }]),
    { label: t("home.classes"), value: String(model.data.classes.length) },
    { label: t("home.testImages"), value: asNumber(metrics.test_n)?.toLocaleString("en") ?? "—" },
  ];
  return (
    <div data-testid="key-facts">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="rounded-xl bg-brand-50 p-4">
            <dt className="text-sm text-gray-600">{fact.label}</dt>
            <dd className="mt-1 text-2xl font-bold text-brand-800 latin">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-gray-600">{t("home.measuredOn")}</p>
      <p className="mt-1 text-sm font-semibold text-amber-800">{t("home.fieldWarning")}</p>
    </div>
  );
}

function Tile({ to, icon, title, titleUr, body, testId, onClick }: { to?: string; icon: ReactNode; title: string; titleUr: string; body: string; testId: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-md" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className="block text-lg font-bold text-gray-900">{title}</span>
        <span lang="ur" dir="rtl" className="urdu block text-base font-semibold text-gray-700">{titleUr}</span>
        <span className="mt-0.5 block text-sm text-gray-600">{body}</span>
      </span>
    </>
  );
  const className = "flex min-h-[7rem] w-full items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_10px_30px_-12px_rgba(6,39,22,0.35)] transition hover:ring-4 hover:ring-brand-200 focus-visible:ring-4";
  return to ? (
    <Link to={to} className={className} data-testid={testId}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className} data-testid={testId}>
      {content}
    </button>
  );
}

/** Recent activity: the latest saved scans, the latest farm records and the weather alerts. */
function RecentActivity() {
  const { t, lang } = useI18n();
  const { district } = useDistrict();
  const farm = useFarm();
  const scans = useQuery({ queryKey: ["scans", "recent"], queryFn: () => api.scans({ page: 1, page_size: 3 }) });
  const place = district || "Gilgit";
  const weather = useQuery({ queryKey: ["weather", place], queryFn: () => api.weather({ district: place }), staleTime: 15 * 60_000, retry: false });
  const alerts = (weather.data?.advisories ?? []).filter((a) => !a.en.startsWith("No rain"));
  const fieldName = (id: string) => farm.fields.find((f) => f.id === id)?.data.name ?? "";
  return (
    <section className="grid gap-4 lg:grid-cols-3" data-testid="recent-activity" aria-label={t("home.recent")}>
      <Card className="!p-5">
        <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900">
          <History className="h-5 w-5 text-brand-700" aria-hidden="true" />
          {t("home.recentScans")}
        </h3>
        {(scans.data?.items ?? []).length === 0 ? (
          <p className="text-sm text-gray-600">{t("home.noScans")}</p>
        ) : (
          <ul className="space-y-2">
            {scans.data?.items.map((scan) => (
              <li key={scan.id}>
                <Link to={`/history/${scan.id}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-brand-50">
                  <img src={scan.thumbnail_url} alt="" className="h-11 w-11 rounded-lg object-cover" loading="lazy" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-gray-900">{scan.disease}</span>
                    <span className="block text-xs text-gray-600">{scan.crop} · {formatDate(scan.created_at, lang)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="!p-5">
        <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900">
          <Tractor className="h-5 w-5 text-brand-700" aria-hidden="true" />
          {t("home.farmUpdates")}
        </h3>
        {farm.activities.length === 0 ? (
          <p className="text-sm text-gray-600">
            {t("home.noFarmUpdates")}{" "}
            <Link to="/farm" className="font-semibold text-brand-800 underline">
              {t("nav.farm")}
            </Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {farm.activities.slice(0, 3).map((a) => {
              const Icon = ACTIVITY_ICONS[a.data.type];
              return (
                <li key={a.id}>
                  <Link to={`/farm/fields/${a.data.fieldId}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-brand-50">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-brand-700" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-gray-900">{t(`farm.types.${a.data.type}`)} · {fieldName(a.data.fieldId)}</span>
                      <span className="block text-xs text-gray-600">{formatDate(a.data.date, lang)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card className="!p-5" data-testid="home-alerts">
        <h3 className="mb-2 flex items-center gap-2 font-bold text-gray-900">
          <TriangleAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
          {t("home.alerts")}
        </h3>
        {alerts.length === 0 ? (
          <p className="text-sm text-gray-600">{weather.data?.available ? t("home.noAlerts") : t("home.alertsNeedWeather")}</p>
        ) : (
          <ul className="space-y-1.5 text-sm text-amber-950">
            {alerts.map((note) => (
              <li key={note.en} className="rounded-lg bg-amber-50 px-3 py-2">
                {lang === "ur" ? note.ur : note.en}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function Welcome() {
  const { t, lang, setLang } = useI18n();
  const farm = useFarm();
  const name = farm.profile?.data.farmerName;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_10px_30px_-12px_rgba(6,39,22,0.35)] sm:p-5" data-testid="home-welcome">
      <LeafMark className="h-12 w-12" />
      <div className="min-w-0 flex-1">
        <p className="text-xl font-extrabold text-gray-900 sm:text-2xl">{name ? t("home.welcomeName", { name }) : t("home.welcome")}</p>
        <p className="text-sm text-gray-600">{t("home.welcomeLead")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-gray-300" role="group" aria-label={t("home.language")}>
          {(["en", "ur"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={`min-h-11 px-4 font-semibold ${lang === code ? "bg-brand-700 text-white" : "bg-white text-gray-800"} ${code === "ur" ? "urdu" : ""}`}
              data-testid={`welcome-lang-${code}`}
            >
              {code === "en" ? "English" : "اردو"}
            </button>
          ))}
        </div>
        <Link to="/farm" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-700 px-4 font-semibold text-brand-800 hover:bg-brand-50" data-testid="welcome-profile">
          <UserRound className="h-4 w-4" aria-hidden="true" />
          {name ? t("home.myProfile") : t("home.setProfile")}
        </Link>
      </div>
    </div>
  );
}

export function FarmerDashboard() {
  const { t, lang, setLang } = useI18n();
  const tips = useQuery({ queryKey: ["tips"], queryFn: api.tips, staleTime: Infinity });
  return (
    <section aria-labelledby="dashboard-title" className="space-y-4" data-testid="farmer-dashboard">
      <h2 id="dashboard-title" className="sr-only">{t("home.dashboard")}</h2>
      <Welcome />
      <div className="rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow-lg sm:p-6">
        <p className="text-2xl font-extrabold sm:text-3xl">{t("home.scanTitle")}</p>
        <p lang="ur" dir="rtl" className="urdu text-xl font-semibold">اپنے پودے کو اسکین کریں</p>
        <p className="mt-1 max-w-2xl text-white/90">{t("home.scanBody")}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/live" className="inline-flex min-h-[3.25rem] items-center gap-2 rounded-2xl bg-white px-6 py-3 text-lg font-bold text-brand-800 shadow hover:bg-brand-50" data-testid="home-live-cta">
            <Video className="h-6 w-6" aria-hidden="true" />
            {t("home.liveCta")}
          </Link>
          <Link to="/scanner" className="inline-flex min-h-[3.25rem] items-center gap-2 rounded-2xl border-2 border-white/70 px-6 py-3 text-lg font-bold text-white hover:bg-white/10" data-testid="home-cta">
            <Upload className="h-6 w-6" aria-hidden="true" />
            {t("home.uploadCta")}
          </Link>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <WeatherCard />
        <div className="grid gap-4 sm:grid-cols-2">
          <Tile to="/farm" testId="tile-farm" icon={<Tractor className="h-7 w-7" />} title={t("nav.farm")} titleUr="میرا فارم" body={t("home.farmBody")} />
          <Tile to="/weather" testId="tile-weather" icon={<CloudSun className="h-7 w-7" />} title={t("weather.pageTitle")} titleUr="موسم کی پیش گوئی" body={t("home.weatherBody")} />
          <Tile to="/assistant" testId="tile-assistant" icon={<Bot className="h-7 w-7" />} title={t("assistant.title")} titleUr="زرعی اے آئی اسسٹنٹ" body={t("home.assistantBody")} />
          <Tile to="/crops" testId="tile-crops" icon={<Wheat className="h-7 w-7" />} title={t("crops.title")} titleUr="فصلوں کی معلومات" body={t("home.cropsBody")} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile to="/history" testId="tile-history" icon={<History className="h-7 w-7" />} title={t("nav.history")} titleUr="میری اسکین ہسٹری" body={t("home.historyBody")} />
        <Tile to="/tips" testId="tile-tips" icon={<Lightbulb className="h-7 w-7" />} title={t("tips.title")} titleUr="کاشتکاری کے مشورے" body={t("home.tipsBody")} />
        <Tile to="/library" testId="tile-library" icon={<Sprout className="h-7 w-7" />} title={t("nav.library")} titleUr="بیماریوں کی لائبریری" body={t("home.libraryBody")} />
        <Tile
          testId="tile-language"
          icon={<Languages className="h-7 w-7" />}
          title={t("home.language")}
          titleUr="زبان کی ترتیبات"
          body={lang === "ur" ? "Switch to English" : "اردو میں تبدیل کریں"}
          onClick={() => setLang(lang === "ur" ? "en" : "ur")}
        />
      </div>
      <RecentActivity />
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
          {t("home.tipOfDay")}
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {(tips.data?.items ?? []).slice(0, 2).map((tip) => (
            <TipCard key={tip.id} tip={tip} />
          ))}
        </div>
        <Link to="/tips" className="inline-flex items-center gap-1 font-semibold text-brand-800 underline">
          {t("home.allTips")}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function HomePage() {
  const { t } = useI18n();
  return (
    <div className="page-backdrop">
      <Hero compact />
      <div className="mx-auto max-w-[1480px] space-y-5 px-4 pb-6 lg:px-6">
        <FarmerDashboard />
        <Card>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">{t("home.title")}</h2>
              <p className="mt-3 text-lg text-gray-700">{t("home.lead")}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  to="/field-intelligence"
                  className="inline-flex items-center gap-2 rounded-xl border border-brand-700 px-5 py-3 font-semibold text-brand-800 hover:bg-brand-50"
                >
                  <FlaskConical className="h-5 w-5" aria-hidden="true" />
                  {t("nav.field")}
                </Link>
              </div>
            </div>
            <div>
              <h3 className="mb-3 flex items-center gap-2 font-bold text-gray-900">
                <Microscope className="h-5 w-5 text-brand-700" aria-hidden="true" />
                {t("home.keyFacts")}
              </h3>
              <KeyFacts />
            </div>
          </div>
        </Card>
        <div className="grid gap-5 lg:grid-cols-2">
          <HowItWorksCard />
          <RecentStatsCard />
        </div>
        <p className="flex items-center justify-center gap-2 text-center text-sm text-gray-700">
          <Sprout className="h-4 w-4 text-brand-700" aria-hidden="true" />
          {t("result.disclaimer")}
        </p>
      </div>
    </div>
  );
}
