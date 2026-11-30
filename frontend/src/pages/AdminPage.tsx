/* Admin for staff (administrator, editor, expert, translator): sign in, then the tabs your role allows.
   Farmers never need this page. Every change is checked again on the server (roles + cross-site header). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, BarChart3, BookCheck, Languages, LogOut, MessageSquareText, Store, UserCog, Users } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";

import { PageShell } from "../components/PageShell";
import { Button, Card, ErrorBanner, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import en from "../i18n/en.json";
import { ApiError, community, staff, type StaffUser } from "../lib/api";
import { formatDate } from "../lib/format";
import { DISTRICTS } from "../state/district";

const INPUT = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base";
type Tab = "overview" | "questions" | "market" | "experts" | "translations" | "content" | "staff";
const TABS: { id: Tab; roles: StaffUser["role"][]; icon: typeof BarChart3 }[] = [
  { id: "overview", roles: ["admin", "editor", "expert"], icon: BarChart3 },
  { id: "questions", roles: ["admin", "expert"], icon: MessageSquareText },
  { id: "market", roles: ["admin", "editor"], icon: Store },
  { id: "experts", roles: ["admin", "editor"], icon: UserCog },
  { id: "translations", roles: ["admin", "editor", "translator"], icon: Languages },
  { id: "content", roles: ["admin", "editor", "expert"], icon: BookCheck },
  { id: "staff", roles: ["admin"], icon: Users },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-gray-800">
      {label}
      <div className="mt-1 font-normal">{children}</div>
    </label>
  );
}

function SignIn() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => staff.login(username, password),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["staff-me"] }),
  });
  return (
    <Card className="mx-auto max-w-md !p-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
        className="space-y-3"
        data-testid="admin-login"
      >
        <h2 className="text-xl font-bold text-gray-900">{t("admin.signIn")}</h2>
        <p className="text-sm text-gray-600">{t("admin.signInLead")}</p>
        <Field label={t("admin.username")}>
          <input className={INPUT} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} data-testid="admin-username" />
        </Field>
        <Field label={t("admin.password")}>
          <input className={INPUT} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="admin-password" />
        </Field>
        {login.isError && <ErrorBanner error={login.error} />}
        <Button type="submit" disabled={login.isPending} data-testid="admin-submit">
          {t("admin.signIn")}
        </Button>
      </form>
    </Card>
  );
}

function Overview() {
  const { t } = useI18n();
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: staff.stats });
  if (stats.isPending) return <Skeleton className="h-40 w-full" />;
  if (stats.isError) return <ErrorBanner error={stats.error} />;
  const s = stats.data;
  const tiles = [
    [t("admin.savedScans"), s.saved_scans],
    [t("admin.feedbackRight"), s.feedback.correct],
    [t("admin.feedbackWrong"), s.feedback.incorrect],
    [t("admin.openQuestions"), s.consultations.open ?? 0],
    [t("admin.prices"), s.market_prices],
    [t("admin.experts"), s.experts],
  ] as const;
  return (
    <div className="space-y-4" data-testid="admin-overview">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-brand-50 p-3">
            <dt className="text-xs text-gray-600">{label}</dt>
            <dd className="text-2xl font-bold text-brand-900 latin">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="font-bold text-gray-900">{t("admin.liveCounters")}</h3>
        <p className="text-xs text-gray-500">{t("admin.liveSince", { time: new Date(s.live.since).toLocaleString() })}</p>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2" data-testid="admin-counters">
          {Object.entries(s.live.counts).map(([name, count]) => (
            <li key={name} className="flex justify-between rounded-lg bg-gray-50 px-3 py-1.5 latin">
              <span>{name}</span>
              <strong>{count}</strong>
            </li>
          ))}
          {Object.keys(s.live.counts).length === 0 && <li className="text-gray-600">{t("admin.noCounters")}</li>}
        </ul>
      </div>
      <div>
        <h3 className="font-bold text-gray-900">{t("admin.scansByStatus")}</h3>
        <ul className="mt-1 text-sm latin">
          {Object.entries(s.saved_scans_by_status).map(([status, count]) => (
            <li key={status}>
              {status}: {count}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Questions() {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("open");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const questions = useQuery({ queryKey: ["admin-questions", status], queryFn: () => staff.questions(status || undefined) });
  const answer = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => staff.answer(id, text),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-questions"] }),
  });
  return (
    <div className="space-y-3" data-testid="admin-questions">
      <select className={`${INPUT} max-w-xs`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t("admin.status")}>
        <option value="open">{t("experts.status.open")}</option>
        <option value="answered">{t("experts.status.answered")}</option>
        <option value="">{t("admin.all")}</option>
      </select>
      {(questions.data?.items ?? []).length === 0 && <p className="text-sm text-gray-600">{t("admin.noQuestions")}</p>}
      {(questions.data?.items ?? []).map((q) => (
        <div key={q.id} className="rounded-xl border border-gray-200 p-4" data-testid="admin-question">
          <p className="text-xs text-gray-500">
            {formatDate(q.created_at, lang)} · {q.crop || "—"} · {q.district || "—"} {q.contact && `· ${t("experts.contact")}: ${q.contact}`}
          </p>
          <p className="mt-1 whitespace-pre-line font-semibold text-gray-900">{q.question}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {q.photos.map((pid) => (
              <img key={pid} src={`/api/consultations/${q.id}/photos/${pid}`} alt="" className="h-24 w-24 rounded-lg object-cover" />
            ))}
          </div>
          {q.answer ? (
            <p className="mt-2 rounded-lg bg-brand-50 p-2 text-sm">
              <BadgeCheck className="me-1 inline h-4 w-4 text-brand-700" aria-hidden="true" />
              {q.answer} — {q.answered_by}
            </p>
          ) : (
            <form
              className="mt-2 flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                const text = (drafts[q.id] ?? "").trim();
                if (text.length >= 5) answer.mutate({ id: q.id, text });
              }}
            >
              <textarea className={INPUT} rows={2} value={drafts[q.id] ?? ""} onChange={(e) => setDrafts({ ...drafts, [q.id]: e.target.value })} placeholder={t("admin.answerHint")} data-testid="admin-answer" />
              <Button type="submit" disabled={answer.isPending} data-testid="admin-answer-send">
                {t("admin.sendAnswer")}
              </Button>
            </form>
          )}
        </div>
      ))}
      {answer.isError && <ErrorBanner error={answer.error} />}
    </div>
  );
}

function MarketAdmin() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const empty = { crop: "", market: "", district: "", price: "", unit: "per kg", observed_on: new Date().toISOString().slice(0, 10), source: "", source_url: "" };
  const [form, setForm] = useState(empty);
  const prices = useQuery({ queryKey: ["market", ""], queryFn: () => community.market() });
  const add = useMutation({
    mutationFn: () => staff.addPrice({ ...form, price: Number(form.price) }),
    onSuccess: () => {
      setForm(empty);
      void queryClient.invalidateQueries({ queryKey: ["market"] });
    },
  });
  const remove = useMutation({ mutationFn: staff.deletePrice, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["market"] }) });
  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate();
  }
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  return (
    <div className="space-y-4" data-testid="admin-market">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
        <Field label={t("farm.crop")}>
          <input className={INPUT} required value={form.crop} onChange={set("crop")} data-testid="price-crop" />
        </Field>
        <Field label={t("admin.market")}>
          <input className={INPUT} required value={form.market} onChange={set("market")} data-testid="price-market" />
        </Field>
        <Field label={t("farm.district")}>
          <select className={INPUT} value={form.district} onChange={set("district")}>
            <option value="">—</option>
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("admin.date")}>
          <input className={INPUT} type="date" required value={form.observed_on} onChange={set("observed_on")} />
        </Field>
        <Field label={t("admin.price")}>
          <input className={INPUT} type="number" min={0} step="any" required value={form.price} onChange={set("price")} data-testid="price-value" />
        </Field>
        <Field label={t("admin.unit")}>
          <input className={INPUT} required value={form.unit} onChange={set("unit")} />
        </Field>
        <Field label={t("market.source")}>
          <input className={INPUT} required minLength={3} value={form.source} onChange={set("source")} placeholder={t("admin.sourceHint")} data-testid="price-source" />
        </Field>
        <Field label={t("admin.sourceLink")}>
          <input className={INPUT} type="url" value={form.source_url} onChange={set("source_url")} />
        </Field>
        <Button type="submit" disabled={add.isPending} className="sm:col-span-4 sm:w-fit" data-testid="price-save">
          {t("admin.addPrice")}
        </Button>
      </form>
      {add.isError && <ErrorBanner error={add.error} />}
      <ul className="divide-y divide-gray-100 text-sm">
        {(prices.data?.history ?? []).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 py-2">
            <span className="font-semibold">{p.observed_on}</span>
            <span>
              {p.crop} · {p.market}
            </span>
            <span className="latin">
              {p.currency} {p.price} {p.unit}
            </span>
            <span className="text-gray-500">{p.source}</span>
            <button type="button" className="ms-auto text-red-700 underline" onClick={() => remove.mutate(p.id)}>
              {t("farm.delete")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExpertsAdmin() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const empty = { name: "", title: "", organisation: "", district: "", phone: "", email: "", languages: "", verification: "" };
  const [form, setForm] = useState(empty);
  const experts = useQuery({ queryKey: ["experts", ""], queryFn: () => community.experts() });
  const add = useMutation({
    mutationFn: () => staff.addExpert(form),
    onSuccess: () => {
      setForm(empty);
      void queryClient.invalidateQueries({ queryKey: ["experts"] });
    },
  });
  const remove = useMutation({ mutationFn: staff.removeExpert, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["experts"] }) });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  return (
    <div className="space-y-4" data-testid="admin-experts">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
        className="grid gap-3 sm:grid-cols-3"
      >
        <Field label={t("admin.name")}>
          <input className={INPUT} required minLength={3} value={form.name} onChange={set("name")} data-testid="expert-name" />
        </Field>
        <Field label={t("admin.title")}>
          <input className={INPUT} value={form.title} onChange={set("title")} />
        </Field>
        <Field label={t("admin.organisation")}>
          <input className={INPUT} value={form.organisation} onChange={set("organisation")} />
        </Field>
        <Field label={t("farm.district")}>
          <select className={INPUT} required value={form.district} onChange={set("district")} data-testid="expert-district">
            <option value="">—</option>
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("admin.phone")}>
          <input className={INPUT} value={form.phone} onChange={set("phone")} data-testid="expert-phone" />
        </Field>
        <Field label={t("admin.email")}>
          <input className={INPUT} type="email" value={form.email} onChange={set("email")} />
        </Field>
        <div className="sm:col-span-3">
          <Field label={t("admin.verification")}>
            <input className={INPUT} required minLength={10} value={form.verification} onChange={set("verification")} placeholder={t("admin.verificationHint")} data-testid="expert-verification" />
          </Field>
        </div>
        <Button type="submit" disabled={add.isPending} className="sm:w-fit" data-testid="expert-save">
          {t("admin.addExpert")}
        </Button>
      </form>
      {add.isError && <ErrorBanner error={add.error} />}
      <ul className="divide-y divide-gray-100 text-sm">
        {(experts.data?.items ?? []).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-x-3 py-2">
            <span className="font-semibold">{e.name}</span>
            <span>{e.district}</span>
            <span className="text-gray-500">{e.verification}</span>
            <button type="button" className="ms-auto text-red-700 underline" onClick={() => remove.mutate(e.id)}>
              {t("admin.hide")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Translations({ user }: { user: StaffUser }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [lang, setLang] = useState("scl");
  const [filter, setFilter] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const rows = useQuery({ queryKey: ["admin-translations", lang], queryFn: () => staff.translations(lang) });
  const byKey = useMemo(() => new Map((rows.data?.items ?? []).map((r) => [r.key, r])), [rows.data]);
  const keys = Object.keys(en)
    .filter((k) => !k.startsWith("_meta") && (k.includes(filter) || (en as Record<string, string>)[k].toLowerCase().includes(filter.toLowerCase())))
    .slice(0, 40);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-translations", lang] });
  const propose = useMutation({ mutationFn: ({ key, value }: { key: string; value: string }) => staff.propose(lang, key, value), onSuccess: refresh });
  const review = useMutation({ mutationFn: ({ key, approve }: { key: string; approve: boolean }) => staff.review(lang, key, approve), onSuccess: refresh });
  const canReview = user.role === "admin" || user.role === "editor";
  return (
    <div className="space-y-3" data-testid="admin-translations">
      <p className="text-sm text-gray-600">{t("admin.translationsLead")}</p>
      <div className="flex flex-wrap gap-2">
        <select className={`${INPUT} max-w-[12rem]`} value={lang} onChange={(e) => setLang(e.target.value)} data-testid="translation-lang">
          <option value="scl">Shina (scl)</option>
          <option value="bft">Balti (bft)</option>
          <option value="ur">Urdu (ur)</option>
        </select>
        <input className={`${INPUT} max-w-xs`} value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("admin.searchKeys")} data-testid="translation-filter" />
      </div>
      <ul className="divide-y divide-gray-100">
        {keys.map((key) => {
          const row = byKey.get(key);
          return (
            <li key={key} className="grid gap-2 py-3 lg:grid-cols-[14rem_1fr_1.2fr_auto] lg:items-center" data-testid="translation-row">
              <code className="text-xs text-gray-500 latin">{key}</code>
              <span className="text-sm text-gray-900">{(en as Record<string, string>)[key]}</span>
              <input
                className={`${INPUT} urdu`}
                dir="rtl"
                value={drafts[key] ?? row?.value ?? ""}
                onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })}
                aria-label={`${key} (${lang})`}
              />
              <span className="flex flex-wrap items-center gap-2 text-xs">
                {row && <span className={`rounded-full px-2 py-0.5 font-bold ${row.status === "reviewed" ? "bg-brand-100 text-brand-800" : "bg-amber-100 text-amber-900"}`}>{t(`admin.tstatus.${row.status}`)}</span>}
                <Button variant="secondary" onClick={() => (drafts[key] ?? "").trim() && propose.mutate({ key, value: drafts[key] })} data-testid="translation-propose">
                  {t("admin.propose")}
                </Button>
                {canReview && row?.status === "draft" && row.author !== user.username && (
                  <>
                    <Button onClick={() => review.mutate({ key, approve: true })} data-testid="translation-approve">
                      {t("admin.approve")}
                    </Button>
                    <Button variant="ghost" onClick={() => review.mutate({ key, approve: false })}>
                      {t("admin.reject")}
                    </Button>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {(propose.isError || review.isError) && <ErrorBanner error={propose.error ?? review.error} />}
    </div>
  );
}

function ContentReviews() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const items = useQuery({ queryKey: ["admin-content"], queryFn: staff.content });
  const mark = useMutation({
    mutationFn: ({ item, note }: { item: string; note: string }) => staff.reviewContent(item, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-content"] }),
  });
  return (
    <div className="space-y-2" data-testid="admin-content">
      <p className="text-sm text-gray-600">{t("admin.contentLead")}</p>
      <ul className="divide-y divide-gray-100">
        {(items.data?.items ?? []).map((item) => (
          <li key={item.item} className="grid gap-2 py-2 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
            <span className="text-sm font-semibold text-gray-900">
              {item.title}
              <span className="block text-xs font-normal text-gray-500">
                {item.reviewed_by ? t("admin.reviewedBy", { name: item.reviewed_by }) : t("admin.notReviewed")} · {item.sources.length} {t("admin.sources")}
              </span>
            </span>
            <input className={INPUT} value={notes[item.item] ?? item.note} onChange={(e) => setNotes({ ...notes, [item.item]: e.target.value })} placeholder={t("admin.noteHint")} />
            <Button variant="secondary" onClick={() => mark.mutate({ item: item.item, note: notes[item.item] ?? item.note })}>
              {t("admin.markReviewed")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StaffAdmin({ me }: { me: StaffUser }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const empty = { username: "", name: "", role: "expert", password: "" };
  const [form, setForm] = useState(empty);
  const users = useQuery({ queryKey: ["admin-users"], queryFn: staff.users });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-users"] });
  const add = useMutation({
    mutationFn: () => staff.addUser(form),
    onSuccess: () => {
      setForm(empty);
      void refresh();
    },
  });
  const toggle = useMutation({ mutationFn: (u: StaffUser) => staff.changeUser(u.id, { active: !u.active }), onSuccess: refresh });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  return (
    <div className="space-y-4" data-testid="admin-staff">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
        className="grid gap-3 sm:grid-cols-4"
      >
        <Field label={t("admin.username")}>
          <input className={INPUT} required minLength={3} value={form.username} onChange={set("username")} data-testid="staff-username" />
        </Field>
        <Field label={t("admin.name")}>
          <input className={INPUT} value={form.name} onChange={set("name")} />
        </Field>
        <Field label={t("admin.role")}>
          <select className={INPUT} value={form.role} onChange={set("role")} data-testid="staff-role">
            {Object.keys(users.data?.roles ?? { expert: "" }).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("admin.tempPassword")}>
          <input className={INPUT} type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={set("password")} data-testid="staff-password" />
        </Field>
        <Button type="submit" disabled={add.isPending} className="sm:w-fit" data-testid="staff-save">
          {t("admin.addStaff")}
        </Button>
      </form>
      {add.isError && <ErrorBanner error={add.error} />}
      <ul className="divide-y divide-gray-100 text-sm">
        {(users.data?.items ?? []).map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-3 py-2">
            <span className="font-semibold">{u.username}</span>
            <span>{u.name}</span>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold">{u.role}</span>
            {!u.active && <span className="text-xs text-red-700">{t("admin.inactive")}</span>}
            {u.id !== me.id && (
              <button type="button" className="ms-auto underline" onClick={() => toggle.mutate(u)}>
                {u.active ? t("admin.deactivate") : t("admin.activate")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["staff-me"], queryFn: staff.me, retry: false });
  const [tab, setTab] = useState<Tab | null>(null);
  const logout = useMutation({ mutationFn: staff.logout, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["staff-me"] }) });
  const signedOut = me.isError && me.error instanceof ApiError && me.error.status === 401;
  const user = me.data?.user;
  const tabs = user ? TABS.filter((x) => x.roles.includes(user.role)) : [];
  const active = tab && tabs.some((x) => x.id === tab) ? tab : tabs[0]?.id;
  return (
    <PageShell
      title={t("admin.title")}
      lead={user ? t("admin.signedInAs", { name: user.name || user.username, role: user.role }) : t("admin.lead")}
      actions={
        user && (
          <Button variant="secondary" onClick={() => logout.mutate()} data-testid="admin-logout">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {t("admin.signOut")}
          </Button>
        )
      }
    >
      {me.isPending && <Skeleton className="h-40 w-full" />}
      {(signedOut || (me.isError && !signedOut)) && (me.isError && !signedOut ? <ErrorBanner error={me.error} /> : <SignIn />)}
      {user && (
        <>
          <div className="flex flex-wrap gap-2" role="tablist">
            {tabs.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active === id}
                onClick={() => setTab(id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold ${active === id ? "bg-brand-700 text-white" : "bg-white text-gray-800"}`}
                data-testid={`admin-tab-${id}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t(`admin.tab.${id}`)}
              </button>
            ))}
          </div>
          <Card className="!p-5">
            {active === "overview" && <Overview />}
            {active === "questions" && <Questions />}
            {active === "market" && <MarketAdmin />}
            {active === "experts" && <ExpertsAdmin />}
            {active === "translations" && <Translations user={user} />}
            {active === "content" && <ContentReviews />}
            {active === "staff" && <StaffAdmin me={user} />}
          </Card>
        </>
      )}
    </PageShell>
  );
}
