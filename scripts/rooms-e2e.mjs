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
  const context = await browser.newContext();
  const pages = [];
  for (let i = 0; i < 6; i++) {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    pages.push(page);
  }
  await pages[0].goto(base);
  await pages[0].getByLabel("Tu nombre").fill("Runner 1");
  await pages[0]
    .getByRole("button", { name: "Crear sala privada", exact: true })
    .click();
  await pages[0].getByTestId("room-code").waitFor();
  const code = await pages[0].getByTestId("room-code").innerText();
  for (let i = 1; i < 6; i++) {
    await pages[i].goto(`${base}/?room=${code}`);
    await pages[i].getByLabel("Tu nombre").fill(`Runner ${i + 1}`);
    await pages[i]
      .getByRole("button", { name: "Unirse con código", exact: true })
      .click();
    if (i < 5)
      await pages[0].getByText(`Runner ${i + 1}`, { exact: true }).waitFor();
  }
  await pages[5].getByRole("alert").filter({ hasText: /llena/ }).waitFor();
  assert.equal(await pages[0].locator(".player-identity").count(), 5);
  const colors = await pages[0]
    .locator(".player-row:has(.player-identity)")
    .evaluateAll((rows) =>
      rows.map((row) => row.style.getPropertyValue("--runner-color")),
    );
  assert.equal(new Set(colors).size, 5, "five distinct player colors");
  console.log(
    "PASS room capacity: 5 human players, distinct colors, sixth rejected",
  );
  await pages[5]
    .getByRole("button", { name: "Salir de la sala", exact: true })
    .click();
  await pages[4]
    .getByRole("button", { name: "Salir de la sala", exact: true })
    .click();
  await pages[0].getByText("Esperando un corredor…", { exact: true }).waitFor();
  for (let i = 0; i < 5; i++) await pages[i].close();
  await pages[5].getByLabel("Tu nombre").fill("Invalid code");
  await pages[5]
    .getByRole("tab", { name: "Unirse con código", exact: true })
    .click();
  await pages[5].getByLabel("Código de sala").fill("ZZZZZZ");
  await pages[5]
    .getByRole("button", { name: "Unirse con código", exact: true })
    .click();
  await pages[5]
    .getByRole("alert")
    .filter({ hasText: /no existe/ })
    .waitFor({ timeout: 14000 });
  console.log("PASS missing room: actionable error shown");
  await pages[5]
    .getByRole("button", { name: "Salir de la sala", exact: true })
    .click();
  await pages[5]
    .getByRole("button", { name: "EN English", exact: true })
    .click();
  await pages[5].getByLabel("Your name").fill("English runner");
  await pages[5]
    .getByRole("button", { name: "Create private room", exact: true })
    .click();
  await pages[5].getByTestId("room-code").waitFor();
  await pages[5]
    .getByRole("button", { name: "+ Add bot", exact: true })
    .click();
  await pages[5]
    .getByRole("button", { name: "I'm ready", exact: true })
    .click();
  await pages[5]
    .getByRole("button", { name: "Enter the darkness", exact: true })
    .click();
  await pages[5].getByTestId("story-text").waitFor();
  assert.match(
    await pages[5].getByTestId("story-text").getAttribute("data-text"),
    /^you /,
  );
  const sound = pages[5].getByRole("button", {
    name: "Enable sound",
    exact: true,
  });
  await sound.click();
  assert.equal(
    await pages[5]
      .getByRole("button", { name: "Mute sound", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  await pages[5]
    .getByRole("button", { name: "Mute sound", exact: true })
    .click();
  console.log("PASS English story and optional sound toggle");
  assert.deepEqual(errors, []);
  mkdirSync("test-results", { recursive: true });
  writeFileSync(
    "test-results/rooms-e2e.json",
    JSON.stringify(
      {
        ok: true,
        base,
        fiveHumans: true,
        uniqueColors: true,
        sixthRejected: true,
        missingRoom: true,
        english: true,
        sound: true,
        errors,
        testedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
