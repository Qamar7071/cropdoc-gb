/* Staff admin, market prices, expert directory and farmers' questions, against the real backend.
   Nothing is pre-filled: pages start empty and show data only after staff entered it with a source. */
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "../../results/ui");
const EXAMPLE = resolve(HERE, "../public/examples/early-blight.jpg");
const ADMIN = { user: process.env.E2E_ADMIN_USERNAME ?? "", pass: process.env.E2E_ADMIN_PASSWORD ?? "" };
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: "serial" });

async function signIn(page: Page, user: string, pass: string) {
  await page.goto("/admin");
  await page.getByTestId("admin-username").fill(user);
  await page.getByTestId("admin-password").fill(pass);
  await page.getByTestId("admin-submit").click();
  await expect(page.getByTestId("admin-logout")).toBeVisible();
}

test("empty until staff add sourced data; a farmer's question gets an expert's answer", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto("/market");
  await expect(page.getByTestId("market-empty")).toContainText("No verified prices yet");
  await page.goto("/experts");
  await expect(page.getByTestId("experts-empty")).toBeVisible();
  // the farmer asks with a photo (no account: the phone's farm key identifies the question)
  await page.getByTestId("ask-question").fill("Brown spots on my potato leaves after rain. What should I do?");
  await page.getByTestId("ask-photos").setInputFiles(EXAMPLE);
  await page.getByTestId("ask-send").click();
  await expect(page.getByTestId("my-question")).toContainText("Waiting for an answer");

  await signIn(page, ADMIN.user, ADMIN.pass);
  await expect(page.getByTestId("admin-overview")).toBeVisible();
  await page.getByTestId("admin-tab-market").click();
  await page.getByTestId("price-crop").fill("potato");
  await page.getByTestId("price-market").fill("Gilgit vegetable market");
  await page.getByTestId("price-value").fill("120");
  await page.getByTestId("price-source").fill("E2E test entry (not a real price)");
  await page.getByTestId("price-save").click();
  await page.getByTestId("admin-tab-experts").click();
  await page.getByTestId("expert-name").fill("E2E Test Expert");
  await page.getByTestId("expert-district").selectOption("Gilgit");
  await page.getByTestId("expert-phone").fill("0000-0000000");
  await page.getByTestId("expert-verification").fill("Test entry made by the e2e suite");
  await page.getByTestId("expert-save").click();
  await page.getByTestId("admin-tab-questions").click();
  const question = page.getByTestId("admin-question").first();
  await expect(question).toContainText("Brown spots on my potato leaves");
  await expect(question.locator("img")).toBeVisible(); // the farmer's photo reaches the expert
  await question.getByTestId("admin-answer").fill("This looks like early blight. Remove the spotted lower leaves and send a closer photo.");
  await question.getByTestId("admin-answer-send").click();
  await page.screenshot({ path: `${SHOTS}/admin-1280.jpg`, type: "jpeg", quality: 78, fullPage: true });

  await page.goto("/market");
  await expect(page.getByTestId("market-row")).toContainText("Gilgit vegetable market");
  await expect(page.getByTestId("market-row")).toContainText("E2E test entry");
  await page.goto("/experts");
  await expect(page.getByTestId("expert-card")).toContainText("E2E Test Expert");
  await expect(page.getByTestId("expert-answer")).toContainText("early blight");
  await page.screenshot({ path: `${SHOTS}/experts-1280.jpg`, type: "jpeg", quality: 78, fullPage: true });
  await context.close();
});

test("a translator proposes Shina text; it appears only after someone else approves it", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await signIn(page, ADMIN.user, ADMIN.pass);
  await page.getByTestId("admin-tab-staff").click();
  await page.getByTestId("staff-username").fill("translator-e2e");
  await page.getByTestId("staff-role").selectOption("translator");
  await page.getByTestId("staff-password").fill("translator-e2e-password");
  await page.getByTestId("staff-save").click();
  await expect(page.getByTestId("admin-staff")).toContainText("translator-e2e");
  await page.getByTestId("admin-logout").click();

  await signIn(page, "translator-e2e", "translator-e2e-password");
  await expect(page.getByTestId("admin-tab-market")).toHaveCount(0); // translators see only translations
  await page.getByTestId("translation-filter").fill("Market Rates");
  const row = page.getByTestId("translation-row").filter({ hasText: "nav.market" });
  await row.locator("input").fill("E2E-SHINA-MARKET");
  await row.getByTestId("translation-propose").click();
  await expect(row).toContainText("draft");
  await expect(row.getByTestId("translation-approve")).toHaveCount(0); // cannot approve own text
  expect((await (await page.request.get("/api/i18n/scl")).json()).strings).toEqual({});
  await page.getByTestId("admin-logout").click();

  await signIn(page, ADMIN.user, ADMIN.pass);
  await page.getByTestId("admin-tab-translations").click();
  await page.getByTestId("translation-filter").fill("Market Rates");
  const pending = page.getByTestId("translation-row").filter({ hasText: "nav.market" });
  await pending.getByTestId("translation-approve").click();
  await expect(pending).toContainText("approved");
  await page.goto("/");
  await page.getByTestId("welcome-lang-scl").click();
  await expect(page.getByTestId("tile-market")).toContainText("E2E-SHINA-MARKET");
  await context.close();
});
