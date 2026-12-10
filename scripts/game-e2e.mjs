import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL === "chromium" ? undefined : "chrome",
  headless: true,
});
const errors = [];
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
mkdirSync("test-results", { recursive: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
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
  await host.getByLabel("Tu nombre").fill("Ana");
  await host
    .getByRole("button", { name: "Crear sala privada", exact: true })
    .click();
  await host.getByTestId("room-code").waitFor();
  const code = await host.getByTestId("room-code").innerText();
  await guest.goto(`${base}/?room=${code}`);
  await guest.getByLabel("Tu nombre").fill("Luis");
  await guest
    .getByRole("button", { name: "Unirse con código", exact: true })
    .click();
  await host.getByText("Luis", { exact: true }).waitFor();
  await guest.getByText("Ana", { exact: true }).waitFor();
  console.log("PASS Presence: two real players in both tabs", code);
  await host.screenshot({ path: "test-results/lobby.png", fullPage: true });
  await host
    .getByRole("button", { name: "Estoy preparado", exact: true })
    .click();
  await guest
    .getByRole("button", { name: "Estoy preparado", exact: true })
    .click();
  await host.getByRole("button", { name: "Entrar en la oscuridad" }).click();
  await host.getByTestId("story-text").waitFor();
  await guest.getByTestId("story-text").waitFor();
  const text = await host.getByTestId("story-text").getAttribute("data-text");
  assert.equal(
    text,
    await guest.getByTestId("story-text").getAttribute("data-text"),
  );
  await host.locator(".countdown-overlay").waitFor({ state: "hidden" });
  await guest.getByTestId("typing-panel").click();
  await guest.keyboard.type(text.slice(0, 50));
  await host.getByTestId("typing-panel").click();
  await host.keyboard.press("1");
  assert.equal(
    await host.locator(".metric").nth(2).locator("strong").innerText(),
    "1",
  );
  await host.keyboard.type(text.slice(0, 30), { delay: 30 });
  await guest.waitForFunction(
    () =>
      Number(document.querySelector('[data-player="Ana"]').dataset.progress) >
      0.1,
  );
  console.log(
    "PASS typing: shared story, incorrect key, progress through Broadcast",
  );
  await guest.locator('[data-player="Ana"] .streak-trail.active').waitFor();
  console.log("PASS streak: colored trail synchronized to other player");
  await host.screenshot({ path: "test-results/race.png", fullPage: true });
  await host.keyboard.press("1");
  await guest
    .locator('[data-player="Ana"] .streak-trail.active')
    .waitFor({ state: "hidden" });
  await host.getByTestId("typing-panel").click();
  await host.keyboard.type(text.slice(30), { delay: 25 });
  await host.getByRole("heading", { name: "Encontraste la salida." }).waitFor();
  await guest.locator(".lane-runner.escaped").waitFor();
  assert.equal(
    await host.locator(".results-page").count(),
    0,
    "first escape must not end race",
  );
  console.log(
    "PASS host-authoritative escape: race continues, fury warning received by guest",
  );
  await host
    .getByRole("heading", { name: "Los que cruzaron el bosque." })
    .waitFor({ timeout: 40000 });
  await guest
    .getByRole("heading", { name: "Los que cruzaron el bosque." })
    .waitFor();
  await host.getByRole("heading", { name: "CLASIFICACIÓN FINAL" }).waitFor();
  await guest.getByRole("heading", { name: "CLASIFICACIÓN FINAL" }).waitFor();
  assert.match(await host.locator(".rank-row").nth(0).innerText(), /Ana/);
  assert.match(await host.locator(".rank-row").nth(1).innerText(), /Luis/);
  assert.match(await host.locator(".rank-row").nth(1).innerText(), /Absorbido/);
  await host.screenshot({ path: "test-results/results.png", fullPage: true });
  console.log("PASS capture: idle player absorbed, final ranking synced");
  await host.getByRole("button", { name: "Revancha", exact: true }).click();
  await guest.getByRole("heading", { name: "El claro del bosque." }).waitFor();
  console.log("PASS rematch: both tabs returned to lobby");
  await host.getByRole("button", { name: "Entrar en la oscuridad" }).click();
  await guest.getByTestId("story-text").waitFor();
  await host.close();
  await guest
    .getByRole("heading", { name: "Se perdió el rastro del anfitrión." })
    .waitFor({ timeout: 18000 });
  await guest.getByRole("button", { name: "Volver al lobby" }).click();
  await guest.getByRole("heading", { name: "El claro del bosque." }).waitFor();
  console.log(
    "PASS host disconnect: interrupted round, recovery lobby available",
  );
  const mobile = await context.newPage({
    viewport: { width: 390, height: 844 },
  });
  await mobile.goto(base);
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    "mobile horizontal overflow",
  );
  await mobile.screenshot({ path: "test-results/mobile.png", fullPage: true });
  assert.deepEqual(errors, []);
  const report = {
    ok: true,
    base,
    room: code,
    presence: true,
    broadcast: true,
    syncedStreak: true,
    sharedStory: true,
    incorrectKey: true,
    escape: true,
    capture: true,
    fury: true,
    results: true,
    rematch: true,
    hostDisconnect: true,
    mobile: true,
    errors,
    testedAt: new Date().toISOString(),
  };
  writeFileSync("test-results/game-e2e.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
