/* Bottom navigation for phones and tablets (< 1024 px): Home, My Farm, a big Scan button, Assistant, More. */
import { Bot, Home, LayoutGrid, ScanLine, Tractor, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink } from "react-router";

import { useI18n } from "../i18n";
import { MORE_ITEMS } from "./navItems";
import { LanguagePicker } from "./LanguagePicker";
import { DistrictSelect } from "./TopBar";

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-end gap-1 py-2 text-[11px] leading-none font-semibold whitespace-nowrap transition-colors ${isActive ? "text-brand-700" : "text-gray-500 hover:text-gray-800"}`;

export function MobileNav() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return (
    <>
      <nav
        aria-label={t("nav.main")}
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_-12px_rgba(16,44,30,0.18)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex max-w-xl items-end px-2">
          <NavLink to="/" end className={itemClass}>
            <Home className="h-5 w-5" aria-hidden="true" />
            {t("nav.home")}
          </NavLink>
          <NavLink to="/farm" className={itemClass} data-testid="mobile-farm">
            <Tractor className="h-5 w-5" aria-hidden="true" />
            {t("nav.farm")}
          </NavLink>
          <NavLink to="/live" className="flex flex-1 flex-col items-center pb-1.5" data-testid="mobile-live">
            {({ isActive }) => (
              <>
                <span
                  className={`-mt-7 flex h-[60px] w-[60px] items-center justify-center rounded-2xl border-4 border-page bg-gradient-to-br from-brand-600 to-brand-800 shadow-glow transition-transform active:scale-95 ${isActive ? "ring-2 ring-apricot-400" : ""}`}
                >
                  <ScanLine className="h-7 w-7 text-white" aria-hidden="true" />
                </span>
                <span className={`mt-1 text-[11px] leading-none font-bold whitespace-nowrap ${isActive ? "text-brand-800" : "text-brand-700"}`}>{t("nav.scan")}</span>
              </>
            )}
          </NavLink>
          <NavLink to="/assistant" className={itemClass} data-testid="mobile-assistant">
            <Bot className="h-5 w-5" aria-hidden="true" />
            {t("nav.assistantShort")}
          </NavLink>
          <button type="button" className={itemClass({ isActive: open })} onClick={() => setOpen(true)} aria-expanded={open} data-testid="mobile-more">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            {t("nav.more")}
          </button>
        </div>
      </nav>
      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t("nav.more")}>
          <button type="button" className="absolute inset-0 animate-fade-in bg-gray-950/45 backdrop-blur-[2px]" aria-label={t("result.close")} onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-sheet-up overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-200" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-lg font-bold">{t("nav.more")}</span>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 text-gray-600 hover:bg-gray-100" aria-label={t("result.close")}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="grid grid-cols-3 gap-2" onClick={() => setOpen(false)}>
              {MORE_ITEMS.map(({ to, key, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className={({ isActive }) =>
                      `flex min-h-[5.5rem] flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-center text-[13px] leading-tight font-semibold transition-colors ${
                        isActive ? "border-brand-200 bg-brand-50 text-brand-800" : "border-line bg-gray-50/60 text-gray-800 hover:bg-brand-50"
                      }`
                    }
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-brand-700 shadow-card ring-1 ring-line" aria-hidden="true">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    {t(key)}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-br from-brand-800 to-brand-950 p-3 text-white">
              <DistrictSelect compact tone="dark" />
              <LanguagePicker variant="select" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
