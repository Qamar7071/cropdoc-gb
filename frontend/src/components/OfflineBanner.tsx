/* A clear "you are offline" line, so farmers know what still works without a connection. */
import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

import { useI18n } from "../i18n";

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

export function OfflineBanner() {
  const { t } = useI18n();
  if (useOnline()) return null;
  return (
    <div className="no-print flex items-center justify-center gap-2 bg-gray-900 px-4 py-2 text-center text-sm font-semibold text-white" role="status" data-testid="offline-banner">
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t("offline.banner")}
    </div>
  );
}
