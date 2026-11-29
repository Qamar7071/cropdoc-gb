/* Local languages, the farming guide and calendar, and offline use (service worker), against the real app. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "../../results/ui");
const EXAMPLE = resolve(HERE, "../public/examples/early-blight.jpg");
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: "serial" });

async function openPage(browser: Browser, width: number, height: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  return context.newPage();
}

type Doc = { documentElement: { lang: string; dir: string } };
const htmlAttrs = (page: Page) =>
  page.evaluate(() => {
    const root = (globalThis as unknown as { document: Doc }).document.documentElement;
    return { lang: root.lang, dir: root.dir };
  });

test("Shina is offered but shows Urdu with a 'translation pending' notice (no machine-made Shina)", async ({ browser }) => {
  const page = await openPage(browser, 390, 844);
  await page.goto("/");
  await page.getByTestId("welcome-lang-scl").click();
  expect(await htmlAttrs(page)).toEqual({ lang: "scl", dir: "rtl" });
  await expect(page.getByTestId("translation-notice")).toContainText("Shina");
  await expect(page.getByTestId("mobile-farm")).toContainText("میرا فارم"); // Urdu fallback
  await page.screenshot({ path: `${SHOTS}/language-shina-390.jpg`, type: "jpeg", quality: 78 });
  await page.getByTestId("welcome-lang-en").click();
  expect(await htmlAttrs(page)).toEqual({ lang: "en", dir: "ltr" });
  await expect(page.getByTestId("translation-notice")).toHaveCount(0);
  await page.context().close();
});

test("farming guide lists the Gilgit-Baltistan crops; apricot is honestly PENDING; calendar shows stages", async ({ browser }) => {
  const page = await openPage(browser, 1280, 900);
  await page.goto("/guide");
  for (const id of ["potato", "wheat", "maize", "apple", "cherry", "apricot", "tomato"]) {
    await expect(page.getByTestId(`guide-crop-${id}`)).toBeVisible();
  }
  await expect(page.getByTestId("guide-crop-apricot")).toContainText("PENDING");
  await page.getByTestId("guide-crop-apple").click();
  await expect(page.getByTestId("crop-detail")).toContainText("Apple scab");
  await page.goto("/crops/apricot");
  await expect(page.getByTestId("crop-detail")).toContainText("PENDING");
  await expect(page.getByTestId("crop-disease")).toHaveCount(0);
  await page.goto("/calendar");
  await page.getByTestId("calendar-crop").selectOption("wheat");
  await expect(page.getByTestId("calendar-timing-pending")).toContainText("PENDING");
  for (const stage of ["land", "seed", "planting", "irrigation", "fertilization", "monitoring", "harvest", "storage"]) {
    await expect(page.getByTestId(`stage-${stage}`)).toBeVisible();
  }
  await expect(page.getByTestId("stage-harvest")).toContainText("Harvest on time"); // wheat crop page line
  await expect(page.getByTestId("stage-seed")).toContainText("Start with healthy seed"); // FAO-based tip
  await page.screenshot({ path: `${SHOTS}/calendar-1280.jpg`, type: "jpeg", quality: 78, fullPage: true });
  await page.context().close();
});

test("offline: guides and saved reports still open; scanning says it needs a connection", async ({ browser }) => {
  const page = await openPage(browser, 1280, 900);
  await page.goto("/");
  // let the service worker take control, then visit pages once with a connection
  await page.evaluate(async () => {
    await (globalThis as unknown as { navigator: { serviceWorker: { ready: Promise<unknown> } } }).navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!(globalThis as unknown as { navigator: { serviceWorker: { controller: unknown } } }).navigator.serviceWorker.controller);
  for (const path of ["/guide", "/crops/wheat", "/tips", "/library"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  await page.goto("/scanner");
  await page.getByTestId("file-input").setInputFiles(EXAMPLE);
  await page.getByTestId("analyze-button").click();
  await expect(page.getByTestId("saved-indicator")).toBeVisible({ timeout: 30_000 });
  await page.goto("/history");
  await page.getByTestId("scan-row").first().click();
  await expect(page).toHaveURL(/\/history\/[0-9a-f]+$/);
  const reportUrl = page.url();
  await page.waitForLoadState("networkidle");

  await page.context().setOffline(true);
  await page.goto("/crops/wheat");
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await expect(page.getByTestId("crop-detail")).toContainText("Yellow (stripe) rust");
  await page.goto("/tips");
  await expect(page.getByTestId("tip").first()).toBeVisible();
  await page.goto(reportUrl);
  await expect(page.getByText("Early blight").first()).toBeVisible();
  await page.goto("/scanner");
  await page.getByTestId("file-input").setInputFiles(EXAMPLE);
  await page.getByTestId("analyze-button").click();
  await expect(page.getByRole("alert").filter({ hasText: "offline" })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: `${SHOTS}/offline-scanner-1280.jpg`, type: "jpeg", quality: 78 });
  await page.context().setOffline(false);
  await page.context().close();
});
