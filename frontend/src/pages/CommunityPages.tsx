/* Market Rates and Expert Support. Only prices entered by staff with a source, and only verified experts,
   are shown; when there are none, the page says so instead of showing made-up data. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Camera, ExternalLink, Mail, MessageSquareText, Phone, Send, Store, UserRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { PageShell } from "../components/PageShell";
import { Button, Card, ErrorBanner, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { community, type MarketPriceItem } from "../lib/api";
import { FARM_CROPS, farmKey } from "../lib/farmStore";
import { compressPhoto } from "../lib/files";
import { formatDate } from "../lib/format";
import { DISTRICTS, useDistrict } from "../state/district";

const INPUT = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base";

function priceText(p: MarketPriceItem) {
  return `${p.currency} ${p.price.toLocaleString("en")} ${p.unit}`;
}

export function MarketPage() {
  const { t, lang } = useI18n();
  const [crop, setCrop] = useState("");
  const market = useQuery({ queryKey: ["market", crop], queryFn: () => community.market(crop || undefined) });
  const data = market.data;
  return (
    <PageShell title={t("market.title")} lead={t("market.lead")}>
      {market.isPending && <Skeleton className="h-64 w-full" />}
      {market.isError && <ErrorBanner error={market.error} onRetry={() => market.refetch()} />}
      {data && (
        <>
          {data.crops.length > 0 && (
            <Card className="!p-4">
              <label className="block text-sm font-semibold text-gray-800">
                {t("farm.crop")}
                <select className={`${INPUT} mt-1 max-w-xs`} value={crop} onChange={(e) => setCrop(e.target.value)} data-testid="market-crop">
                  <option value="">{t("market.allCrops")}</option>
                  {data.crops.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </Card>
          )}
          {data.latest.length === 0 ? (
            <Card className="text-center" data-testid="market-empty">
              <Store className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
              <p className="mt-2 font-semibold text-gray-900">{t("market.emptyTitle")}</p>
              <p className="mx-auto max-w-xl text-sm text-gray-600">{t("market.emptyBody")}</p>
            </Card>
          ) : (
            <>
              <Card className="!p-5">
                <h2 className="mb-3 text-lg font-bold text-gray-900">{t("market.latest")}</h2>
                <ul className="divide-y divide-gray-100" data-testid="market-latest">
                  {data.latest.map((p) => (
                    <li key={p.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:items-center" data-testid="market-row">
                      <div>
                        <p className="font-bold text-gray-900">
                          {p.crop} · {p.market}
                          {p.district && <span className="font-normal text-gray-600"> ({p.district})</span>}
                        </p>
                        <p className="text-xs text-gray-600">
                          {t("market.observed")} {formatDate(p.observed_on, lang)} · {t("market.source")}:{" "}
                          {p.source_url ? (
                            <a href={p.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
                              {p.source}
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ) : (
                            p.source
                          )}
                        </p>
                      </div>
                      <p className="text-xl font-bold text-brand-800 latin" dir="ltr">
                        {priceText(p)}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
              {data.history.length > data.latest.length && (
                <Card className="!p-5">
                  <h2 className="mb-3 text-lg font-bold text-gray-900">{t("market.history")}</h2>
                  <ul className="space-y-1 text-sm" data-testid="market-history">
                    {data.history.map((p) => (
                      <li key={p.id} className="flex flex-wrap gap-x-3">
                        <span className="w-28 font-semibold">{formatDate(p.observed_on, lang)}</span>
                        <span>
                          {p.crop} · {p.market}
                        </span>
                        <span className="font-semibold latin" dir="ltr">
                          {priceText(p)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          )}
          <p className="text-xs text-gray-600">{t("market.note")}</p>
        </>
      )}
    </PageShell>
  );
}

function AskExpert() {
  const { t } = useI18n();
  const { district: chosen } = useDistrict();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ question: "", crop: "", district: chosen, contact: "" });
  const [photos, setPhotos] = useState<File[]>([]);
  const ask = useMutation({
    mutationFn: async () => community.ask(await farmKey(), form, await Promise.all(photos.slice(0, 3).map((p) => compressPhoto(p)))),
    onSuccess: () => {
      setForm({ question: "", crop: "", district: chosen, contact: "" });
      setPhotos([]);
      void queryClient.invalidateQueries({ queryKey: ["my-questions"] });
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (form.question.trim().length >= 5) ask.mutate();
  }
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" data-testid="ask-expert">
      <label className="block text-sm font-semibold text-gray-800 sm:col-span-2">
        {t("experts.question")}
        <textarea className={`${INPUT} mt-1`} rows={3} required minLength={5} maxLength={2000} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} data-testid="ask-question" />
      </label>
      <label className="block text-sm font-semibold text-gray-800">
        {t("farm.crop")}
        <select className={`${INPUT} mt-1`} value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value })}>
          <option value="">{t("farm.choose")}</option>
          {FARM_CROPS.map((c) => (
            <option key={c} value={c}>
              {t(`farm.crops.${c}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-800">
        {t("farm.district")}
        <select className={`${INPUT} mt-1`} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })}>
          <option value="">{t("farm.choose")}</option>
          {DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-800">
        {t("experts.contact")}
        <input className={`${INPUT} mt-1`} value={form.contact} maxLength={80} inputMode="tel" onChange={(e) => setForm({ ...form, contact: e.target.value })} />
      </label>
      <label className="flex flex-col text-sm font-semibold text-gray-800">
        <span className="flex items-center gap-1">
          <Camera className="h-4 w-4" aria-hidden="true" />
          {t("experts.photos")}
        </span>
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="mt-2 text-sm font-normal" onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, 3))} data-testid="ask-photos" />
      </label>
      <p className="text-xs text-gray-600 sm:col-span-2">{t("experts.privacy")}</p>
      {ask.isError && (
        <div className="sm:col-span-2">
          <ErrorBanner error={ask.error} />
        </div>
      )}
      {ask.isSuccess && (
        <p className="font-semibold text-brand-800 sm:col-span-2" role="status">
          {t("experts.sent")}
        </p>
      )}
      <Button type="submit" disabled={ask.isPending} className="sm:w-fit" data-testid="ask-send">
        <Send className="h-4 w-4" aria-hidden="true" />
        {t("experts.send")}
      </Button>
    </form>
  );
}

function MyQuestions() {
  const { t, lang } = useI18n();
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    void farmKey().then(setKey).catch(() => setKey(null));
  }, []);
  const mine = useQuery({ queryKey: ["my-questions", key], queryFn: () => community.myQuestions(key as string), enabled: !!key });
  const items = mine.data?.items ?? [];
  if (!items.length) return <p className="text-sm text-gray-600">{t("experts.noQuestions")}</p>;
  return (
    <ul className="space-y-3" data-testid="my-questions">
      {items.map((q) => (
        <li key={q.id} className="rounded-xl border border-gray-100 p-3" data-testid="my-question">
          <p className="text-xs text-gray-500">
            {formatDate(q.created_at, lang)} · {q.crop || "—"} · <span className={q.status === "answered" ? "font-bold text-brand-800" : "font-bold text-amber-800"}>{t(`experts.status.${q.status}`)}</span>
          </p>
          <p className="mt-1 whitespace-pre-line text-gray-900">{q.question}</p>
          {q.answer && (
            <div className="mt-2 rounded-lg bg-brand-50 p-3" data-testid="expert-answer">
              <p className="text-xs font-bold text-brand-800">
                <BadgeCheck className="me-1 inline h-3.5 w-3.5" aria-hidden="true" />
                {t("experts.answeredBy", { name: q.answered_by })}
              </p>
              <p className="mt-1 whitespace-pre-line text-gray-900">{q.answer}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ExpertsPage() {
  const { t } = useI18n();
  const { district: chosen } = useDistrict();
  const [district, setDistrict] = useState(chosen);
  const experts = useQuery({ queryKey: ["experts", district], queryFn: () => community.experts(district || undefined) });
  return (
    <PageShell title={t("experts.title")} lead={t("experts.lead")}>
      <Card className="!p-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900">{t("experts.directory")}</h2>
          <select className={`${INPUT} max-w-xs`} value={district} onChange={(e) => setDistrict(e.target.value)} aria-label={t("farm.district")} data-testid="experts-district">
            <option value="">{t("district.all")}</option>
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        {experts.isPending && <Skeleton className="h-24 w-full" />}
        {experts.data && experts.data.items.length === 0 && (
          <div className="rounded-xl bg-gray-50 p-4 text-sm text-gray-700" data-testid="experts-empty">
            <p className="font-semibold text-gray-900">{t("experts.emptyTitle")}</p>
            <p className="mt-1">{t("experts.emptyBody")}</p>
          </div>
        )}
        <ul className="grid gap-3 md:grid-cols-2" data-testid="experts-list">
          {(experts.data?.items ?? []).map((e) => (
            <li key={e.id} className="rounded-xl border border-gray-100 p-4" data-testid="expert-card">
              <p className="flex items-center gap-2 text-lg font-bold text-gray-900">
                <UserRound className="h-5 w-5 text-brand-700" aria-hidden="true" />
                {e.name}
              </p>
              <p className="text-sm text-gray-700">{[e.title, e.organisation, e.district].filter(Boolean).join(" · ")}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {e.phone && (
                  <a href={`tel:${e.phone}`} className="inline-flex items-center gap-1 font-semibold text-brand-800 underline">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    <span dir="ltr">{e.phone}</span>
                  </a>
                )}
                {e.email && (
                  <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1 font-semibold text-brand-800 underline">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    {e.email}
                  </a>
                )}
              </div>
              <p className="mt-2 text-xs text-gray-500">
                <BadgeCheck className="me-1 inline h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                {t("experts.verified")}: {e.verification} ({e.verified_on})
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="!p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900">
          <MessageSquareText className="h-5 w-5 text-brand-700" aria-hidden="true" />
          {t("experts.askTitle")}
        </h2>
        <AskExpert />
      </Card>
      <Card className="!p-5">
        <h2 className="mb-3 text-lg font-bold text-gray-900">{t("experts.myQuestions")}</h2>
        <MyQuestions />
      </Card>
    </PageShell>
  );
}
