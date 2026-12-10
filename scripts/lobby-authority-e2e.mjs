import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.env.TEST_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL === "chromium" ? undefined : "chrome",
  headless: true,
});
const checks = [];
mkdirSync("test-results", { recursive: true });
async function check(name, run) {
  try {
    await run();
    checks.push({ name, ok: true });
    console.log("PASS", name);
  } catch (error) {
    checks.push({ name, ok: false, error: error.message });
    console.log("FAIL", name, error.message);
  }
}
try {
  await check(
    "rejected client never sees a usable lobby or waits for the host",
    async () => {
      const context = await browser.newContext();
      try {
        const host = await context.newPage(),
          guest = await context.newPage();
        await host.goto(base);
        await host.getByLabel("Tu nombre").fill("Owner");
        await host
          .getByRole("button", { name: "Crear sala privada", exact: true })
          .click();
        await host.getByTestId("room-code").waitFor();
        const code = await host.getByTestId("room-code").innerText();
        for (let i = 0; i < 4; i++)
          await host
            .getByRole("button", { name: "+ Añadir bot", exact: true })
            .click();
        await guest.goto(`${base}/?room=${code}`);
        await guest.getByLabel("Tu nombre").fill("Rejected guest");
        await guest
          .getByRole("button", { name: "Unirse con código", exact: true })
          .click();
        await guest.getByRole("alert").filter({ hasText: /llena/ }).waitFor();
        await guest.screenshot({
          path: "test-results/rejected-lobby.png",
          fullPage: true,
        });
        assert.equal(
          await guest.locator(".lobby-grid").count(),
          0,
          "a rejected player must not see another player’s lobby as their own",
        );
        assert.equal(
          await guest
            .getByText("Esperando al anfitrión…", { exact: true })
            .count(),
          0,
        );
      } finally {
        await context.close();
      }
    },
  );
  await check(
    "public match starts when the host tab simulation timer is suspended",
    async () => {
      const context = await browser.newContext();
      // Exercise real Supabase in an isolated directory, away from live players.
      const directory = `mancha:directory:es:test-${crypto.randomUUID()}`;
      await context.routeWebSocket("**/realtime/v1/websocket**", (ws) => {
        const server = ws.connectToServer();
        ws.onMessage((message) =>
          server.send(
            typeof message === "string"
              ? message.replaceAll("mancha:directory:es", directory)
              : message,
          ),
        );
        server.onMessage((message) =>
          ws.send(
            typeof message === "string"
              ? message.replaceAll(directory, "mancha:directory:es")
              : message,
          ),
        );
      });
      try {
        const host = await context.newPage(),
          guest = await context.newPage();
        await host.addInitScript(() => {
          const original = window.setInterval.bind(window);
          window.setInterval = (handler, delay, ...args) =>
            original(delay === 100 ? () => {} : handler, delay, ...args);
        });
        await host.goto(base);
        await host.getByLabel("Tu nombre").fill("Background host");
        await host
          .getByRole("button", { name: "Partida rápida", exact: true })
          .click();
        await host.getByTestId("room-code").waitFor();
        const code = await host.getByTestId("room-code").innerText();
        await guest.goto(base);
        await guest.getByLabel("Tu nombre").fill("Foreground guest");
        await guest
          .getByRole("button", { name: "Partida rápida", exact: true })
          .click();
        await guest.getByTestId("room-code").waitFor();
        assert.equal(await guest.getByTestId("room-code").innerText(), code);
        await guest.getByTestId("arena").waitFor({ timeout: 18000 });
        assert.equal(await guest.locator(".lane").count(), 5);
        assert.equal(await guest.locator(".lane .bot-tag").count(), 3);
        await guest.waitForFunction(
          () =>
            [...document.querySelectorAll(".lane:has(.bot-tag)")].some(
              (el) => Number(el.dataset.progress) > 0.02,
            ),
          null,
          { timeout: 12000 },
        );
        await guest.screenshot({
          path: "test-results/background-host-race.png",
          fullPage: true,
        });
      } finally {
        await context.close();
      }
    },
  );
  await check(
    "leaving and rejoining keeps one identity and the correct host",
    async () => {
      const context = await browser.newContext();
      try {
        const host = await context.newPage(),
          guest = await context.newPage();
        await guest.addInitScript(() => {
          const send = WebSocket.prototype.send;
          WebSocket.prototype.send = function (data) {
            if (typeof data === "string" && data.includes("phx_leave")) {
              setTimeout(() => send.call(this, data), 250);
              return;
            }
            return send.call(this, data);
          };
        });
        await host.goto(base);
        await host.getByLabel("Tu nombre").fill("Persistent owner");
        await host
          .getByRole("button", { name: "Crear sala privada", exact: true })
          .click();
        await host.getByTestId("room-code").waitFor();
        const code = await host.getByTestId("room-code").innerText();
        await guest.goto(`${base}/?room=${code}`);
        for (let i = 0; i < 3; i++) {
          if (i > 0) {
            await guest
              .getByRole("tab", { name: "Unirse con código", exact: true })
              .click();
            await guest.getByLabel("Código de sala").fill(code);
          }
          await guest.getByLabel("Tu nombre").fill(`Returning guest ${i}`);
          await guest
            .getByRole("button", { name: "Unirse con código", exact: true })
            .click();
          await guest.locator(".lobby-grid").waitFor();
          await host
            .getByText(`Returning guest ${i}`, { exact: true })
            .waitFor();
          assert.equal(
            await guest
              .locator(".player-identity small")
              .filter({ hasText: "TÚ" })
              .count(),
            1,
          );
          assert.equal(
            await host
              .locator(".player-identity small")
              .filter({ hasText: "TÚ" })
              .count(),
            1,
          );
          // Presence join/leave diffs from two sockets may arrive in either order.
          await host.waitForFunction(
            () => document.querySelectorAll(".player-identity").length === 2,
            null,
            { timeout: 8000 },
          );
          assert.equal(await host.locator(".player-identity").count(), 2);
          assert.equal(
            await host
              .getByRole("button", {
                name: "Entrar en la oscuridad",
                exact: true,
              })
              .count(),
            1,
          );
          assert.equal(
            await guest
              .getByRole("button", {
                name: "Entrar en la oscuridad",
                exact: true,
              })
              .count(),
            0,
          );
          await guest
            .getByRole("button", { name: "Salir de la sala", exact: true })
            .click();
        }
      } finally {
        await context.close();
      }
    },
  );
  writeFileSync(
    "test-results/lobby-authority-e2e.json",
    JSON.stringify(
      { base, checks, testedAt: new Date().toISOString() },
      null,
      2,
    ),
  );
  if (checks.some((c) => !c.ok)) process.exitCode = 1;
} finally {
  await browser.close();
}
