/* My Farm: the farmer's own fields and records (planting, irrigation, fertilizer, disease, photos, harvest).
   Everything is entered or confirmed by the farmer, saved on the phone at once and synced when online. */
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bug,
  Camera,
  CheckCircle2,
  CloudOff,
  Copy,
  Droplets,
  FlaskConical,
  KeyRound,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  Sprout,
  Trash2,
  UserRound,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { PageShell } from "../components/PageShell";
import { Button, Card, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import {
  ACTIVITY_TYPES,
  addLocalPhoto,
  AREA_UNITS,
  FARM_CROPS,
  farmKey,
  isFarmKey,
  photoUrl,
  restoreFarmKey,
  today,
  type ActivityData,
  type ActivityType,
  type AreaUnit,
  type FarmCrop,
  type FarmRecord,
  type FieldData,
  type Profile,
  type SyncState,
} from "../lib/farmStore";
import { compressPhoto } from "../lib/files";
import { formatDate } from "../lib/format";
import { DISTRICTS } from "../state/district";
import { useFarm } from "../state/farm";

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  planting: Sprout,
  irrigation: Droplets,
  fertilizer: FlaskConical,
  disease: Bug,
  photo: Camera,
  harvest: Wheat,
  note: NotebookPen,
};

const SYNC_TONE: Record<SyncState, string> = {
  synced: "bg-brand-100 text-brand-800",
  syncing: "bg-sky-100 text-sky-900",
  pending: "bg-amber-100 text-amber-900",
  offline: "bg-gray-200 text-gray-800",
  "local-only": "bg-gray-200 text-gray-800",
  error: "bg-red-100 text-red-900",
};

export function SyncChip({ state, onSync }: { state: SyncState; onSync?: () => void }) {
  const { t } = useI18n();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${SYNC_TONE[state]}`} data-testid="farm-sync" data-state={state}>
      {state === "synced" ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : state === "offline" ? <CloudOff className="h-3.5 w-3.5" aria-hidden="true" /> : <RefreshCw className={`h-3.5 w-3.5 ${state === "syncing" ? "animate-spin" : ""}`} aria-hidden="true" />}
      {t(`farm.sync.${state}`)}
      {onSync && state !== "syncing" && state !== "local-only" && (
        <button type="button" onClick={onSync} className="ms-1 underline">
          {t("farm.syncNow")}
        </button>
      )}
    </span>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-gray-800">
      {label}
      <div className="mt-1 font-normal">{children}</div>
    </label>
  );
}

const INPUT = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base";

function ProfileCard({ profile, onSave }: { profile?: FarmRecord<Profile>; onSave: (data: Profile) => void }) {
  const { t, district: districtName } = useI18n();
  const [editing, setEditing] = useState(!profile);
  const [form, setForm] = useState<Profile>(profile?.data ?? { farmerName: "", village: "", district: "" });
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave({ farmerName: form.farmerName.trim(), village: form.village.trim(), district: form.district });
    setEditing(false);
  }
  return (
    <Card className="!p-5" data-testid="farm-profile">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 text-brand-700" aria-hidden="true">
          <UserRound className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold text-gray-900">{profile?.data.farmerName || t("farm.profileTitle")}</p>
          <p className="text-sm text-gray-600">
            {[profile?.data.village, profile?.data.district ? districtName(profile.data.district) : ""].filter(Boolean).join(", ") || t("farm.profileHint")}
          </p>
        </div>
        {!editing && (
          <Button variant="ghost" onClick={() => setEditing(true)} aria-label={t("farm.edit")}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {editing && (
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-3" data-testid="farm-profile-form">
          <Labeled label={t("farm.farmerName")}>
            <input className={INPUT} value={form.farmerName} maxLength={60} onChange={(e) => setForm({ ...form, farmerName: e.target.value })} />
          </Labeled>
          <Labeled label={t("farm.village")}>
            <input className={INPUT} value={form.village} maxLength={60} onChange={(e) => setForm({ ...form, village: e.target.value })} />
          </Labeled>
          <Labeled label={t("farm.district")}>
            <select className={INPUT} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })}>
              <option value="">{t("farm.choose")}</option>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {districtName(d)}
                </option>
              ))}
            </select>
          </Labeled>
          <p className="text-xs text-gray-500 sm:col-span-2">{t("farm.profilePrivacy")}</p>
          <Button type="submit" className="sm:justify-self-end">
            {t("farm.save")}
          </Button>
        </form>
      )}
    </Card>
  );
}

const EMPTY_FIELD: FieldData = { name: "", crop: "potato", area: null, unit: "kanal", plantedOn: null, notes: "" };

export function FieldForm({ initial, onSave, onCancel }: { initial?: FieldData; onSave: (data: FieldData) => void; onCancel?: () => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState<FieldData>(initial ?? EMPTY_FIELD);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim(), notes: form.notes.trim() });
  }
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" data-testid="field-form">
      <Labeled label={t("farm.fieldName")}>
        <input className={INPUT} required value={form.name} maxLength={60} placeholder={t("farm.fieldNameHint")} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="field-name" />
      </Labeled>
      <Labeled label={t("farm.crop")}>
        <select className={INPUT} value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value as FarmCrop })} data-testid="field-crop">
          {FARM_CROPS.map((c) => (
            <option key={c} value={c}>
              {t(`farm.crops.${c}`)}
            </option>
          ))}
        </select>
      </Labeled>
      <Labeled label={t("farm.area")}>
        <div className="flex gap-2">
          <input
            className={INPUT}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={form.area ?? ""}
            onChange={(e) => setForm({ ...form, area: e.target.value === "" ? null : Number(e.target.value) })}
            data-testid="field-area"
          />
          <select className={`${INPUT} max-w-[9rem]`} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as AreaUnit })} data-testid="field-unit">
            {AREA_UNITS.map((u) => (
              <option key={u} value={u}>
                {t(`farm.units.${u}`)}
              </option>
            ))}
          </select>
        </div>
      </Labeled>
      <Labeled label={t("farm.plantedOn")}>
        <input className={INPUT} type="date" max={today()} value={form.plantedOn ?? ""} onChange={(e) => setForm({ ...form, plantedOn: e.target.value || null })} data-testid="field-planted" />
      </Labeled>
      <div className="sm:col-span-2">
        <Labeled label={t("farm.notes")}>
          <textarea className={INPUT} rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Labeled>
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" data-testid="field-save">
          {t("farm.save")}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t("farm.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

function areaText(t: (k: string) => string, data: FieldData) {
  return data.area != null ? `${data.area} ${t(`farm.units.${data.unit}`)}` : "";
}

function CropSummary({ fields, activities }: { fields: FarmRecord<FieldData>[]; activities: FarmRecord<ActivityData>[] }) {
  const { t, lang } = useI18n();
  const groups = useMemo(() => {
    const byCrop = new Map<FarmCrop, FarmRecord<FieldData>[]>();
    for (const f of fields) byCrop.set(f.data.crop, [...(byCrop.get(f.data.crop) ?? []), f]);
    return [...byCrop.entries()].map(([crop, list]) => {
      const ids = new Set(list.map((f) => f.id));
      const mine = activities.filter((a) => ids.has(a.data.fieldId));
      const areas = new Map<AreaUnit, number>();
      for (const f of list) if (f.data.area != null) areas.set(f.data.unit, (areas.get(f.data.unit) ?? 0) + f.data.area);
      return {
        crop,
        count: list.length,
        areas: [...areas.entries()].map(([unit, total]) => `${Math.round(total * 100) / 100} ${t(`farm.units.${unit}`)}`).join(" + "),
        lastIrrigation: mine.find((a) => a.data.type === "irrigation")?.data.date,
        diseaseRecords: mine.filter((a) => a.data.type === "disease").length,
      };
    });
  }, [fields, activities, t]);
  if (!groups.length) return null;
  return (
    <section data-testid="crop-summary">
      <h2 className="mb-3 text-lg font-bold text-gray-900">{t("farm.byCrop")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <li key={g.crop} className="rounded-2xl bg-white p-4 shadow-sm" data-testid={`crop-summary-${g.crop}`}>
            <p className="text-lg font-bold text-gray-900">{t(`farm.crops.${g.crop}`)}</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-gray-600">{t("farm.fields")}</dt>
              <dd className="font-semibold latin">{g.count}</dd>
              <dt className="text-gray-600">{t("farm.area")}</dt>
              <dd className="font-semibold">{g.areas || "—"}</dd>
              <dt className="text-gray-600">{t("farm.lastIrrigation")}</dt>
              <dd className="font-semibold">{g.lastIrrigation ? formatDate(g.lastIrrigation, lang) : "—"}</dd>
              <dt className="text-gray-600">{t("farm.diseaseRecords")}</dt>
              <dd className="font-semibold latin">{g.diseaseRecords}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecoveryPanel({ onRestored }: { onRestored: () => void }) {
  const { t } = useI18n();
  const [key, setKey] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    void farmKey().then(setKey).catch(() => undefined);
  }, []);
  async function restore(event: FormEvent) {
    event.preventDefault();
    if (!isFarmKey(code)) {
      setMessage(t("farm.recoveryInvalid"));
      return;
    }
    await restoreFarmKey(code);
    setMessage(t("farm.recoveryDone"));
    setCode("");
    onRestored();
  }
  return (
    <details className="rounded-2xl bg-white p-4 text-sm shadow-sm" data-testid="farm-recovery">
      <summary className="flex cursor-pointer items-center gap-2 font-bold text-gray-900">
        <KeyRound className="h-4 w-4 text-brand-700" aria-hidden="true" />
        {t("farm.recoveryTitle")}
      </summary>
      <p className="mt-2 text-gray-700">{t("farm.recoveryHelp")}</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-gray-100 px-3 py-2 font-mono text-xs latin" data-testid="farm-key">
          {key}
        </code>
        <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(key)} aria-label={t("farm.copy")}>
          <Copy className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <form onSubmit={restore} className="mt-3 flex gap-2">
        <input className={INPUT} value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("farm.recoveryPlaceholder")} />
        <Button type="submit" variant="secondary">
          {t("farm.recoveryUse")}
        </Button>
      </form>
      {message && <p className="mt-2 font-semibold text-brand-800">{message}</p>}
    </details>
  );
}

export function FarmPage() {
  const { t, lang } = useI18n();
  const farm = useFarm();
  const [adding, setAdding] = useState(false);
  if (!farm.ready) return <PageShell title={t("farm.title")}><Skeleton className="h-72 w-full" /></PageShell>;
  return (
    <PageShell title={t("farm.title")} lead={t("farm.lead")} actions={<SyncChip state={farm.sync} onSync={farm.runSync} />}>
      {farm.failed && <p className="rounded-xl bg-red-50 p-4 text-sm text-red-900">{t("farm.storageBlocked")}</p>}
      <ProfileCard profile={farm.profile} onSave={(data) => void farm.save("profile", data, "profile-main")} />
      <CropSummary fields={farm.fields} activities={farm.activities} />
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-900">{t("farm.fields")}</h2>
          {!adding && (
            <Button onClick={() => setAdding(true)} data-testid="add-field">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("farm.addField")}
            </Button>
          )}
        </div>
        {adding && (
          <Card className="mb-4 !p-5">
            <FieldForm
              onSave={async (data) => {
                await farm.save("field", data);
                setAdding(false);
              }}
              onCancel={() => setAdding(false)}
            />
          </Card>
        )}
        {farm.fields.length === 0 && !adding ? (
          <Card className="text-center" data-testid="farm-empty">
            <Sprout className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
            <p className="mt-2 font-semibold text-gray-900">{t("farm.emptyTitle")}</p>
            <p className="text-sm text-gray-600">{t("farm.emptyBody")}</p>
          </Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {farm.fields.map((f) => {
              const last = farm.activities.find((a) => a.data.fieldId === f.id);
              return (
                <li key={f.id}>
                  <Link to={`/farm/fields/${f.id}`} className="block rounded-2xl bg-white p-4 shadow-sm transition hover:ring-4 hover:ring-brand-200" data-testid="field-card">
                    <p className="text-lg font-bold text-gray-900">{f.data.name}</p>
                    <p className="text-sm text-gray-700">
                      {t(`farm.crops.${f.data.crop}`)}
                      {areaText(t, f.data) && ` · ${areaText(t, f.data)}`}
                      {f.data.plantedOn && ` · ${t("farm.planted")} ${formatDate(f.data.plantedOn, lang)}`}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {last ? `${t(`farm.types.${last.data.type}`)} · ${formatDate(last.data.date, lang)}` : t("farm.noRecords")}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <RecoveryPanel onRestored={() => void farm.runSync()} />
    </PageShell>
  );
}

function PhotoThumb({ photoId }: { photoId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    void photoUrl(photoId).then((u) => {
      made = u;
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [photoId]);
  return url ? <img src={url} alt="" className="mt-2 h-28 w-28 rounded-lg object-cover" data-testid="activity-photo" /> : null;
}

const EMPTY_ACTIVITY = (fieldId: string): ActivityData => ({ fieldId, type: "irrigation", date: today(), details: "", amount: "", scanId: null, photoId: null });

function ActivityForm({ fieldId, onSave }: { fieldId: string; onSave: (data: ActivityData) => Promise<void> }) {
  const { t, lang } = useI18n();
  const [form, setForm] = useState<ActivityData>(EMPTY_ACTIVITY(fieldId));
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const scans = useQuery({ queryKey: ["scans", "farm-link"], queryFn: () => api.scans({ page: 1, page_size: 10 }), enabled: form.type === "disease" });
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const photoId = photo ? await addLocalPhoto(await compressPhoto(photo)) : null;
      await onSave({ ...form, details: form.details.trim(), amount: form.amount.trim(), photoId });
      setForm(EMPTY_ACTIVITY(fieldId));
      setPhoto(null);
    } finally {
      setBusy(false);
    }
  }
  const showAmount = form.type === "irrigation" || form.type === "fertilizer" || form.type === "harvest";
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="activity-form">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("farm.recordType")}>
        {ACTIVITY_TYPES.map((type) => {
          const Icon = ACTIVITY_ICONS[type];
          const on = form.type === type;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setForm({ ...form, type })}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold ${on ? "border-brand-700 bg-brand-700 text-white" : "border-gray-300 bg-white text-gray-800"}`}
              data-testid={`type-${type}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t(`farm.types.${type}`)}
            </button>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label={t("farm.date")}>
          <input className={INPUT} type="date" required max={today()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} data-testid="activity-date" />
        </Labeled>
        {showAmount && (
          <Labeled label={t("farm.amount")}>
            <input className={INPUT} value={form.amount} maxLength={60} placeholder={t(`farm.amountHint.${form.type}`)} onChange={(e) => setForm({ ...form, amount: e.target.value })} data-testid="activity-amount" />
          </Labeled>
        )}
        {form.type === "disease" && (
          <Labeled label={t("farm.linkScan")}>
            <select className={INPUT} value={form.scanId ?? ""} onChange={(e) => setForm({ ...form, scanId: e.target.value || null })} data-testid="activity-scan">
              <option value="">{t("farm.noScan")}</option>
              {(scans.data?.items ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.disease} ({s.crop}) · {formatDate(s.created_at, lang)}
                </option>
              ))}
            </select>
          </Labeled>
        )}
      </div>
      <Labeled label={t("farm.details")}>
        <textarea className={INPUT} rows={2} maxLength={500} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} data-testid="activity-details" />
      </Labeled>
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-800">
        <Camera className="h-4 w-4" aria-hidden="true" />
        {t("farm.photo")}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="text-sm font-normal" data-testid="activity-photo-input" />
      </label>
      <Button type="submit" disabled={busy} data-testid="activity-save">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t("farm.addRecord")}
      </Button>
    </form>
  );
}

export function FieldPage() {
  const { id = "" } = useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const farm = useFarm();
  const [editing, setEditing] = useState(false);
  const field = farm.fields.find((f) => f.id === id);
  const records = farm.activities.filter((a) => a.data.fieldId === id);
  const back = (
    <Link to="/farm" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 font-semibold text-white hover:bg-white/20">
      <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      {t("farm.title")}
    </Link>
  );
  if (!farm.ready) return <PageShell title={t("farm.title")}><Skeleton className="h-72 w-full" /></PageShell>;
  if (!field)
    return (
      <PageShell title={t("farm.title")} actions={back}>
        <Card>{t("farm.fieldMissing")}</Card>
      </PageShell>
    );
  return (
    <PageShell title={field.data.name} lead={[t(`farm.crops.${field.data.crop}`), areaText(t, field.data)].filter(Boolean).join(" · ")} actions={back}>
      <Card className="!p-5" data-testid="field-detail">
        {editing ? (
          <FieldForm
            initial={field.data}
            onSave={async (data) => {
              await farm.save("field", data, field.id);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm text-gray-700">
              {field.data.plantedOn ? `${t("farm.planted")} ${formatDate(field.data.plantedOn, lang)}` : t("farm.noPlantingDate")}
              {field.data.notes && ` · ${field.data.notes}`}
            </p>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("farm.edit")}
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                if (!window.confirm(t("farm.confirmDelete"))) return;
                for (const r of records) await farm.remove(r);
                await farm.remove(field);
                navigate("/farm");
              }}
              data-testid="field-delete"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("farm.delete")}
            </Button>
          </div>
        )}
      </Card>
      <Card className="!p-5">
        <h2 className="mb-3 text-lg font-bold text-gray-900">{t("farm.addRecord")}</h2>
        <ActivityForm fieldId={field.id} onSave={async (data) => void (await farm.save("activity", data))} />
      </Card>
      <Card className="!p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-900">{t("farm.history")}</h2>
          <SyncChip state={farm.sync} />
        </div>
        {records.length === 0 ? (
          <p className="text-sm text-gray-600">{t("farm.noRecords")}</p>
        ) : (
          <ol className="space-y-3" data-testid="activity-list">
            {records.map((r) => {
              const Icon = ACTIVITY_ICONS[r.data.type];
              return (
                <li key={r.id} className="flex gap-3 rounded-xl border border-gray-100 p-3" data-testid="activity-item">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700" aria-hidden="true">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">
                      {t(`farm.types.${r.data.type}`)} · <span className="font-normal text-gray-600">{formatDate(r.data.date, lang)}</span>
                    </p>
                    {r.data.amount && <p className="text-sm text-gray-800">{r.data.amount}</p>}
                    {r.data.details && <p className="text-sm text-gray-700 whitespace-pre-line">{r.data.details}</p>}
                    {r.data.scanId && (
                      <Link to={`/history/${r.data.scanId}`} className="text-sm font-semibold text-brand-800 underline">
                        {t("farm.openScan")}
                      </Link>
                    )}
                    {r.data.photoId && <PhotoThumb photoId={r.data.photoId} />}
                  </div>
                  <button type="button" onClick={() => void farm.remove(r)} className="self-start rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label={t("farm.delete")}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </PageShell>
  );
}
