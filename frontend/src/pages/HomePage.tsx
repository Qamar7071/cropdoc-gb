/* Home: one clear job first (scan a leaf), then everything else in a calm order.

   1. Hero: greeting, language, the two ways to scan, and a picture of what scanning looks like.
   2. Explore: three photo cards for the big features, then one even grid of shortcuts.
   3. Today: weather (with its farming notes) next to the farmer's own recent activity.
   4. Know the signs and farming tips (sourced content from the API).
   5. A dark "built on open research" band with the measured model numbers (never estimated). */
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  CalendarDays,
  Camera,
  CloudSun,
  FlaskConical,
  History,
  Languages,
  Leaf,
  Lightbulb,
  Microscope,
  ScanLine,
  ScanSearch,
  ShieldCheck,
  Sprout,
  Store,
  Tractor,
  TriangleAlert,
  Upload,
  UserCheck,
  UserRound,
  Video,
  Wheat,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { WeatherCard } from "../components/WeatherCard";
import { TipCard } from "./TipsPage";

import { Card, CategoryBadge, ErrorBanner, Eyebrow, SectionHeader, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { asNumber, formatDate, percent } from "../lib/format";
import { PHOTOS } from "../lib/photos";
import { useFarm } from "../state/farm";
import { LanguagePicker } from "../components/LanguagePicker";
import { ACTIVITY_ICONS } from "../components/activityIcons";

/** Measured model numbers from /api/model (model_card.json). `tone="dark"` for the research band. */
export function KeyFacts({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { t } = useI18n();
  const model = useQuery({ queryKey: ["model"], queryFn: api.model, staleTime: Infinity });
  const dark = tone === "dark";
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
          <div key={fact.label} className={`flex flex-col justify-between rounded-2xl p-4 ${dark ? "bg-white/[0.07] ring-1 ring-white/15" : "border border-line bg-gray-50/70"}`}>
            <dt className={`text-xs leading-snug font-semibold ${dark ? "text-white/70" : "text-gray-500"}`}>{fact.label}</dt>
            <dd className={`mt-2 font-display text-[28px] leading-none font-extrabold tracking-tight latin sm:text-[32px] ${dark ? "text-white" : "text-gray-900"}`}>
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className={`mt-3 text-sm ${dark ? "text-white/70" : "text-gray-600"}`}>{t("home.measuredOn")}</p>
      <p
        className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${dark ? "bg-apricot-500/15 text-apricot-200 ring-1 ring-apricot-400/30" : "bg-apricot-50 text-apricot-700"}`}
      >
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {t("home.fieldWarning")}
      </p>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ hero

/** Greeting row inside the hero: who is farming, the language, and the farm profile. */
function Welcome() {
  const { t } = useI18n();
  const farm = useFarm();
  const name = farm.profile?.data.farmerName;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between" data-testid="home-welcome">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-md" aria-hidden="true">
          <UserRound className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-white sm:text-xl">{name ? t("home.welcomeName", { name }) : t("home.welcome")}</h1>
          <p className="line-clamp-2 text-sm text-white/75">{t("home.welcomeLead")}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <LanguagePicker tone="glass" />
        <Link
          to="/farm"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur-md transition-colors hover:bg-white/20"
          data-testid="welcome-profile"
        >
          <Tractor className="h-4 w-4 text-brand-300" aria-hidden="true" />
          {name ? t("home.myProfile") : t("home.setProfile")}
        </Link>
      </div>
    </div>
  );
}

/** What a scan looks like: a real example leaf (PlantVillage test photo) in a scanner frame, plus the three steps.
    No result or confidence is drawn on it: the picture shows the process, never an invented outcome. */
function ScanPreview() {
  const { t } = useI18n();
  const steps = [
    { icon: Camera, text: t("how.step1") },
    { icon: ScanSearch, text: t("how.step2") },
    { icon: BadgeCheck, text: t("how.step3") },
  ];
  return (
    <div className="rounded-[28px] bg-white/10 p-3 ring-1 ring-white/20 backdrop-blur-xl">
      <div className="relative overflow-hidden rounded-[20px] bg-brand-950">
        <img src="/examples/early-blight.jpg" alt="" className="aspect-[4/3] w-full object-cover opacity-95" loading="eager" decoding="async" />
        {/* scanner frame: four corners and a sweeping line */}
        <div className="pointer-events-none absolute inset-6" aria-hidden="true">
          <span className="absolute start-0 top-0 h-8 w-8 rounded-ss-xl border-s-[3px] border-t-[3px] border-white" />
          <span className="absolute end-0 top-0 h-8 w-8 rounded-se-xl border-e-[3px] border-t-[3px] border-white" />
          <span className="absolute start-0 bottom-0 h-8 w-8 rounded-es-xl border-s-[3px] border-b-[3px] border-white" />
          <span className="absolute end-0 bottom-0 h-8 w-8 rounded-ee-xl border-e-[3px] border-b-[3px] border-white" />
          <span className="animate-live-sweep absolute inset-x-2 h-0.5 rounded-full bg-gradient-to-r from-transparent via-brand-300 to-transparent shadow-[0_0_18px_4px_rgba(99,197,142,0.55)]" />
        </div>
        <span className="absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
          <ScanLine className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
          {t("home.previewCaption")}
        </span>
      </div>
      <ol className="mt-3 space-y-1 px-1 pb-1" aria-label={t("how.steps")}>
        {steps.map(({ icon: Icon, text }, index) => (
          <li key={text} className="flex items-center gap-3 rounded-2xl px-2 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-800 shadow-sm" aria-hidden="true">
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <span className="text-[14px] leading-snug text-white/90">
              <span className="me-1.5 font-bold text-brand-300 latin">0{index + 1}</span>
              {text}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The main call to action over a real Gilgit-Baltistan field photograph. */
function ScanHero() {
  const { t, lang } = useI18n();
  return (
    <section className="relative isolate overflow-hidden rounded-[32px] bg-brand-950 text-white shadow-lift" aria-labelledby="scan-hero-title">
      <img src={PHOTOS.terraces.src} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" fetchPriority="high" decoding="async" />
      <div className="photo-fade-side absolute inset-0 -z-10" aria-hidden="true" />
      <div className="contour absolute inset-0 -z-10 opacity-70" aria-hidden="true" />
      <div className="px-5 pt-5 pb-8 sm:px-10 sm:pt-8 sm:pb-12">
        <Welcome />
        <div className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
          <div className="max-w-2xl">
            <Eyebrow tone="light">
              <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
              {t("home.heroEyebrow")}
            </Eyebrow>
            <h2
              id="scan-hero-title"
              className={`mt-4 font-extrabold text-balance ${lang === "en" ? "text-[44px] leading-[1.02] tracking-[-0.03em] sm:text-6xl xl:text-7xl" : "text-4xl leading-[1.9] sm:text-5xl xl:text-6xl"}`}
            >
              {t("home.scanTitle")}
            </h2>
            {lang === "en" && (
              <p lang="ur" dir="rtl" className="urdu mt-2 text-2xl font-semibold text-brand-200 sm:text-3xl">
                اپنے پودے کو اسکین کریں
              </p>
            )}
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">{t("home.scanBody")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/live"
                className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-apricot-500 px-7 text-base font-bold text-white shadow-[0_14px_34px_-12px_rgba(224,123,44,0.9)] transition-all hover:-translate-y-0.5 hover:bg-apricot-600 active:translate-y-0 sm:text-lg"
                data-testid="home-live-cta"
              >
                <Video className="h-5 w-5" aria-hidden="true" />
                {t("home.liveCta")}
              </Link>
              <Link
                to="/scanner"
                className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-white px-7 text-base font-bold text-brand-900 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-brand-50 active:translate-y-0 sm:text-lg"
                data-testid="home-cta"
              >
                <Upload className="h-5 w-5" aria-hidden="true" />
                {t("home.uploadCta")}
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-2 text-sm font-medium text-white/85">
              {[
                { icon: Languages, text: t("home.trustLanguages") },
                { icon: ShieldCheck, text: t("home.trustPrivate") },
                { icon: Leaf, text: t("home.trustCrops") },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15 backdrop-blur-md">
                  <Icon className="h-4 w-4 text-brand-300" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="hidden md:block">
            <ScanPreview />
          </div>
        </div>
      </div>
      <p className="absolute end-4 bottom-2 hidden text-[10px] text-white/50 sm:block">{PHOTOS.terraces.title}</p>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ explore

/** Large feature card with a real photograph (no data shown: only where the link goes). */
function PhotoCard({
  to,
  image,
  eyebrow,
  title,
  titleUr,
  body,
  testId,
  icon,
  className = "",
}: {
  to: string;
  image: string;
  eyebrow: string;
  title: string;
  titleUr: string;
  body: string;
  testId: string;
  icon: ReactNode;
  className?: string;
}) {
  const { lang } = useI18n();
  return (
    <Link
      to={to}
      className={`group relative isolate flex min-h-[15rem] flex-col justify-end overflow-hidden rounded-[28px] bg-brand-950 p-6 text-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift ${className}`}
      data-testid={testId}
    >
      <img src={image} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]" />
      <div className="photo-fade-bottom absolute inset-0 -z-10" aria-hidden="true" />
      <span className="mb-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-[11px] font-bold tracking-wide uppercase ring-1 ring-white/20 backdrop-blur-md [&_svg]:h-3.5 [&_svg]:w-3.5">
        {icon}
        {eyebrow}
      </span>
      <span className="font-display text-2xl font-bold tracking-tight">{title}</span>
      {lang === "en" && (
        <span lang="ur" dir="rtl" className="urdu text-base font-semibold text-white/85">
          {titleUr}
        </span>
      )}
      <span className="mt-2 flex items-end justify-between gap-3 text-sm text-white/85">
        <span className="max-w-xs">{body}</span>
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand-800 shadow-sm transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
          aria-hidden="true"
        >
          <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </span>
      </span>
    </Link>
  );
}

/** Shortcut: icon, title, Urdu title (English mode) and one line of help. Equal height in a grid. */
function Tile({
  to,
  icon,
  title,
  titleUr,
  body,
  testId,
  onClick,
}: {
  to?: string;
  icon: ReactNode;
  title: string;
  titleUr: string;
  body: string;
  testId: string;
  onClick?: () => void;
}) {
  const { lang } = useI18n();
  const content = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors duration-200 group-hover:bg-brand-700 group-hover:text-white group-hover:ring-brand-700 [&_svg]:h-5 [&_svg]:w-5"
          aria-hidden="true"
        >
          {icon}
        </span>
        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-gray-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-600 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
      </span>
      <span className="mt-4 block text-start">
        <span className="block font-display text-[15px] leading-tight font-bold text-gray-900">{title}</span>
        {lang === "en" && (
          <span lang="ur" dir="rtl" className="urdu mt-0.5 block text-end text-[13px] font-semibold text-gray-500">
            {titleUr}
          </span>
        )}
        <span className="mt-1 block text-[13px] leading-snug text-gray-600">{body}</span>
      </span>
    </>
  );
  const className =
    "group flex h-full w-full flex-col rounded-3xl border border-line bg-white p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift sm:p-5";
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

function Explore() {
  const { t, lang, setLang } = useI18n();
  return (
    <section aria-labelledby="explore-title" className="space-y-4">
      <SectionHeader id="explore-title" title={t("home.exploreTitle")} lead={t("home.exploreLead")} />
      {/* phones: a row you swipe through; tablets and up: a bento grid */}
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-12">
        <PhotoCard
          to="/assistant"
          testId="tile-assistant"
          image={PHOTOS.sowing.src}
          icon={<Bot />}
          eyebrow={t("nav.assistantShort")}
          title={t("assistant.title")}
          titleUr="زرعی اے آئی اسسٹنٹ"
          body={t("home.assistantBody")}
          className="w-[84%] shrink-0 snap-start md:col-span-2 md:w-auto lg:col-span-6 lg:row-span-2 lg:min-h-[26rem]"
        />
        <PhotoCard
          to="/farm"
          testId="tile-farm"
          image={PHOTOS.potato.src}
          icon={<Tractor />}
          eyebrow={t("nav.farm")}
          title={t("nav.farm")}
          titleUr="میرا فارم"
          body={t("home.farmBody")}
          className="w-[84%] shrink-0 snap-start md:w-auto lg:col-span-6"
        />
        <PhotoCard
          to="/guide"
          testId="tile-crops"
          image={PHOTOS.wheat.src}
          icon={<Wheat />}
          eyebrow={t("nav.guide")}
          title={t("guide.title")}
          titleUr="کاشتکاری کی رہنمائی"
          body={t("home.cropsBody")}
          className="w-[84%] shrink-0 snap-start md:w-auto lg:col-span-6"
        />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile to="/weather" testId="tile-weather" icon={<CloudSun />} title={t("weather.pageTitle")} titleUr="موسم کی پیش گوئی" body={t("home.weatherBody")} />
        <Tile to="/history" testId="tile-history" icon={<History />} title={t("nav.history")} titleUr="میری اسکین ہسٹری" body={t("home.historyBody")} />
        <Tile to="/library" testId="tile-library" icon={<Sprout />} title={t("nav.library")} titleUr="بیماریوں کی لائبریری" body={t("home.libraryBody")} />
        <Tile to="/tips" testId="tile-tips" icon={<Lightbulb />} title={t("tips.title")} titleUr="کاشتکاری کے مشورے" body={t("home.tipsBody")} />
        <Tile to="/calendar" testId="tile-calendar" icon={<CalendarDays />} title={t("nav.calendar")} titleUr="زرعی کیلنڈر" body={t("home.calendarBody")} />
        <Tile to="/market" testId="tile-market" icon={<Store />} title={t("nav.market")} titleUr="منڈی کے نرخ" body={t("home.marketBody")} />
        <Tile to="/experts" testId="tile-experts" icon={<UserCheck />} title={t("nav.experts")} titleUr="ماہرین سے مدد" body={t("home.expertsBody")} />
        <Tile
          testId="tile-language"
          icon={<Languages />}
          title={t("home.language")}
          titleUr="زبان کی ترتیبات"
          body={lang === "ur" ? "Switch to English" : "اردو میں تبدیل کریں"}
          onClick={() => setLang(lang === "ur" ? "en" : "ur")}
        />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ today

/** The farmer's own latest scans and farm records in one card; one friendly empty state when there are none. */
function RecentActivity() {
  const { t, lang } = useI18n();
  const farm = useFarm();
  const scans = useQuery({ queryKey: ["scans", "recent"], queryFn: () => api.scans({ page: 1, page_size: 3 }) });
  const scanItems = scans.data?.items ?? [];
  const activities = farm.activities.slice(0, 3);
  const fieldName = (id: string) => farm.fields.find((f) => f.id === id)?.data.name ?? "";
  const empty = !scans.isPending && scanItems.length === 0 && activities.length === 0;
  return (
    <Card className="flex flex-col !p-5 sm:!p-6" data-testid="recent-activity" aria-label={t("home.recent")}>
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100" aria-hidden="true">
          <History className="h-[18px] w-[18px]" />
        </span>
        <h2 className="flex-1 text-lg font-bold text-gray-900">{t("home.recent")}</h2>
      </div>
      {scans.isPending && <Skeleton className="h-40 w-full" />}
      {empty && (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-card ring-1 ring-line" aria-hidden="true">
            <Leaf className="h-7 w-7" />
          </span>
          <p className="mt-4 max-w-xs text-sm text-gray-600">{t("home.activityEmpty")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/scanner" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800">
              <ScanLine className="h-4 w-4" aria-hidden="true" />
              {t("shell.scanCta")}
            </Link>
            <Link to="/farm" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-gray-800 hover:border-brand-300">
              <Tractor className="h-4 w-4 text-brand-600" aria-hidden="true" />
              {t("home.setProfile")}
            </Link>
          </div>
        </div>
      )}
      {!scans.isPending && !empty && (
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-[0.08em] text-gray-500 uppercase">{t("home.recentScans")}</h3>
            {scanItems.length === 0 ? (
              <p className="rounded-xl bg-gray-50 px-3 py-3 text-sm text-gray-600">
                {t("home.noScans")}{" "}
                <Link to="/scanner" className="font-semibold text-brand-700 hover:underline">
                  {t("shell.scanCta")}
                </Link>
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {scanItems.map((scan) => (
                  <li key={scan.id}>
                    <Link to={`/history/${scan.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-gray-50">
                      <img src={scan.thumbnail_url} alt="" className="h-12 w-12 rounded-xl object-cover ring-1 ring-line" loading="lazy" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-900">{scan.disease}</span>
                        <span className="block text-xs text-gray-600">
                          {scan.crop} · {formatDate(scan.created_at, lang)}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-gray-300 rtl:rotate-180" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-[0.08em] text-gray-500 uppercase">{t("home.farmUpdates")}</h3>
            {activities.length === 0 ? (
              <p className="rounded-xl bg-gray-50 px-3 py-3 text-sm text-gray-600">
                {t("home.noFarmUpdates")}{" "}
                <Link to="/farm" className="font-semibold text-brand-800 underline">
                  {t("nav.farm")}
                </Link>
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {activities.map((a) => {
                  const Icon = ACTIVITY_ICONS[a.data.type];
                  return (
                    <li key={a.id}>
                      <Link to={`/farm/fields/${a.data.fieldId}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-brand-50">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-700" aria-hidden="true">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-gray-900">
                            {t(`farm.types.${a.data.type}`)} · {fieldName(a.data.fieldId)}
                          </span>
                          <span className="block text-xs text-gray-600">{formatDate(a.data.date, lang)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------------------------ learn

/** "Know the signs": real leaf photos of diseases the scanner knows, for crops grown in Gilgit-Baltistan. */
const SPOTLIGHT = ["Potato___Late_blight", "Potato___Early_blight", "Corn_(maize)___Common_rust_", "Tomato___Late_blight", "Apple___Apple_scab"];

function DiseaseSpotlight() {
  const { t, crop } = useI18n();
  const list = useQuery({ queryKey: ["diseases", "", ""], queryFn: () => api.diseases({}), staleTime: Infinity });
  const items = SPOTLIGHT.map((id) => list.data?.items.find((item) => item.id === id)).filter((item) => item !== undefined);
  // nothing to show (error, or a server without the disease library): leave the section out instead of an empty frame
  if (list.isError || (list.data && items.length === 0)) return null;
  return (
    <section aria-labelledby="spotlight-title" data-testid="disease-spotlight">
      <SectionHeader
        id="spotlight-title"
        title={t("home.spotlightTitle")}
        lead={t("home.spotlightLead")}
        action={
          <Link to="/library" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
            {t("nav.library")}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        }
      />
      <ul className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
        {list.isPending &&
          [0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="w-60 shrink-0 lg:w-auto">
              <Skeleton className="aspect-[4/5] w-full rounded-3xl" />
            </li>
          ))}
        {items.map((item) => (
          <li key={item.id} className="w-60 shrink-0 snap-start lg:w-auto">
            <Link
              to={`/library/${encodeURIComponent(item.id)}`}
              className="group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-3xl bg-brand-950 p-4 text-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
            >
              {item.image && (
                <img src={item.image} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]" />
              )}
              <div className="photo-fade-bottom absolute inset-0 -z-10" aria-hidden="true" />
              <span className="absolute start-3 top-3">
                <CategoryBadge category={item.category} />
              </span>
              <span className="text-xs font-semibold text-white/75">{crop(item.crop)}</span>
              <span className="mt-0.5 font-display text-lg leading-tight font-bold">{item.disease}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-gray-500">{t("home.spotlightSource")}</p>
    </section>
  );
}

function TipsRow() {
  const { t } = useI18n();
  const tips = useQuery({ queryKey: ["tips"], queryFn: api.tips, staleTime: Infinity });
  const items = (tips.data?.items ?? []).slice(0, 2);
  if (tips.isError || (tips.data && items.length === 0)) return null;
  return (
    <section>
      <SectionHeader
        title={t("home.tipOfDay")}
        icon={<Lightbulb className="h-5 w-5 text-apricot-500" aria-hidden="true" />}
        action={
          <Link to="/tips" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
            {t("home.allTips")}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {tips.isPending && [0, 1].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
        {items.map((tip) => (
          <TipCard key={tip.id} tip={tip} className="h-full" />
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------ research

function ResearchBand() {
  const { t } = useI18n();
  return (
    <section className="contour relative isolate overflow-hidden rounded-[32px] bg-brand-950 text-white shadow-lift" aria-labelledby="research-title">
      <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center">
        <div>
          <Eyebrow tone="light">
            <Microscope className="h-3.5 w-3.5" aria-hidden="true" />
            {t("home.researchEyebrow")}
          </Eyebrow>
          <h2 id="research-title" className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
            {t("home.title")}
          </h2>
          <p className="mt-3 text-white/80">{t("home.lead")}</p>
          <Link
            to="/field-intelligence"
            className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
          >
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
            {t("nav.field")}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold tracking-[0.06em] text-brand-300 uppercase">{t("home.keyFacts")}</h3>
          <KeyFacts tone="dark" />
        </div>
      </div>
    </section>
  );
}

export function FarmerDashboard() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="dashboard-title" className="space-y-12 sm:space-y-16" data-testid="farmer-dashboard">
      <h2 id="dashboard-title" className="sr-only">
        {t("home.dashboard")}
      </h2>
      <ScanHero />
      <Explore />
      <div className="grid items-stretch gap-5 lg:grid-cols-2">
        <WeatherCard />
        <RecentActivity />
      </div>
      <DiseaseSpotlight />
      <TipsRow />
    </section>
  );
}

export function HomePage() {
  return (
    <div className="animate-fade-in">
      <div className="mx-auto max-w-[1320px] space-y-12 px-4 pt-4 pb-6 sm:space-y-16 lg:px-8 lg:pt-8">
        <FarmerDashboard />
        <ResearchBand />
      </div>
    </div>
  );
}
