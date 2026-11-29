/* My Farm (offline-first records + sync), the weather page, the new bottom bar and the assistant upgrades,
   against the real backend. */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "../../results/ui");
const EXAMPLE = resolve(HERE, "../public/examples/early-blight.jpg");
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: "serial" });

async function openPage(browser: Browser, width: number, height: number, mobile = false): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  return context.newPage();
}

async function shot(page: Page, name: string) {
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nav.fixed.bottom-0{position:absolute !important} header.sticky{position:relative !important}" });
  await page.screenshot({ path: `${SHOTS}/${name}.jpg`, fullPage: true, type: "jpeg", quality: 78 });
}

test("phone bottom bar: Home, My Farm, Scan, Assistant, More", async ({ browser }) => {
  const page = await openPage(browser, 390, 844, true);
  await page.goto("/");
  await expect(page.getByTestId("home-welcome")).toBeVisible();
  await expect(page.getByTestId("recent-activity")).toBeVisible();
  await page.getByTestId("mobile-farm").click();
  await expect(page).toHaveURL(/\/farm$/);
  await page.getByTestId("mobile-assistant").click();
  await expect(page).toHaveURL(/\/assistant$/);
  await page.getByTestId("mobile-more").click();
  await page.getByRole("dialog").getByRole("link", { name: "Weather" }).click();
  await expect(page).toHaveURL(/\/weather$/);
  await page.getByTestId("mobile-live").click();
  await expect(page).toHaveURL(/\/live$/);
  await page.context().close();
});

test("My Farm: profile, field, records with a photo; kept after reload; works offline and syncs later", async ({ browser }) => {
  const page = await openPage(browser, 390, 844, true);
  await page.goto("/farm");
  await expect(page.getByTestId("farm-empty")).toBeVisible();
  await expect(page.getByTestId("farm-sync")).toHaveAttribute("data-state", "synced");

  const profile = page.getByTestId("farm-profile-form");
  await profile.getByLabel("Village (optional)").fill("Aliabad");
  await profile.getByLabel("District").selectOption("Hunza");
  await profile.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("farm-profile")).toContainText("Aliabad");

  await page.getByTestId("add-field").click();
  await page.getByTestId("field-name").fill("Lower potato field");
  await page.getByTestId("field-crop").selectOption("potato");
  await page.getByTestId("field-area").fill("4");
  await page.getByTestId("field-unit").selectOption("kanal");
  await page.getByTestId("field-planted").fill("2026-04-10");
  await page.getByTestId("field-save").click();
  await expect(page.getByTestId("field-card")).toContainText("Lower potato field");
  await expect(page.getByTestId("crop-summary-potato")).toContainText("4 kanal");

  await page.getByTestId("field-card").click();
  await page.getByTestId("type-irrigation").click();
  await page.getByTestId("activity-amount").fill("2 hours");
  await page.getByTestId("activity-photo-input").setInputFiles(EXAMPLE);
  await page.getByTestId("activity-save").click();
  await expect(page.getByTestId("activity-item")).toContainText("Irrigation");
  await expect(page.getByTestId("activity-item")).toContainText("2 hours");
  await expect(page.getByTestId("activity-photo")).toBeVisible();
  await expect(page.getByTestId("farm-sync")).toHaveAttribute("data-state", "synced", { timeout: 15_000 });

  // offline: records are still saved on the phone, and sync when the connection is back
  await page.context().setOffline(true);
  await page.getByTestId("type-fertilizer").click();
  await page.getByTestId("activity-amount").fill("1 bag");
  await page.getByTestId("activity-save").click();
  await expect(page.getByTestId("activity-item")).toHaveCount(2);
  await expect(page.getByTestId("farm-sync")).toHaveAttribute("data-state", "offline");
  await page.context().setOffline(false);
  await expect(page.getByTestId("farm-sync")).toHaveAttribute("data-state", "synced", { timeout: 15_000 });
  await shot(page, "farm-field-390");

  // after a reload everything is still there (IndexedDB), and the dashboard lists the farm update
  await page.reload();
  await expect(page.getByTestId("activity-item")).toHaveCount(2);
  await page.goto("/farm");
  await shot(page, "farm-390");
  await page.goto("/");
  await expect(page.getByTestId("recent-activity")).toContainText("Fertilizer");

  // the server really has the records: a second phone with the same recovery code sees the same farm
  await page.goto("/farm");
  await page.getByTestId("farm-recovery").locator("summary").click();
  const code = (await page.getByTestId("farm-key").textContent())?.trim() ?? "";
  expect(code.length).toBeGreaterThanOrEqual(32);
  const second = await openPage(browser, 390, 844, true);
  await second.goto("/farm");
  await second.getByTestId("farm-recovery").locator("summary").click();
  await second.getByPlaceholder("Code from your other phone").fill(code);
  await second.getByRole("button", { name: "Use code" }).click();
  await expect(second.getByTestId("field-card")).toContainText("Lower potato field", { timeout: 15_000 });
  await second.getByTestId("field-card").click();
  await expect(second.getByTestId("activity-item")).toHaveCount(2);
  await expect(second.getByTestId("activity-photo")).toBeVisible(); // the photo came from the server
  await second.context().close();
  await page.context().close();
});

test("no page is wider than a 390 px phone screen (no sideways scrolling)", async ({ browser }) => {
  const page = await openPage(browser, 390, 844, true);
  const wide: string[] = [];
  for (const path of ["/", "/scanner", "/live", "/farm", "/assistant", "/weather", "/crops", "/crops/wheat", "/tips", "/history", "/library", "/dashboard", "/about"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => {
      const root = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    if (overflow > 1) wide.push(`${path} (+${overflow}px)`);
  }
  expect(wide).toEqual([]);
  await page.context().close();
});

test("weather page says honestly when the weather service is off", async ({ browser }) => {
  const page = await openPage(browser, 1280, 900);
  await page.goto("/weather");
  await expect(page.getByTestId("weather-unavailable")).toContainText(/turned off|switched off|disabled|off/i);
  await page.context().close();
});

test("assistant: photo question goes through the scanner; chats are saved on the phone", async ({ browser }) => {
  const page = await openPage(browser, 1280, 900);
  await page.goto("/assistant");
  await page.getByTestId("assistant-photo-input").setInputFiles(EXAMPLE);
  await expect(page.getByTestId("chat-user").last()).toContainText("Early blight", { timeout: 30_000 });
  const answer = page.getByTestId("chat-assistant").last();
  await expect(answer).toContainText("Early blight", { timeout: 20_000 });
  await expect(answer.getByTestId("answer-source")).toContainText("Verified CropDoc knowledge");
  await shot(page, "assistant-photo-1280");
  await page.getByTestId("chat-new").click();
  await expect(page.getByTestId("chat-user")).toHaveCount(0);
  await page.getByTestId("chat-history-toggle").click();
  await expect(page.getByTestId("chat-history-item").first()).toContainText("Photo scan");
  await page.getByTestId("chat-history-item").first().click();
  await expect(page.getByTestId("chat-assistant").last()).toContainText("Early blight");
  await page.context().close();
});
