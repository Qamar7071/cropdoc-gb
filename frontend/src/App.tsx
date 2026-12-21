import { Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";

import { Footer } from "./components/Footer";
import { useI18n } from "./i18n";
import { TranslationNotice } from "./components/LanguagePicker";
import { OfflineBanner } from "./components/OfflineBanner";
import { MobileNav } from "./components/MobileNav";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import { Sidebar, TopBar } from "./components/TopBar";
import { Skeleton, Toaster } from "./components/ui";
import { HomePage } from "./pages/HomePage";
import {
  AboutPage,
  AdminPage,
  AssistantPage,
  CalendarPage,
  CropDetailPage,
  CropsPage,
  DashboardPage,
  DiseaseDetailPage,
  ExpertsPage,
  FarmPage,
  FieldIntelPage,
  FieldPage,
  GuidePage,
  HistoryPage,
  LibraryPage,
  LiveScanPage,
  MarketPage,
  NotFoundPage,
  ScanDetailPage,
  ScannerPage,
  WeatherPage,
} from "./pages/lazyPages";
import { TipsPage } from "./pages/TipsPage";

function PageLoading() {
  return (
    <div className="mx-auto max-w-[1320px] space-y-4 px-4 py-8 lg:px-8" data-testid="page-loading">
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  // braces matter: newer browsers return a Promise from scrollTo, which React would treat as a cleanup
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  // Live Scan is a camera page: full width, no sidebar, so the camera view keeps its size on laptops
  const immersive = pathname === "/live";
  return (
    <div className={`flex min-h-screen flex-col ${immersive ? "" : "lg:ps-[264px]"}`}>
      <ScrollToTop />
      <a href="#main" className="sr-only z-[70] rounded-lg bg-white px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:start-3">
        {t("shell.skip")}
      </a>
      <Sidebar hidden={immersive} />
      <TopBar immersive={immersive} />
      <TranslationNotice />
      <OfflineBanner />
      <main className="flex-1" id="main">
        <PageErrorBoundary page={pathname}>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/scanner" element={<ScannerPage />} />
              <Route path="/live" element={<LiveScanPage />} />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/crops" element={<CropsPage />} />
              <Route path="/crops/:id" element={<CropDetailPage />} />
              <Route path="/tips" element={<TipsPage />} />
              <Route path="/farm" element={<FarmPage />} />
              <Route path="/farm/fields/:id" element={<FieldPage />} />
              <Route path="/weather" element={<WeatherPage />} />
              <Route path="/guide" element={<GuidePage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/market" element={<MarketPage />} />
              <Route path="/experts" element={<ExpertsPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/library/:id" element={<DiseaseDetailPage />} />
              <Route path="/field-intelligence" element={<FieldIntelPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/history/:id" element={<ScanDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </PageErrorBoundary>
      </main>
      <Footer />
      <MobileNav />
      <Toaster />
    </div>
  );
}
