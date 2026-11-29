/* AI Agriculture Assistant: farmers ask in Urdu, Roman Urdu or English, by typing, by voice or with a photo.
   Answers are grounded in the CropDoc knowledge base (verified passages are shown directly when the AI
   service is not configured). Chats are kept only on this phone. */
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  Bot,
  BookOpen,
  Camera,
  Database,
  ExternalLink,
  History,
  Info,
  Leaf,
  Lightbulb,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";

import { PageShell } from "../components/PageShell";
import { Card, Disclaimer, ErrorBanner } from "../components/ui";
import { useI18n } from "../i18n";
import { api, type AssistantReply, type ChatTurn, type PredictResponse } from "../lib/api";
import { checkFile, prepareUpload } from "../lib/files";
import { percent } from "../lib/format";

const URDU = /[؀-ۿ]/;
const SUGGESTIONS = [
  "میری فصل کے پتے پیلے کیوں ہو رہے ہیں؟",
  "گندم کی فصل کو بیماری سے کیسے بچاؤں؟",
  "What is the best way to protect tomato plants?",
  "How can I improve my crop yield?",
  "Which fertilizer is suitable for my crop?",
];
const STORE_KEY = "cropdoc.chats";
const MAX_CHATS = 20;

interface Turn extends ChatTurn {
  reply?: AssistantReply;
  scan?: { disease: string; crop: string; confidence: number; status: string };
}

interface Chat {
  id: string;
  title: string;
  updatedAt: string;
  turns: Turn[];
}

function loadChats(): Chat[] {
  try {
    const chats = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Chat[];
    return Array.isArray(chats) ? chats : [];
  } catch {
    return [];
  }
}

function saveChats(chats: Chat[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(chats.slice(0, MAX_CHATS)));
  } catch {
    /* storage full or blocked: the chat still works, it is just not kept */
  }
}

function relatedLink(item: AssistantReply["related"][number]): string {
  if (item.kind === "disease") return `/library/${encodeURIComponent(item.id)}`;
  if (item.kind === "crop") return `/crops/${encodeURIComponent(item.id)}`;
  return "/tips";
}

// ------------------------------------------------------------------------------------------------ speech
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function recognitionClass(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function voiceFor(lang: "ur" | "en"): SpeechSynthesisVoice | null | undefined {
  if (typeof speechSynthesis === "undefined") return undefined; // no read-aloud in this browser
  return speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
}

function ReadAloud({ text }: { text: string }) {
  const { t } = useI18n();
  const lang = URDU.test(text) ? "ur" : "en";
  const [voice, setVoice] = useState(() => voiceFor(lang));
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const update = () => setVoice(voiceFor(lang));
    speechSynthesis.addEventListener("voiceschanged", update);
    return () => speechSynthesis.removeEventListener("voiceschanged", update);
  }, [lang]);
  if (voice === undefined) return null;
  const missing = voice === null;
  return (
    <button
      type="button"
      disabled={missing}
      onClick={() => {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === "ur" ? "ur-PK" : "en-US";
        if (voice) utterance.voice = voice;
        speechSynthesis.speak(utterance);
      }}
      title={missing ? t(lang === "ur" ? "assistant.noUrduVoice" : "assistant.noVoice") : t("assistant.readAloud")}
      aria-label={t("assistant.readAloud")}
      className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 font-semibold text-brand-800 ring-1 ring-brand-200 disabled:opacity-50"
      data-testid="read-aloud"
    >
      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      {t("assistant.readAloud")}
    </button>
  );
}

// ------------------------------------------------------------------------------------------------ page
export function AssistantPage() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const [classId, setClassId] = useState<string | undefined>(params.get("class_id") ?? undefined);
  const [chats, setChats] = useState<Chat[]>(loadChats);
  const [chatId, setChatId] = useState<string>(() => crypto.randomUUID());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState(params.get("q") ?? "");
  const [showHistory, setShowHistory] = useState(false);
  const [listening, setListening] = useState(false);
  const recognizer = useRef<Recognition | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const status = useQuery({ queryKey: ["assistant-status"], queryFn: api.assistantStatus, staleTime: 60_000 });
  const context = useQuery({ queryKey: ["disease", classId], queryFn: () => api.disease(classId!), enabled: !!classId });
  const canListen = recognitionClass() !== null;

  // keep this chat on the phone after every change
  useEffect(() => {
    if (!turns.length) return;
    const first = turns.find((x) => x.role === "user")?.content ?? "";
    const chat: Chat = { id: chatId, title: first.slice(0, 60), updatedAt: new Date().toISOString(), turns };
    saveChats([chat, ...loadChats().filter((c) => c.id !== chatId)]);
  }, [turns, chatId]);

  const chat = useMutation({
    mutationFn: (vars: { history: ChatTurn[]; classId?: string }) => api.assistantChat(vars.history.slice(-12), vars.classId),
    onSuccess: (reply) => setTurns((current) => [...current, { role: "assistant", content: reply.reply, reply }]),
  });

  const photo = useMutation({
    mutationFn: async (file: File) => api.predict(await prepareUpload(file), { save: false }),
    onSuccess: (result: PredictResponse) => {
      const scan = { disease: result.disease, crop: result.crop, confidence: result.confidence, status: result.status };
      const usable = result.status === "confident" || result.status === "low_confidence";
      const content = usable
        ? lang === "ur"
          ? `[تصویر کا اسکین] ${result.disease} (${result.crop})، اعتماد ${percent(result.confidence)}۔ مجھے کیا کرنا چاہیے؟`
          : `[Photo scan] ${result.disease} (${result.crop}), confidence ${percent(result.confidence)}. What should I do?`
        : t(result.status === "retake_photo" ? "assistant.photoRetake" : "assistant.photoUnknown");
      const userTurn: Turn = { role: "user", content, scan };
      setTurns((current) => [...current, userTurn]);
      if (usable) {
        setClassId(result.class_id);
        const history = [...turns.map(({ role, content: c }) => ({ role, content: c })), { role: "user" as const, content }];
        chat.mutate({ history, classId: result.class_id });
      }
    },
  });

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, chat.isPending, photo.isPending]);

  function ask(text: string) {
    const question = text.trim();
    if (!question || chat.isPending) return;
    const history = [...turns.map(({ role, content }) => ({ role, content })), { role: "user" as const, content: question.slice(0, 2000) }];
    setTurns((current) => [...current, { role: "user", content: question }]);
    setDraft("");
    chat.mutate({ history, classId });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask(draft);
  }

  function toggleVoice() {
    if (listening) {
      recognizer.current?.stop();
      return;
    }
    const Klass = recognitionClass();
    if (!Klass) return;
    const rec = new Klass();
    rec.lang = lang === "ur" ? "ur-PK" : "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const said = Array.from(event.results, (r) => r[0]?.transcript ?? "").join(" ").trim();
      if (said) setDraft((current) => (current ? `${current} ${said}` : said));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognizer.current = rec;
    setListening(true);
    rec.start();
  }

  function newChat() {
    setChatId(crypto.randomUUID());
    setTurns([]);
    setClassId(undefined);
    setShowHistory(false);
  }

  function openChat(saved: Chat) {
    setChatId(saved.id);
    setTurns(saved.turns);
    setShowHistory(false);
  }

  const ai = status.data?.ai_available;
  return (
    <PageShell title={t("assistant.title")} lead={t("assistant.lead")}>
      <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="flex min-h-[60dvh] flex-col !p-0" data-testid="assistant">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-white" aria-hidden="true">
              <Bot className="h-5 w-5" />
            </span>
            <p className="flex-1 font-bold text-gray-900">{t("assistant.name")}</p>
            {status.data && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${ai ? "bg-brand-100 text-brand-800" : "bg-gray-100 text-gray-700"}`}
                data-testid="assistant-mode"
              >
                {ai ? <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> : <Database className="h-3.5 w-3.5" aria-hidden="true" />}
                {ai ? t("assistant.modeAi") : t("assistant.modeKb")}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setChats(loadChats()); // read the saved chats when the list is opened
                setShowHistory((s) => !s);
              }}
              className="rounded-lg p-2 text-gray-700 hover:bg-gray-100" aria-label={t("assistant.history")} aria-expanded={showHistory} data-testid="chat-history-toggle">
              <History className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" onClick={newChat} className="rounded-lg p-2 text-gray-700 hover:bg-gray-100" aria-label={t("assistant.newChat")} data-testid="chat-new">
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {showHistory && (
            <div className="border-b border-gray-100 bg-gray-50 px-4 py-3" data-testid="chat-history">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-gray-900">{t("assistant.history")}</p>
                {chats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      saveChats([]);
                      setChats([]);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("assistant.clearHistory")}
                  </button>
                )}
              </div>
              {chats.length === 0 ? (
                <p className="text-sm text-gray-600">{t("assistant.noHistory")}</p>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto">
                  {chats.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => openChat(c)} className="w-full rounded-lg px-2 py-1.5 text-start text-sm hover:bg-white" data-testid="chat-history-item">
                        <span className={`block truncate font-semibold text-gray-900 ${URDU.test(c.title) ? "urdu text-right" : ""}`}>{c.title || "…"}</span>
                        <span className="block text-xs text-gray-500">{new Date(c.updatedAt).toLocaleString(lang === "ur" ? "ur-PK" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-gray-500">{t("assistant.historyPrivacy")}</p>
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {context.data?.report && (
              <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900" data-testid="assistant-context">
                <Leaf className="h-4 w-4 shrink-0" aria-hidden="true" />
                {t("assistant.context")}: <strong>{context.data.report.name.en}</strong>
                <span lang="ur" dir="rtl" className="urdu">({context.data.report.name.ur})</span>
              </p>
            )}
            {turns.length === 0 && (
              <div className="rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/50 p-5">
                <p className="flex items-center gap-2 font-bold text-gray-900">
                  <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
                  {t("assistant.try")}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => ask(q)}
                      lang={URDU.test(q) ? "ur" : "en"}
                      dir={URDU.test(q) ? "rtl" : "ltr"}
                      className={`rounded-full border border-brand-300 bg-white px-3 py-1.5 text-sm text-brand-900 hover:bg-brand-50 ${URDU.test(q) ? "urdu" : ""}`}
                      data-testid="assistant-suggestion"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn, index) => {
              const urdu = URDU.test(turn.content);
              const mine = turn.role === "user";
              return (
                <div key={index} className={`flex gap-2 ${mine ? "flex-row-reverse" : ""}`} data-testid={mine ? "chat-user" : "chat-assistant"}>
                  <span className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${mine ? "bg-gray-200 text-gray-700" : "bg-brand-700 text-white"}`} aria-hidden="true">
                    {mine ? turn.scan ? <Camera className="h-4 w-4" /> : <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </span>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${mine ? "bg-brand-700 text-white" : "bg-gray-50 text-gray-900"}`}>
                    <p lang={urdu ? "ur" : "en"} dir={urdu ? "rtl" : "ltr"} className={`whitespace-pre-line ${urdu ? "urdu text-right" : ""}`}>
                      {turn.content}
                    </p>
                    {turn.reply && (
                      <div className="mt-3 space-y-2 border-t border-gray-200 pt-2 text-xs text-gray-600">
                        <p className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${turn.reply.mode === "ai" ? "bg-sky-100 text-sky-900" : "bg-brand-100 text-brand-800"}`} data-testid="answer-source">
                          {turn.reply.mode === "ai" ? <Sparkles className="h-3 w-3" aria-hidden="true" /> : <BadgeCheck className="h-3 w-3" aria-hidden="true" />}
                          {turn.reply.mode === "ai" ? t("assistant.sourceAi") : t("assistant.sourceKb")}
                        </p>
                        {turn.reply.mode === "knowledge_base" && (
                          <p className="flex items-start gap-1" data-testid="assistant-kb-notice">
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {turn.reply.notice === "ai_unavailable" ? t("assistant.aiDown") : t("assistant.aiOff")}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          <ReadAloud text={turn.content} />
                          {turn.reply.related.slice(0, 3).map((item) => (
                            <Link
                              key={`${item.kind}-${item.id}`}
                              to={relatedLink(item)}
                              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50"
                            >
                              <BookOpen className="h-3 w-3" aria-hidden="true" />
                              {(lang === "ur" || turn.reply?.language === "ur") && item.title.ur ? item.title.ur : item.title.en}
                            </Link>
                          ))}
                        </div>
                        {turn.reply.sources.length > 0 && (
                          <details>
                            <summary className="cursor-pointer font-semibold">{t("assistant.sources")}</summary>
                            <ul className="mt-1 space-y-0.5">
                              {turn.reply.sources.map((url) => (
                                <li key={url}>
                                  <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all underline latin">
                                    {url.replace(/^https?:\/\//, "").slice(0, 60)}
                                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {(chat.isPending || photo.isPending) && (
              <p className="flex items-center gap-2 text-sm text-gray-600" data-testid="assistant-thinking">
                <Bot className="h-4 w-4 animate-pulse" aria-hidden="true" />
                {photo.isPending ? t("assistant.scanning") : t("assistant.thinking")}
              </p>
            )}
            {chat.error != null && <ErrorBanner error={chat.error} />}
            {photo.error != null && <ErrorBanner error={photo.error} />}
            <div ref={end} />
          </div>

          <form onSubmit={submit} className="flex items-end gap-1.5 border-t border-gray-100 p-2 sm:gap-2 sm:p-3">
            <label className="sr-only" htmlFor="assistant-input">
              {t("assistant.placeholder")}
            </label>
            <button
              type="button"
              onClick={() => photoInput.current?.click()}
              disabled={photo.isPending}
              className="flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-300 text-brand-800 hover:bg-brand-50 sm:w-12"
              aria-label={t("assistant.askPhoto")}
              title={t("assistant.askPhoto")}
              data-testid="assistant-photo"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
            </button>
            <textarea
              id="assistant-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  ask(draft);
                }
              }}
              rows={2}
              maxLength={2000}
              dir={URDU.test(draft) ? "rtl" : "auto"}
              placeholder={listening ? t("assistant.listening") : t("assistant.placeholder")}
              className={`min-h-[3rem] min-w-0 flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2 text-base focus:border-brand-600 focus:outline-none ${URDU.test(draft) ? "urdu" : ""}`}
              data-testid="assistant-input"
            />
            {canListen && (
              <button
                type="button"
                onClick={toggleVoice}
                className={`flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border sm:w-12 ${listening ? "animate-pulse border-red-400 bg-red-50 text-red-700" : "border-gray-300 text-brand-800 hover:bg-brand-50"}`}
                aria-label={listening ? t("assistant.stopVoice") : t("assistant.voice")}
                aria-pressed={listening}
                data-testid="assistant-voice"
              >
                {listening ? <MicOff className="h-5 w-5" aria-hidden="true" /> : <Mic className="h-5 w-5" aria-hidden="true" />}
              </button>
            )}
            <button
              type="submit"
              disabled={!draft.trim() || chat.isPending}
              className="flex h-12 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white hover:bg-brand-800 disabled:bg-gray-300 sm:w-12"
              aria-label={t("assistant.send")}
              data-testid="assistant-send"
            >
              <Send className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </form>
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid="assistant-photo-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file && !checkFile(file)) photo.mutate(file);
            }}
          />
        </Card>

        <aside className="space-y-4">
          <Card className="!p-4">
            <p className="text-sm font-bold text-gray-900">{t("assistant.howTitle")}</p>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-gray-700">
              <li>{t("assistant.how1")}</li>
              <li>{t("assistant.how2")}</li>
              <li>{t("assistant.how3")}</li>
              <li>{t("assistant.how4")}</li>
            </ul>
          </Card>
          {status.data && (
            <Card className="!p-4 text-xs text-gray-600" data-testid="assistant-privacy">
              <p>{status.data.privacy.en}</p>
              <p lang="ur" dir="rtl" className="urdu mt-1 text-right">{status.data.privacy.ur}</p>
              {canListen && <p className="mt-2">{t("assistant.voicePrivacy")}</p>}
            </Card>
          )}
          <Disclaimer />
        </aside>
      </div>
    </PageShell>
  );
}
