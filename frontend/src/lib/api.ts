/* Typed client for the CropDoc GB API (see docs/api.md). */

export type Status = "confident" | "low_confidence" | "not_a_leaf_or_unsupported_crop" | "retake_photo";

export interface Bilingual {
  en: string;
  ur: string;
}

export interface BilingualList {
  en: string[];
  ur: string[];
}

export type RiskLevel = "low" | "medium" | "high" | "none" | "";

/** Bilingual knowledge for one class (from the knowledge base, never measured from the photo). */
export interface DiseaseReport {
  id: string;
  crop: Bilingual;
  name: Bilingual;
  category: string;
  healthy: boolean;
  pathogen: string;
  description: Bilingual;
  risk_level: RiskLevel;
  risk_reason: Bilingual;
  symptoms_early: BilingualList;
  symptoms_advanced: BilingualList;
  spread: Bilingual;
  causes: BilingualList;
  immediate_actions: BilingualList;
  prevention: BilingualList;
  treatment_categories: BilingualList;
  call_expert_when: BilingualList;
  extension_fallback: Bilingual;
  sources: string[];
  needs_review: boolean;
  urdu_needs_review: boolean;
}

export interface QualityReport {
  checked: boolean;
  ok: boolean;
  issues: ("no_leaf" | "too_dark" | "too_bright" | "blurry")[];
  brightness?: number | null;
  sharpness?: number | null;
  leaf_fraction?: number | null;
}

export interface Health {
  status: "ok";
  app_version: string;
  model_loaded: boolean;
  model_version: string | null;
  reason: string | null;
  num_classes: number;
  metrics: Record<string, number | string>;
  thresholds_provisional: boolean | null;
  /** True on serverless hosts (Vercel) where saved scans can disappear and are shared by all visitors. */
  temporary_storage?: boolean;
}

export interface ClassInfo {
  id: string;
  crop: string;
  disease: string;
  healthy: boolean;
}

export interface ModelInfo {
  model_loaded: boolean;
  model_version: string | null;
  classes: ClassInfo[];
  crops: string[];
  districts: string[];
  model_card: Record<string, unknown> & {
    metrics?: Record<string, number | string>;
    data?: { sizes?: Record<string, number> };
    architecture?: string;
    limitations?: string[];
  };
  calibration: Record<string, unknown>;
}

export interface TopPrediction {
  class_id: string;
  crop: string;
  disease: string;
  probability: number;
}

export interface PredictResponse {
  scan_id: string | null;
  saved: boolean;
  status: Status;
  class_id: string;
  crop: string;
  disease: string;
  healthy: boolean;
  confidence: number;
  top3: TopPrediction[];
  disease_info: {
    id: string;
    description: string;
    category: string;
    recommendations: string[];
    needs_review: boolean;
    report?: DiseaseReport | null;
  };
  gradcam_png: string;
  heatmap_png: string;
  model_view_jpeg: string;
  scores: Record<string, number>;
  thresholds: { min_confidence: number; max_energy: number | null; provisional: boolean; source: string };
  quality?: QualityReport;
  crop_hint: string | null;
  district: string | null;
  model_version: string;
  /** When the server analysed the photo (ISO 8601, UTC). */
  scanned_at?: string;
  disclaimer: string;
}

export interface LivePredictResponse {
  status: Status;
  class_id: string;
  crop: string;
  disease: string;
  healthy: boolean;
  confidence: number;
  top3: TopPrediction[];
  disease_info: PredictResponse["disease_info"];
  heatmap_png: string;
  quality?: QualityReport;
  crop_hint: string | null;
  model_version: string;
  inference_ms: number;
  disclaimer: string;
}

export interface NetworkInfo {
  phone_mode: boolean;
  urls: string[];
}

export interface Feedback {
  correct: boolean;
  correct_class_id: string | null;
  created_at: string;
}

export interface ScanSummary {
  id: string;
  created_at: string;
  class_id: string;
  crop: string;
  disease: string;
  confidence: number;
  status: Status;
  district: string | null;
  thumbnail_url: string;
  feedback: Feedback | null;
}

export interface ScanDetail extends ScanSummary {
  top3: TopPrediction[];
  crop_hint: string | null;
  model_version: string;
  image_url: string;
  gradcam_url: string | null;
}

export interface ScanPage {
  items: ScanSummary[];
  total: number;
  page: number;
  page_size: number;
}

export interface CountItem {
  key: string;
  label: string;
  count: number;
}

export interface Stats {
  total_scans: number;
  healthy_scans: number;
  diseased_scans: number;
  by_disease: CountItem[];
  by_week: CountItem[];
  by_district: CountItem[];
  feedback: { total: number; correct: number; incorrect: number };
  source: string;
}

export interface DiseaseSummary {
  id: string;
  crop: string;
  disease: string;
  category: string;
  description: string;
  needs_review: boolean;
  image: string | null;
}

export interface DiseaseDetail {
  id: string;
  crop: string;
  disease: string;
  category: string;
  pathogen: string;
  description: string;
  symptoms: string[];
  spread: string;
  most_affected_part: string;
  general_management: string[];
  sources: string[];
  needs_review: boolean;
  images: string[];
  report?: DiseaseReport;
}

export interface CropSummary {
  id: string;
  name: Bilingual;
  season: Bilingual;
  summary: Bilingual;
  scanner_supported: boolean;
  diseases: Bilingual[];
  /** "pending": no verified guidance yet (shown as PENDING, never invented). */
  status?: "ready" | "pending";
}

export interface CropDisease {
  name: Bilingual;
  symptoms: Bilingual;
  prevention: BilingualList;
}

export interface CropDetail extends Omit<CropSummary, "diseases" | "scanner_supported"> {
  diseases: CropDisease[];
  seasonal_care: BilingualList;
  scanner_classes: string[];
  scanner_diseases: { id: string; name: Bilingual }[];
  sources: string[];
  needs_review: boolean;
  status?: "ready" | "pending";
  meta: { scanner_note?: Bilingual; status?: string; gb_crops?: string[] };
}

export interface Tip {
  id: string;
  icon: string;
  title: Bilingual;
  body: Bilingual;
}

export interface WeatherDay {
  date: string;
  summary: Bilingual;
  temp_max: number | null;
  temp_min: number | null;
  precipitation_mm: number | null;
  precipitation_probability: number | null;
  wind_max_kmh?: number | null;
  wind_gusts_kmh?: number | null;
}

export interface Weather {
  available: boolean;
  reason?: string;
  place?: string | null;
  current?: { temperature: number | null; humidity: number | null; precipitation_mm: number | null; wind_kmh: number | null; summary: Bilingual };
  daily?: WeatherDay[];
  advisories?: Bilingual[];
  advisory_note?: Bilingual;
  attribution?: string;
  /** When the server fetched this forecast (seconds since 1970): shown as "last updated". */
  fetched_at?: number;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantReply {
  reply: string;
  language: "en" | "ur";
  mode: "ai" | "knowledge_base";
  model: string | null;
  notice: "ai_not_configured" | "ai_unavailable" | null;
  related: { kind: "disease" | "crop" | "tip"; id: string; title: Bilingual }[];
  sources: string[];
  disclaimer: string;
}

export interface AssistantStatus {
  ai_available: boolean;
  model: string | null;
  privacy: Bilingual;
}

export interface FieldSection {
  title: string;
  source: string;
  status: "ready" | "pending";
  data?: Record<string, unknown>;
  pending_reason?: string;
}

export interface FieldIntel {
  sections: Record<string, FieldSection>;
  ready: number;
  total: number;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error; // cancelled on purpose (e.g. live scanner stopped)
    throw new ApiError(0, "network");
  }
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* not JSON */
    }
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** POST a form with upload progress (0-1). fetch() cannot report upload progress, XMLHttpRequest can. */
function upload<T>(path: string, form: FormData, onProgress: (share: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onerror = () => reject(new ApiError(0, "network"));
    xhr.onload = () => {
      const body = xhr.response as { detail?: unknown } | null;
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else {
        const detail = body?.detail;
        reject(new ApiError(xhr.status, typeof detail === "string" ? detail : detail ? JSON.stringify(detail) : xhr.statusText));
      }
    };
    xhr.send(form);
  });
}

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const api = {
  health: () => request<Health>("/api/health"),
  model: () => request<ModelInfo>("/api/model"),
  predict: (file: File, options: { cropHint?: string; district?: string; save: boolean; onProgress?: (share: number) => void }) => {
    const form = new FormData();
    form.append("image", file);
    if (options.cropHint) form.append("crop_hint", options.cropHint);
    if (options.district) form.append("district", options.district);
    form.append("save", String(options.save));
    if (options.onProgress) return upload<PredictResponse>("/api/predict", form, options.onProgress);
    return request<PredictResponse>("/api/predict", { method: "POST", body: form });
  },
  predictLive: (frame: Blob, options: { cropHint?: string; signal?: AbortSignal }) => {
    const form = new FormData();
    form.append("image", frame, "frame.jpg");
    if (options.cropHint) form.append("crop_hint", options.cropHint);
    return request<LivePredictResponse>("/api/predict/live", { method: "POST", body: form, signal: options.signal });
  },
  network: () => request<NetworkInfo>("/api/network"),
  scans: (params: {
    q?: string;
    disease?: string;
    district?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    page_size?: number;
  }) => request<ScanPage>(`/api/scans${query(params)}`),
  scan: (id: string) => request<ScanDetail>(`/api/scans/${encodeURIComponent(id)}`),
  deleteScan: (id: string) => request<void>(`/api/scans/${encodeURIComponent(id)}`, { method: "DELETE" }),
  feedback: (id: string, body: { correct: boolean; correct_class_id?: string }) =>
    request<Feedback>(`/api/scans/${encodeURIComponent(id)}/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  stats: () => request<Stats>("/api/stats"),
  diseases: (params: { crop?: string; q?: string }) =>
    request<{ items: DiseaseSummary[]; crops: string[] }>(`/api/diseases${query(params)}`),
  disease: (id: string) => request<DiseaseDetail>(`/api/diseases/${encodeURIComponent(id)}`),
  fieldIntel: () => request<FieldIntel>("/api/field-intelligence"),
  crops: () => request<{ items: CropSummary[]; meta: { scanner_note?: Bilingual; gb_crops?: string[] } }>("/api/crops"),
  crop: (id: string) => request<CropDetail>(`/api/crops/${encodeURIComponent(id)}`),
  tips: () => request<{ items: Tip[]; meta: { sources: string[] } }>("/api/tips"),
  weather: (params: { district?: string; lat?: number; lon?: number; days?: number }) => request<Weather>(`/api/weather${query(params)}`),
  assistantStatus: () => request<AssistantStatus>("/api/assistant/status"),
  assistantChat: (messages: ChatTurn[], classId?: string) =>
    request<AssistantReply>("/api/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, class_id: classId || undefined }),
    }),
  contribute: (file: File, label: string, consent: boolean, district?: string) => {
    const form = new FormData();
    form.append("image", file);
    form.append("label", label);
    form.append("consent", String(consent));
    if (district) form.append("district", district);
    return request<{ saved: boolean; id: string }>("/api/contribute", { method: "POST", body: form });
  },
};

// ------------------------------------------------------------------------------------------------ community + admin
export interface MarketPriceItem {
  id: number;
  crop: string;
  market: string;
  district: string;
  price: number;
  unit: string;
  currency: string;
  observed_on: string;
  source: string;
  source_url: string;
}

export interface ExpertItem {
  id: number;
  name: string;
  title: string;
  organisation: string;
  district: string;
  phone: string;
  email: string;
  languages: string;
  verification: string;
  verified_on: string;
}

export interface ConsultationItem {
  id: string;
  district: string;
  crop: string;
  question: string;
  status: "open" | "answered" | "closed";
  answer: string;
  answered_by: string;
  created_at: string;
  answered_at: string | null;
  photos: string[];
  contact?: string;
}

export interface StaffUser {
  id: number;
  username: string;
  name: string;
  role: "admin" | "editor" | "expert" | "translator";
  active: boolean;
}

export interface AdminStats {
  saved_scans: number;
  saved_scans_by_status: Record<string, number>;
  saved_scans_per_day: { day: string; count: number }[];
  feedback: { correct: number; incorrect: number };
  consultations: Record<string, number>;
  market_prices: number;
  experts: number;
  translations: Record<string, number>;
  live: { since: string; counts: Record<string, number> };
}

export interface ContentItem {
  item: string;
  title: string;
  sources: string[];
  needs_review: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
  note: string;
}

export interface TranslationRow {
  key: string;
  value: string;
  status: "draft" | "reviewed";
  author: string;
  reviewer: string | null;
}

const STAFF = { "Content-Type": "application/json", "X-Requested-With": "CropDoc" };
const staffPost = <T,>(path: string, body: unknown) => request<T>(path, { method: "POST", headers: STAFF, body: JSON.stringify(body) });

export const community = {
  market: (crop?: string) =>
    request<{ latest: MarketPriceItem[]; history: MarketPriceItem[]; crops: string[]; note: string }>(`/api/market${query({ crop })}`),
  experts: (district?: string) => request<{ items: ExpertItem[] }>(`/api/experts${query({ district })}`),
  myQuestions: (farmKey: string) => request<{ items: ConsultationItem[] }>("/api/consultations", { headers: { "X-Farm-Key": farmKey } }),
  ask: (farmKey: string, fields: { question: string; crop: string; district: string; contact: string }, photos: Blob[]) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    photos.forEach((photo, i) => form.append("photos", new File([photo], `photo-${i + 1}.jpg`, { type: "image/jpeg" })));
    return request<ConsultationItem>("/api/consultations", { method: "POST", body: form, headers: { "X-Farm-Key": farmKey } });
  },
};

export const staff = {
  me: () => request<{ user: StaffUser; roles: Record<string, string> }>("/api/auth/me"),
  login: (username: string, password: string) => staffPost<{ user: StaffUser }>("/api/auth/login", { username, password }),
  logout: () => staffPost<{ ok: boolean }>("/api/auth/logout", {}),
  stats: () => request<AdminStats>("/api/admin/stats"),
  users: () => request<{ items: StaffUser[]; roles: Record<string, string> }>("/api/admin/users"),
  addUser: (body: { username: string; name: string; role: string; password: string }) => staffPost<StaffUser>("/api/admin/users", body),
  changeUser: (id: number, body: { active?: boolean; password?: string }) => staffPost<StaffUser>(`/api/admin/users/${id}`, body),
  addPrice: (body: Record<string, unknown>) => staffPost<MarketPriceItem>("/api/admin/market", body),
  deletePrice: (id: number) => request<{ ok: boolean }>(`/api/admin/market/${id}`, { method: "DELETE", headers: STAFF }),
  addExpert: (body: Record<string, unknown>) => staffPost<ExpertItem>("/api/admin/experts", body),
  removeExpert: (id: number) => request<{ ok: boolean }>(`/api/admin/experts/${id}`, { method: "DELETE", headers: STAFF }),
  questions: (status?: string) => request<{ items: ConsultationItem[] }>(`/api/admin/consultations${query({ status })}`),
  answer: (id: string, answer: string) => staffPost<ConsultationItem>(`/api/admin/consultations/${id}/answer`, { answer }),
  translations: (lang: string) => request<{ items: TranslationRow[] }>(`/api/admin/translations/${lang}`),
  propose: (lang: string, key: string, value: string) => staffPost<{ status: string }>("/api/admin/translations", { lang, key, value }),
  review: (lang: string, key: string, approve: boolean) => staffPost<{ status: string }>("/api/admin/translations/review", { lang, key, approve }),
  content: () => request<{ items: ContentItem[] }>("/api/admin/content"),
  reviewContent: (item: string, note: string) => staffPost<{ reviewed_by: string }>("/api/admin/content/review", { item, note }),
};
