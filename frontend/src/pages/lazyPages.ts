/* Every page except Home is its own small file, downloaded when it is opened (D40).

   Why: with everything in one file, a farmer on a slow connection waited for all pages before seeing the first
   one. Home (with the scan buttons) now comes first; `preloadPages` then fetches the other farmer pages quietly in
   the background, so they open at once and the service worker keeps them for use without a connection. */
import { lazy } from "react";

const scanner = () => import("./ScannerPage");
const live = () => import("./LiveScanPage");
const assistant = () => import("./AssistantPage");
const crops = () => import("./CropsPage");
const farm = () => import("./FarmPage");
const weather = () => import("./WeatherPage");
const guide = () => import("./GuidePage");
const calendar = () => import("./CalendarPage");
const community = () => import("./CommunityPages");
const library = () => import("./LibraryPage");
const disease = () => import("./DiseaseDetailPage");
const history = () => import("./HistoryPage");
const report = () => import("./ScanDetailPage");
const about = () => import("./AboutPage");

export const ScannerPage = lazy(() => scanner().then((m) => ({ default: m.ScannerPage })));
export const LiveScanPage = lazy(() => live().then((m) => ({ default: m.LiveScanPage })));
export const AssistantPage = lazy(() => assistant().then((m) => ({ default: m.AssistantPage })));
export const CropsPage = lazy(() => crops().then((m) => ({ default: m.CropsPage })));
export const CropDetailPage = lazy(() => crops().then((m) => ({ default: m.CropDetailPage })));
export const FarmPage = lazy(() => farm().then((m) => ({ default: m.FarmPage })));
export const FieldPage = lazy(() => farm().then((m) => ({ default: m.FieldPage })));
export const WeatherPage = lazy(() => weather().then((m) => ({ default: m.WeatherPage })));
export const GuidePage = lazy(() => guide().then((m) => ({ default: m.GuidePage })));
export const CalendarPage = lazy(() => calendar().then((m) => ({ default: m.CalendarPage })));
export const MarketPage = lazy(() => community().then((m) => ({ default: m.MarketPage })));
export const ExpertsPage = lazy(() => community().then((m) => ({ default: m.ExpertsPage })));
export const LibraryPage = lazy(() => library().then((m) => ({ default: m.LibraryPage })));
export const DiseaseDetailPage = lazy(() => disease().then((m) => ({ default: m.DiseaseDetailPage })));
export const HistoryPage = lazy(() => history().then((m) => ({ default: m.HistoryPage })));
export const ScanDetailPage = lazy(() => report().then((m) => ({ default: m.ScanDetailPage })));
export const AboutPage = lazy(() => about().then((m) => ({ default: m.AboutPage })));
export const NotFoundPage = lazy(() => about().then((m) => ({ default: m.NotFoundPage })));

// Never preloaded: the two chart pages (large chart library) and the staff-only admin.
export const DashboardPage = lazy(() => import("./DashboardPage").then((m) => ({ default: m.DashboardPage })));
export const FieldIntelPage = lazy(() => import("./FieldIntelPage").then((m) => ({ default: m.FieldIntelPage })));
export const AdminPage = lazy(() => import("./AdminPage").then((m) => ({ default: m.AdminPage })));

/** Fetch the farmer pages one after another (most used first). A failure is ignored: opening the page tries again. */
export async function preloadPages(): Promise<void> {
  const inOrder: (() => Promise<unknown>)[] = [
    scanner, live, farm, assistant, history, report, library, disease, guide, crops, weather, calendar, community, about,
  ];
  for (const load of inOrder) await load().catch(() => undefined);
}
