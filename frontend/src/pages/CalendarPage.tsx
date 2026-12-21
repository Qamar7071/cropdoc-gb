/* Farming calendar: the stages of a crop's year with sourced guidance, plus the farmer's own dates from My Farm.

   Honest limits: month-by-month dates for Gilgit-Baltistan are NOT shown, because they change with altitude
   (a valley floor and a high village sow weeks apart) and no verified local source is included yet. Each stage
   says where its guidance comes from: the FAO-based farming tips or the crop page (with its sources). */
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Droplets, FlaskConical, Package, Search, Shovel, Sprout, Wheat, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import { PageShell } from "../components/PageShell";
import { Card, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api, type Bilingual, type CropDetail, type Tip } from "../lib/api";
import { formatDate } from "../lib/format";
import { useFarm } from "../state/farm";
import { ACTIVITY_ICONS } from "../components/activityIcons";

type Stage = { id: string; icon: LucideIcon; tips: string[]; care: RegExp | null };

// which farming tip and which crop-page lines (by keyword) belong to each stage
const STAGES: Stage[] = [
  { id: "land", icon: Shovel, tips: ["rotation", "hygiene"], care: /soil|land|field prep|plough|plow/i },
  { id: "seed", icon: Sprout, tips: ["seed"], care: /seed|variet|seedling|nursery/i },
  { id: "planting", icon: CalendarDays, tips: [], care: /sow|plant|transplant/i },
  { id: "irrigation", icon: Droplets, tips: ["water"], care: /water|irrigat/i },
  { id: "fertilization", icon: FlaskConical, tips: ["fertilizer"], care: /fertili|nitrogen|manure|compost/i },
  { id: "monitoring", icon: Search, tips: ["scout", "records"], care: /check|scout|inspect|monitor|look/i },
  { id: "harvest", icon: Wheat, tips: [], care: /harvest|pick/i },
  { id: "storage", icon: Package, tips: [], care: /stor|dry/i },
];

/** The crop page's seasonal-care lines (both languages) that mention this stage. */
function careLines(crop: CropDetail | undefined, pattern: RegExp | null): Bilingual[] {
  if (!crop || !pattern) return [];
  return crop.seasonal_care.en
    .map((en, i) => ({ en, ur: crop.seasonal_care.ur[i] ?? "" }))
    .filter((line) => pattern.test(line.en));
}

export function CalendarPage() {
  const { t, lang } = useI18n();
  const farm = useFarm();
  const crops = useQuery({ queryKey: ["crops"], queryFn: api.crops, staleTime: Infinity });
  const tips = useQuery({ queryKey: ["tips"], queryFn: api.tips, staleTime: Infinity });
  const gb = crops.data?.meta.gb_crops ?? [];
  const [cropId, setCropId] = useState<string>("");
  const selected = cropId || gb[0] || "potato";
  const crop = useQuery({ queryKey: ["crop", selected], queryFn: () => api.crop(selected), enabled: !!selected });
  const pick = (text: Bilingual) => (lang === "en" ? text.en : text.ur || text.en);
  const tipById = new Map((tips.data?.items ?? []).map((tip: Tip) => [tip.id, tip]));
  const fields = farm.fields.filter((f) => f.data.crop === selected);
  const ids = new Set(fields.map((f) => f.id));
  const myDates = [
    ...fields.filter((f) => f.data.plantedOn).map((f) => ({ id: `plant-${f.id}`, date: f.data.plantedOn as string, type: "planting" as const, field: f.data.name })),
    ...farm.activities
      .filter((a) => ids.has(a.data.fieldId) && a.data.type !== "photo" && a.data.type !== "note")
      .map((a) => ({ id: a.id, date: a.data.date, type: a.data.type, field: fields.find((f) => f.id === a.data.fieldId)?.data.name ?? "" })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <PageShell title={t("calendar.title")} lead={t("calendar.lead")}>
      <Card className="!p-5">
        <label className="block text-sm font-semibold text-gray-800">
          {t("farm.crop")}
          <select
            className="mt-1 w-full max-w-sm rounded-lg border border-gray-300 bg-white px-3 py-2.5 font-normal"
            value={selected}
            onChange={(event) => setCropId(event.target.value)}
            data-testid="calendar-crop"
          >
            {(crops.data?.items ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {lang === "en" ? c.name.en : `${c.name.ur} (${c.name.en})`}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-testid="calendar-timing-pending">
          {t("calendar.timingPending")}
        </p>
      </Card>

      {crop.isPending && <Skeleton className="h-72 w-full" />}
      {crop.data && (
        <Card className="!p-5" data-testid="calendar-stages">
          <h2 className="mb-1 text-lg font-bold text-gray-900">
            {crop.data.name.en} <span lang="ur" className="urdu">{crop.data.name.ur}</span>
          </h2>
          <p className="mb-4 text-sm text-gray-600">{pick(crop.data.season)}</p>
          {crop.data.status === "pending" && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{pick(crop.data.summary)}</p>}
          <ol className="space-y-3">
            {STAGES.map((stage) => {
              const Icon = stage.icon;
              const lines = careLines(crop.data, stage.care);
              const stageTips = stage.tips.map((id) => tipById.get(id)).filter((tip): tip is Tip => !!tip);
              return (
                <li key={stage.id} className="flex gap-3 rounded-xl border border-gray-100 p-3" data-testid={`stage-${stage.id}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700" aria-hidden="true">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-gray-900">{t(`calendar.stage.${stage.id}`)}</p>
                    {lines.map((line) => (
                      <p key={line.en} className="text-sm text-gray-800">
                        • {pick(line)} <span className="text-xs text-gray-500">({t("calendar.fromCropPage")})</span>
                      </p>
                    ))}
                    {stageTips.map((tip) => (
                      <p key={tip.id} className="text-sm text-gray-800">
                        • <strong>{pick(tip.title)}:</strong> {pick(tip.body)} <span className="text-xs text-gray-500">({t("calendar.fromTips")})</span>
                      </p>
                    ))}
                    {!lines.length && !stageTips.length && <p className="text-sm text-gray-600">{t("calendar.askOfficer")}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          <Link to={`/crops/${crop.data.id}`} className="mt-4 inline-block font-semibold text-brand-800 underline">
            {t("calendar.openCrop")}
          </Link>
        </Card>
      )}

      <Card className="!p-5" data-testid="calendar-my-dates">
        <h2 className="mb-2 text-lg font-bold text-gray-900">{t("calendar.myDates")}</h2>
        {myDates.length === 0 ? (
          <p className="text-sm text-gray-600">
            {t("calendar.noDates")}{" "}
            <Link to="/farm" className="font-semibold text-brand-800 underline">
              {t("nav.farm")}
            </Link>
          </p>
        ) : (
          <ol className="space-y-2">
            {myDates.map((d) => {
              const Icon = ACTIVITY_ICONS[d.type];
              return (
                <li key={d.id} className="flex items-center gap-3 text-sm" data-testid="calendar-date">
                  <Icon className="h-4 w-4 text-brand-700" aria-hidden="true" />
                  <span className="w-32 shrink-0 font-semibold">{formatDate(d.date, lang)}</span>
                  <span>
                    {t(`farm.types.${d.type}`)} · {d.field}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </PageShell>
  );
}
