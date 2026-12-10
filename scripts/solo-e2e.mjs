import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL === "chromium" ? undefined : "chrome",
  headless: true,
});
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByLabel("Nivel de bots").selectOption("nightmare");
  assert.ok(
    (await page.getByLabel("Tu nombre").inputValue()).length > 0,
    "new visitor gets a suggested nickname",
  );
  await page.getByRole("button", { name: /Jugar con bots/ }).click();
  await page.getByTestId("arena").waitFor();
  assert.equal(await page.locator(".lane").count(), 5);
  assert.equal(await page.locator(".lane .bot-tag").count(), 4);
  await page.locator(".countdown-overlay").waitFor({ state: "hidden" });
  const box = await page.getByTestId("story-text").boundingBox();
  assert.ok(
    box.y + box.height <= 720,
    `story ends at ${box.y + box.height}px; must be visible at 720px`,
  );
  const text = await page.getByTestId("story-text").getAttribute("data-text");
  await page.getByTestId("typing-panel").click();
  await page.keyboard.type(text.slice(0, 20).toUpperCase(), { delay: 45 });
  await page.waitForFunction(() =>
    document.querySelector(".typing-counter").textContent.startsWith("20"),
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".lane:has(.bot-tag)")].some(
      (el) => Number(el.dataset.progress) > 0.01,
    ),
  );
  mkdirSync("test-results", { recursive: true });
  await page.screenshot({
    path: "test-results/solo-practice.png",
    fullPage: true,
  });
  await page
    .getByRole("heading", { name: "CLASIFICACIÓN FINAL" })
    .waitFor({ timeout: 30000 });
  const fastestWpm = Number(
    await page
      .locator(".rank-row")
      .first()
      .locator(".rank-wpm strong")
      .innerText(),
  );
  assert.ok(
    fastestWpm >= 90,
    `nightmare bot must be competitive: observed ${fastestWpm} WPM`,
  );
  console.log(`PASS nightmare bot: ${fastestWpm} WPM in a complete race`);
  assert.deepEqual(errors, []);
  const report = {
    ok: true,
    base,
    instantSolo: true,
    fourBots: true,
    visibleStory720: true,
    uppercaseTyping: true,
    botProgress: true,
    nightmareSpeed: fastestWpm,
    errors,
    testedAt: new Date().toISOString(),
  };
  writeFileSync("test-results/solo-e2e.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
