import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { App } from "./App";
import { I18nProvider } from "./i18n";
import { preloadPages } from "./pages/lazyPages";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource/noto-nastaliq-urdu/arabic-400.css";
import "@fontsource/noto-nastaliq-urdu/arabic-700.css";
import "./index.css";
import { DistrictProvider } from "./state/district";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <DistrictProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </DistrictProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);

// PWA: register the service worker in production builds only (never caches /api).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    // then fetch the other pages quietly, once the service worker can keep them; not when the phone saves data
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!saveData) void navigator.serviceWorker.ready.then(() => setTimeout(() => void preloadPages(), 2000));
  });
}
