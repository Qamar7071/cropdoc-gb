/* Tiny i18n: a React context with flat JSON dictionaries and right-to-left switching.

   Languages: English, Urdu (machine-written, awaiting native review), Shina (ISO 639-3 "scl") and Balti
   ("bft"). Shina and Balti have NO machine-made text: until qualified translators add reviewed strings
   (served by /api/i18n/<lang>), every missing string falls back to Urdu, then English. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import bft from "./bft.json";
import en from "./en.json";
import scl from "./scl.json";
import ur from "./ur.json";

export type Lang = "en" | "ur" | "scl" | "bft";
type Dict = Record<string, string>;
const DICTS: Record<Lang, Dict> = { en, ur, scl, bft };
const STORAGE_KEY = "cropdoc.lang";
export const LANGS: { code: Lang; name: string; native: string; pending: boolean }[] = [
  { code: "en", name: "English", native: "English", pending: false },
  { code: "ur", name: "Urdu", native: "اردو", pending: false },
  { code: "scl", name: "Shina", native: "شینا", pending: true },
  { code: "bft", name: "Balti", native: "بلتی", pending: true },
];
/** Reviewed strings from the server (translator workflow), merged over the bundled ones. */
const SERVER: Partial<Record<Lang, Dict>> = {};
const RTL: Lang[] = ["ur", "scl", "bft"];

export type TFunction = (key: string, vars?: Record<string, string | number>) => string;

interface I18nValue {
  lang: Lang;
  dir: "ltr" | "rtl";
  setLang: (lang: Lang) => void;
  t: TFunction;
  /** Crop name in the current language (falls back to the English name). */
  crop: (name: string) => string;
  district: (name: string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readStoredLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return LANGS.some((l) => l.code === stored) ? (stored as Lang) : "en";
  } catch {
    return "en";
  }
}

/** Where to look for a string, in order: Shina/Balti → Urdu → English. */
function chain(lang: Lang): Lang[] {
  if (lang === "scl" || lang === "bft") return [lang, "ur", "en"];
  return lang === "ur" ? ["ur", "en"] : ["en"];
}

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let template: string | undefined;
  for (const code of chain(lang)) {
    template = SERVER[code]?.[key] ?? DICTS[code][key];
    if (template !== undefined) break;
  }
  template ??= key;
  return vars ? template.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`)) : template;
}

export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const [lang, setLangState] = useState<Lang>(initialLang ?? readStoredLang());
  const [serverVersion, setServerVersion] = useState(0);
  const dir = RTL.includes(lang) ? "rtl" : "ltr";

  // reviewed translations from the server (Shina, Balti and corrections to Urdu); offline: bundled strings only
  useEffect(() => {
    if (lang === "en" || typeof fetch !== "function") return;
    let alive = true;
    const codes = lang === "ur" ? (["ur"] as Lang[]) : ([lang, "ur"] as Lang[]);
    void Promise.all(
      codes.map(async (code) => {
        try {
          const response = await fetch(`/api/i18n/${code}`);
          if (!response.ok) return;
          const body = (await response.json()) as { strings?: Dict };
          SERVER[code] = body.strings ?? {};
        } catch {
          /* offline or older server: keep the bundled strings */
        }
      }),
    ).then(() => alive && setServerVersion((v) => v + 1));
    return () => {
      alive = false;
    };
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode: language just won't persist */
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const t: TFunction = (key, vars) => translate(lang, key, vars);
    return {
      lang,
      dir,
      setLang,
      t,
      crop: (name) => (lang === "en" ? name : translate(lang, `crop.${name}`) === `crop.${name}` ? name : translate(lang, `crop.${name}`)),
      district: (name) =>
        lang === "en" ? name : translate(lang, `districtName.${name}`) === `districtName.${name}` ? name : translate(lang, `districtName.${name}`),
    };
    // serverVersion: re-create t() when reviewed strings arrive
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, dir, setLang, serverVersion]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
