import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL === "chromium" ? undefined : "chrome",
  headless: true,
});
const errors = [];
mkdirSync("test-results", { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const host = await context.newPage(),
    guest = await context.newPage();
  for (const page of [host, guest]) {
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
  }
  await host.goto(base);
  await host.getByLabel("Tu nombre").fill("Quick Ana");
  await host
    .getByRole("button", { name: "Partida rápida", exact: true })
    .click();
  await host.getByTestId("room-code").waitFor();
  const code = await host.getByTestId("room-code").innerText();
  await guest.goto(base);
  await guest.getByLabel("Tu nombre").fill("Quick Luis");
  await guest
    .getByRole("button", { name: "Partida rápida", exact: true })
    .click();
  await guest.getByTestId("room-code").waitFor();
  assert.equal(
    await guest.getByTestId("room-code").innerText(),
    code,
    "quick matchmaking must find existing public lobby",
  );
  console.log("PASS quick play: both humans matched in same public room", code);
  await host.getByTestId("arena").waitFor({ timeout: 20000 });
  await guest.getByTestId("arena").waitFor();
  assert.equal(await host.locator(".lane").count(), 5);
  assert.equal(await host.locator(".lane .bot-tag").count(), 3);
  assert.equal(
    await guest.getByTestId("story-text").getAttribute("data-text"),
    await host.getByTestId("story-text").getAttribute("data-text"),
  );
  await host.waitForFunction(
    () =>
      [...document.querySelectorAll(".lane")]
        .filter((el) => !el.dataset.player.startsWith("Quick"))
        .some((el) => Number(el.dataset.progress) > 0.02),
    null,
    { timeout: 14000 },
  );
  await host.screenshot({
    path: "test-results/quick-play.png",
    fullPage: true,
  });
  console.log(
    "PASS bots: empty slots filled, host-controlled progress reaches other tab",
  );
  await guest.waitForFunction(() =>
    [...document.querySelectorAll(".lane")]
      .filter((el) => !el.dataset.player.startsWith("Quick"))
      .some((el) => Number(el.dataset.progress) > 0.02),
  );
  await host.close();
  await guest.close();
  const solo = await context.newPage();
  await solo.goto(base);
  await solo.getByLabel("Tu nombre").fill("Private Bot Test");
  await solo
    .getByRole("button", { name: "Crear sala privada", exact: true })
    .click();
  await solo.getByTestId("room-code").waitFor();
  assert.equal(await solo.locator(".bot-tag").count(), 0);
  await solo.getByRole("button", { name: "+ Añadir bot", exact: true }).click();
  await solo.locator(".bot-tag").waitFor();
  await solo.getByRole("button", { name: /Quitar bot/ }).click();
  assert.equal(await solo.locator(".bot-tag").count(), 0);
  await solo.getByRole("button", { name: "+ Añadir bot", exact: true }).click();
  await solo
    .getByRole("button", { name: "Estoy preparado", exact: true })
    .click();
  await solo.getByRole("button", { name: "Entrar en la oscuridad" }).click();
  await solo
    .getByRole("heading", { name: "Los que cruzaron el bosque." })
    .waitFor({ timeout: 65000 });
  await solo.getByRole("heading", { name: "CLASIFICACIÓN FINAL" }).waitFor();
  assert.equal(await solo.locator(".rank-row").count(), 2);
  await solo.screenshot({
    path: "test-results/bot-results.png",
    fullPage: true,
  });
  console.log(
    "PASS private bots: explicit add/remove, full round resolves bot and human results",
  );
  await solo
    .locator(".room-topline")
    .getByRole("button", { name: "Salir de la sala", exact: true })
    .click();
  await solo.setViewportSize({ width: 1280, height: 720 });
  await solo
    .getByRole("button", { name: "Jugar con bots", exact: false })
    .click();
  await solo.getByTestId("arena").waitFor();
  assert.equal(await solo.locator(".lane").count(), 5);
  assert.equal(await solo.locator(".lane .bot-tag").count(), 4);
  await solo.getByTestId("story-text").waitFor();
  await solo.screenshot({
    path: "test-results/solo-practice.png",
    fullPage: true,
  });
  const box = await solo.getByTestId("story-text").boundingBox();
  assert.ok(
    box.y + box.height <= 720,
    "typing story must be visible on a short desktop viewport",
  );
  console.log(
    "PASS instant solo practice: one click starts 4 bots, story visible at 720px",
  );
  assert.deepEqual(errors, []);
  const report = {
    ok: true,
    base,
    quickMatchmaking: true,
    publicRooms: true,
    botFill: true,
    botSync: true,
    privateBots: true,
    botResults: true,
    errors,
    testedAt: new Date().toISOString(),
  };
  writeFileSync("test-results/bots-e2e.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
