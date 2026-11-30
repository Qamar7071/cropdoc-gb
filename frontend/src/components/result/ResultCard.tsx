/* Plant Analysis Report: the model's answer + bilingual (English/Urdu) knowledge, side by side.
   Variants: healthy, disease detected, not sure, not recognised, and "please take another photo". */
import {
  AlertOctagon,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  ClipboardList,
  CloudRain,
  Download,
  FileSearch,
  Leaf,
  Lightbulb,
  PhoneCall,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Stethoscope,
  Zap,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";

import { useI18n } from "../../i18n";
import type { PredictResponse } from "../../lib/api";
import { percent, probability } from "../../lib/format";
import { reportFileName, reportPdf, saveFile } from "../../lib/pdf";
import { useDistrict } from "../../state/district";
import { BiHeading, BiList, BiText, RetakeAdvice, ReviewNote, RiskBadge, StatusPill, viewOf } from "../report/Bilingual";
import { Button, Card, Disclaimer, ErrorBanner, Skeleton } from "../ui";
import { FeedbackControl } from "./FeedbackControl";
import { GradcamViewer } from "./GradcamViewer";
import { TopPredictions } from "./TopPredictions";

interface Props {
  result: PredictResponse | null;
  previewUrl: string | null;
  loading: boolean;
  error: unknown;
  onSave?: () => void;
  saving?: boolean;
  /** "Scan another plant": clears the current photo and result. */
  onReset?: () => void;
  /** Upload progress 0-1 while the photo is being sent (null = unknown / done). */
  uploadProgress?: number | null;
}

function Row({ label, labelUr, children }: { label: string; labelUr: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-gray-100 py-2.5 last:border-0 sm:grid-cols-[11rem_1fr] sm:gap-3">
      <dt className="text-sm font-semibold text-gray-600">
        <span lang="en">{label}</span> <span aria-hidden="true">/</span>{" "}
        <span lang="ur" dir="rtl" className="urdu">{labelUr}</span>
      </dt>
      <dd className="text-gray-900">{children}</dd>
    </div>
  );
}

export function ResultCard({ result, previewUrl, loading, error, onSave, saving, onReset, uploadProgress }: Props) {
  const { t, crop, lang } = useI18n();
  const { district } = useDistrict();
  const [copied, setCopied] = useState(false);
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "failed">("idle");
  const reportRef = useRef<HTMLDivElement>(null);
  const report = result?.disease_info.report ?? null;
  const view = result ? viewOf(result.status, result.healthy) : null;
  const showsDisease = view === "healthy" || view === "disease" || view === "unsure";

  const scannedAt = result?.scanned_at ? new Date(result.scanned_at) : null;

  async function makePdf(): Promise<File | null> {
    if (!result || !reportRef.current) return null;
    setPdfState("busy");
    try {
      const when = scannedAt ?? new Date();
      const blob = await reportPdf(reportRef.current, `CropDoc GB: ${result.disease} (${result.crop})`);
      setPdfState("idle");
      return new File([blob], reportFileName(result.crop, result.disease, when), { type: "application/pdf" });
    } catch {
      setPdfState("failed");
      return null;
    }
  }

  async function downloadPdf() {
    const file = await makePdf();
    if (file) saveFile(file, file.name);
  }

  async function share() {
    if (!result) return;
    const name = report ? `${report.name.en} / ${report.name.ur}` : result.disease;
    const text = `CropDoc GB: ${name} (${result.crop}), ${t("result.confidence")} ${percent(result.confidence)}. ${result.disclaimer}`;
    // phones that can share files (WhatsApp, Bluetooth…) get the PDF report itself
    if (typeof navigator.canShare === "function" && navigator.share) {
      const probe = new File([""], "report.pdf", { type: "application/pdf" });
      if (navigator.canShare({ files: [probe] })) {
        const file = await makePdf();
        if (file) {
          try {
            await navigator.share({ files: [file], title: "CropDoc GB", text });
            return;
          } catch {
            /* cancelled: fall back to text */
          }
        }
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "CropDoc GB", text });
        return;
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    await navigator.clipboard?.writeText(text);
    setCopied(true);
  }

  return (
    <Card className="print-card" aria-live="polite" data-testid="result-card">
      <div ref={reportRef} className="bg-white">
      <div className="print-only mb-4">
        <h1 className="text-2xl font-bold">{t("result.reportTitle")}</h1>
        <p className="text-sm">
          {t("result.reportDate")}: {new Date().toLocaleString(lang === "ur" ? "ur-PK" : "en-GB")} {district && `· ${district}`}
        </p>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-white" aria-hidden="true">
          <ClipboardList className="h-6 w-6" />
        </span>
        <h2 className="flex flex-1 flex-wrap items-baseline gap-x-3 text-xl font-bold text-gray-900 sm:text-2xl">
          <span lang="en">{t("report.title")}</span>
          <span lang="ur" dir="rtl" className="urdu text-lg font-semibold text-gray-700">پودے کی تجزیاتی رپورٹ</span>
        </h2>
        {result && view !== "retake" && (
          <span
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold ${view === "unsure" || view === "unsupported" ? "bg-amber-100 text-amber-900" : "bg-brand-100 text-brand-800"}`}
            data-testid="confidence-badge"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            {t("result.confidence")}: <span dir="ltr" className="latin">{probability(result.confidence)}</span>
          </span>
        )}
      </div>

      {loading && (
        <div className="space-y-4" data-testid="result-loading">
          {uploadProgress != null && uploadProgress < 1 ? (
            <div data-testid="upload-progress">
              <p className="text-sm font-semibold text-brand-800">{t("upload.uploading", { n: Math.round(uploadProgress * 100) })}</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(uploadProgress * 100)}>
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.round(uploadProgress * 100)}%` }} />
              </div>
            </div>
          ) : (
            <p className="text-sm font-semibold text-brand-800">{t("result.analyzing")}</p>
          )}
          <div className="grid gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <Skeleton className="aspect-square w-full" />
            <div className="space-y-3">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </div>
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!loading && error != null && <ErrorBanner error={error} />}

      {!loading && error == null && !result && (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 px-6 py-16 text-center text-gray-600" data-testid="result-empty">
          <Leaf className="mb-3 h-10 w-10 text-brand-600" aria-hidden="true" />
          <p className="max-w-sm">{t("result.empty")}</p>
        </div>
      )}

      {!loading && error == null && result && view && (
        <div className="space-y-5">
          {!showsDisease && <StatusPill view={view} />}

          {view === "retake" && <RetakeAdvice issues={result.quality?.issues ?? []} />}

          {(view === "unsure" || view === "unsupported") && (
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 ${view === "unsupported" ? "border-red-200 bg-red-50 text-red-950" : "border-amber-300 bg-amber-50 text-amber-950"}`}
              role="alert"
              data-testid="uncertain-warning"
            >
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="flex-1">
                <p className="font-bold">{view === "unsupported" ? t("result.unsupported") : t("result.lowConfidence")}</p>
                <p className="mt-1 text-sm">{view === "unsupported" ? t("result.unsupportedBody") : t("result.lowConfidenceBody")}</p>
                <p lang="ur" dir="rtl" className="urdu mt-1 text-right text-sm">
                  {view === "unsupported"
                    ? "یہ پتا اسکینر کے لیے اجنبی ہے: ہو سکتا ہے یہ ایسی فصل ہو جسے اسکینر نہیں جانتا (مثلاً خوبانی یا اخروٹ)۔ اگر یہ معاون فصلوں میں سے ہے تو فصل منتخب کر کے دوبارہ اسکین کریں، ورنہ زرعی ماہر سے مشورہ کریں۔"
                    : "ماڈل کو اس تصویر پر یقین نہیں۔ دن کی روشنی میں ایک پتے کی صاف قریبی تصویر لیں، یا پتا کسی ماہر کو دکھائیں۔"}
                </p>
              </div>
            </div>
          )}

          {showsDisease && (
            <div className="grid gap-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              {previewUrl && <img src={previewUrl} alt={t("upload.preview")} className="aspect-square w-full rounded-xl object-cover shadow-sm" />}
              <dl className={`rounded-xl border px-4 ${view === "unsure" ? "border-gray-200 bg-gray-50" : "border-brand-100 bg-brand-50/60"} ${previewUrl ? "" : "md:col-span-2"}`} data-testid="report-table">
                <Row label="Plant" labelUr="پودا">
                  <span className="me-3">{report?.crop.en || crop(result.crop)}</span>
                  {report?.crop.ur && <span lang="ur" dir="rtl" className="urdu inline-block text-gray-700">{report.crop.ur}</span>}
                </Row>
                <Row label={view === "unsure" ? "Possible disease" : "Disease"} labelUr={view === "unsure" ? "ممکنہ بیماری" : "بیماری"}>
                  <span className="block text-lg font-bold" data-testid="disease-name">{result.disease}</span>
                  {report?.name.ur && <span lang="ur" dir="rtl" className="urdu block text-right text-lg font-semibold text-gray-800 sm:text-left">{report.name.ur}</span>}
                </Row>
                {report?.pathogen && !report.healthy && (
                  <Row label="Cause (scientific name)" labelUr="سبب (سائنسی نام)">
                    <span className="latin italic" data-testid="pathogen">{report.pathogen}</span>
                  </Row>
                )}
                <Row label="Status" labelUr="صورتحال">
                  <StatusPill view={view} />
                </Row>
                <Row label="Confidence" labelUr="تشخیص کا اعتماد">
                  <span dir="ltr" className="latin font-semibold">{probability(result.confidence)}</span>
                  <span className="ms-2 text-xs text-gray-500">{t("report.confidenceNote")}</span>
                </Row>
                {report?.risk_level && (
                  <Row label="Disease risk (general)" labelUr="بیماری کا عمومی خطرہ">
                    <RiskBadge level={report.risk_level} reason={report.risk_reason} compact />
                    <p className="mt-1 text-xs text-gray-500">{t("report.riskNote")}</p>
                  </Row>
                )}
                {scannedAt && (
                  <Row label="Scanned" labelUr="اسکین کا وقت">
                    <span data-testid="scanned-at">{scannedAt.toLocaleString(lang === "ur" ? "ur-PK" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                  </Row>
                )}
              </dl>
            </div>
          )}

          {showsDisease && report && (
            <>
              <BiText text={report.description} />
              {report.risk_level && report.risk_level !== "none" && <RiskBadge level={report.risk_level} reason={report.risk_reason} />}
              <section className="space-y-2" data-testid="report-symptoms">
                <BiHeading en="Symptoms" ur="علامات" icon={<Stethoscope className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                <BiList list={{ en: [...report.symptoms_early.en, ...report.symptoms_advanced.en], ur: [...report.symptoms_early.ur, ...report.symptoms_advanced.ur] }} />
              </section>
              {report.causes.en.length > 0 && (
                <section className="space-y-2" data-testid="report-causes">
                  <BiHeading en="Possible causes" ur="بیماری کی وجوہات" icon={<FileSearch className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                  <BiList list={report.causes} />
                </section>
              )}
              {!report.healthy && (report.spread.en || report.spread.ur) && (
                <section className="space-y-2" data-testid="report-conditions">
                  <BiHeading en="Weather and conditions that favour it" ur="کن حالات میں پھیلتی ہے" icon={<CloudRain className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                  <BiText text={report.spread} />
                </section>
              )}
              <section className="space-y-2 rounded-xl border border-gray-100 bg-white p-4 shadow-sm" data-testid="report-actions">
                <BiHeading en="Recommended actions" ur="تجویز کردہ اقدامات" icon={<Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />} />
                <BiList list={report.immediate_actions} bullet="✓" />
                {!report.healthy && <BiText className="rounded-lg bg-brand-50 p-3 text-sm font-semibold" text={report.extension_fallback} />}
                <ReviewNote urdu={report.urdu_needs_review} />
              </section>
              {!report.healthy && (
                <details className="group rounded-xl border border-gray-200 bg-white p-4" data-testid="report-more">
                  <summary className="flex cursor-pointer items-center gap-2 font-bold text-gray-900">
                    <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />
                    <span>Prevention, safe treatment, expert help</span>
                    <span lang="ur" dir="rtl" className="urdu font-semibold text-gray-700">بچاؤ، محفوظ علاج، ماہر کی مدد</span>
                  </summary>
                  <div className="mt-4 space-y-5">
                    {report.prevention.en.length > 0 && (
                      <section className="space-y-2" data-testid="report-prevention">
                        <BiHeading en="Prevention" ur="بچاؤ" icon={<ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                        <BiList list={report.prevention} bullet="✓" />
                      </section>
                    )}
                    {report.treatment_categories.en.length > 0 && (
                      <section className="space-y-2" data-testid="report-treatment">
                        <BiHeading en="Safe treatment options" ur="محفوظ علاج کے طریقے" icon={<Stethoscope className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                        <BiList list={report.treatment_categories} />
                        <BiText
                          className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950"
                          text={{
                            en: "If any product is used: read the label, wear gloves and a mask, keep children and animals away, and never reuse empty containers.",
                            ur: "اگر کوئی دوا استعمال ہو: لیبل پڑھیں، دستانے اور ماسک پہنیں، بچوں اور جانوروں کو دور رکھیں، اور خالی ڈبے دوبارہ استعمال نہ کریں۔",
                          }}
                        />
                      </section>
                    )}
                    {report.call_expert_when.en.length > 0 && (
                      <section className="space-y-2" data-testid="report-expert">
                        <BiHeading en="When to call an expert" ur="ماہر کو کب بلائیں" icon={<PhoneCall className="h-5 w-5 text-brand-700" aria-hidden="true" />} />
                        <BiList list={report.call_expert_when} />
                      </section>
                    )}
                  </div>
                </details>
              )}
            </>
          )}

          {showsDisease && !report && view !== "unsure" && result.disease_info.recommendations.length > 0 && (
            <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              {result.disease_info.description && <p className="mb-3 text-[15px] text-gray-800">{result.disease_info.description}</p>}
              <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-gray-900">
                <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
                {t("result.recommendations")}
              </h3>
              <ul className="space-y-2">
                {result.disease_info.recommendations.map((tip) => (
                  <li key={tip} className="flex items-start gap-2.5 text-[15px] text-gray-800">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showsDisease && (
            <div className="grid gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <TopPredictions items={result.top3} />
              <GradcamViewer overlay={result.gradcam_png} heatmap={result.heatmap_png} modelView={result.model_view_jpeg} healthy={result.healthy} />
            </div>
          )}

          <Disclaimer />
          {result.thresholds.provisional && <p className="text-xs text-gray-500">{t("result.provisional")}</p>}
          <p className="print-only text-xs text-gray-500">
            CropDoc GB · {result.model_version} · {scannedAt ? scannedAt.toLocaleString(lang === "ur" ? "ur-PK" : "en-GB") : ""}
          </p>

          <div className="no-print space-y-3">
            {showsDisease && (
              <div className="flex flex-wrap gap-2" data-testid="report-buttons">
                <Link to={`/library/${encodeURIComponent(result.class_id)}`} className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-brand-800">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  {t("report.fullDetails")}
                </Link>
                {!result.healthy && (
                  <Link to={`/library/${encodeURIComponent(result.class_id)}#treatment`} className="inline-flex items-center gap-2 rounded-xl border border-brand-700 bg-white px-4 py-2.5 text-[15px] font-semibold text-brand-800 hover:bg-brand-50">
                    <Stethoscope className="h-4 w-4" aria-hidden="true" />
                    {t("report.treatment")}
                  </Link>
                )}
                <Link
                  to={`/assistant?class_id=${encodeURIComponent(result.class_id)}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-brand-700 bg-white px-4 py-2.5 text-[15px] font-semibold text-brand-800 hover:bg-brand-50"
                  data-testid="ask-assistant"
                >
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  {t("report.askAssistant")}
                </Link>
              </div>
            )}
            {showsDisease && <FeedbackControl key={result.scan_id ?? "unsaved"} scanId={result.scan_id} />}
            <div className="flex flex-wrap items-center gap-2">
              {result.saved ? (
                <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-800" data-testid="saved-indicator">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t("result.saved")}
                </span>
              ) : (
                onSave &&
                showsDisease && (
                  <Button variant="secondary" onClick={onSave} disabled={saving}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    {t("report.save")}
                  </Button>
                )
              )}
              {onReset && (
                <Button variant="accent" onClick={onReset} data-testid="scan-another">
                  {view === "retake" ? <Camera className="h-4 w-4" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                  {view === "retake" ? t("report.retake") : t("report.scanAnother")}
                </Button>
              )}
              {showsDisease && (
                <>
                  <Button variant="ghost" onClick={share}>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    {t("result.share")}
                  </Button>
                  <Button variant="ghost" onClick={downloadPdf} disabled={pdfState === "busy"} data-testid="download-pdf">
                    <Download className={`h-4 w-4 ${pdfState === "busy" ? "animate-bounce" : ""}`} aria-hidden="true" />
                    {pdfState === "busy" ? t("report.preparingPdf") : t("report.downloadPdf")}
                  </Button>
                </>
              )}
              {copied && <span className="text-sm text-gray-600" role="status">{t("result.copied")}</span>}
              {pdfState === "failed" && (
                <span className="text-sm text-red-700" role="alert">
                  {t("report.pdfFailed")}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </Card>
  );
}
