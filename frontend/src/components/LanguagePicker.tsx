/* Language choice: English, Urdu, Shina, Balti. Shina and Balti show "translation pending" until qualified
   translators have added reviewed strings; meanwhile the app shows Urdu (never machine-made Shina/Balti). */
import { Languages } from "lucide-react";

import { LANGS, useI18n } from "../i18n";

export function LanguagePicker({ variant = "buttons" }: { variant?: "buttons" | "select" }) {
  const { t, lang, setLang } = useI18n();
  if (variant === "select")
    return (
      <label className="flex items-center gap-2 text-sm font-semibold">
        <Languages className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">{t("home.language")}</span>
        <select
          value={lang}
          onChange={(event) => setLang(event.target.value as typeof lang)}
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900"
          data-testid="language-select"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native}
              {l.code !== "en" && l.native !== l.name ? ` (${l.name})` : ""}
              {l.pending ? ` · ${t("lang.pending")}` : ""}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <div className="flex flex-wrap overflow-hidden rounded-xl border border-gray-300" role="group" aria-label={t("home.language")}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code)}
          aria-pressed={lang === l.code}
          title={l.pending ? t("lang.pending") : l.name}
          className={`min-h-11 px-3 font-semibold ${lang === l.code ? "bg-brand-700 text-white" : "bg-white text-gray-800"} ${l.code === "en" ? "" : "urdu"}`}
          data-testid={`welcome-lang-${l.code}`}
        >
          {l.native}
          {l.pending && <span className="ms-1 align-super text-[10px]">*</span>}
        </button>
      ))}
    </div>
  );
}

/** Shown while Shina or Balti is selected: says plainly that the text is Urdu for now. */
export function TranslationNotice() {
  const { t, lang } = useI18n();
  const info = LANGS.find((l) => l.code === lang);
  if (!info?.pending) return null;
  return (
    <div className="no-print border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950" role="status" data-testid="translation-notice">
      <span lang="ur" dir="rtl" className="urdu">
        {info.native} {t("lang.pendingUrdu")}
      </span>{" "}
      <span lang="en" dir="ltr" className="latin">
        {info.name}: {t("lang.pendingEnglish")}
      </span>
    </div>
  );
}
