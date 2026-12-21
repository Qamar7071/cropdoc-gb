/* Slow and broken connections (D40): a loading screen at once, a usable app after one visit, never an empty page. */
import { expect, test, type Page } from "@playwright/test";

type Worker = { navigator: { serviceWorker: { ready: Promise<unknown>; controller: unknown } } };
type Store = { caches: { match: (url: string, options: object) => Promise<unknown> } };

/** First visit: wait until the service worker is in charge and has fetched the other pages in the background. */
async function firstVisit(page: Page) {
  const lastPreload = page.waitForResponse(/\/assets\/AboutPage-.*\.js$/, { timeout: 30_000 });
  await page.goto("/");
  await expect(page.getByTestId("home-live-cta")).toBeVisible();
  await page.waitForFunction(() => !!(globalThis as unknown as Worker).navigator.serviceWorker.controller);
  await lastPreload;
}

test("loading screen is in the first small page and does not wait for the app's files", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  await page.route(/\/assets\//, () => undefined); // scripts and styles never arrive
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator(".splash")).toContainText("Loading");
  await expect(page.locator(".splash")).toContainText("لوڈ ہو رہا ہے");
  await expect(page.locator(".splash-slow")).toHaveCSS("opacity", "1", { timeout: 12_000 });
  await context.close();
});

test("after a single visit the app opens offline, also pages that were never opened", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await firstVisit(page);
  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByTestId("home-live-cta")).toBeVisible();
  await page.goto("/scanner");
  await expect(page.getByTestId("file-input")).toBeAttached();
  await page.goto("/farm");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("My Farm");
  await context.setOffline(false);
  await context.close();
});

test("a very slow server: the saved app opens after 3 seconds instead of an empty screen", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await firstVisit(page);
  let delayed = 0;
  await context.route(/\/scanner$/, async (route) => {
    delayed += 1;
    await new Promise((resolve) => setTimeout(resolve, 12_000));
    await route.continue().catch(() => undefined);
  });
  const start = Date.now();
  await page.goto("/scanner", { waitUntil: "commit" });
  await expect(page.getByTestId("file-input")).toBeAttached();
  expect(delayed).toBeGreaterThan(0); // the slow answer was really in the way
  expect(Date.now() - start).toBeLessThan(9_000);
  await context.close();
});

test("a missing file is never saved, so one bad answer cannot break the app for good", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await firstVisit(page);
  const saved = await page.evaluate(async () => {
    const status = (await fetch("/assets/not-there.js")).status;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { status, kept: !!(await (globalThis as unknown as Store).caches.match("/assets/not-there.js", { ignoreVary: true })) };
  });
  expect(saved).toEqual({ status: 404, kept: false });
  await context.close();
});

test("a page that cannot be downloaded shows a retry button; other pages still work", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const page = await context.newPage();
  await page.route(/\/assets\/LibraryPage-/, (route) => route.abort());
  await page.goto("/");
  await page.getByTestId("tile-library").click();
  await expect(page.getByTestId("page-failed")).toBeVisible();
  await expect(page.getByTestId("page-failed").getByRole("button")).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Farming Tips" }).click();
  await expect(page.getByTestId("tip").first()).toBeVisible();
  await expect(page.getByTestId("page-failed")).toHaveCount(0);
  await context.close();
});
