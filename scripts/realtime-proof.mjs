import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { chromium } = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1209-1414-0_26.1209.1414.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
try {
  const context = await browser.newContext()
  const host = await context.newPage()
  const guest = await context.newPage()
  for (const page of [host, guest]) page.on('pageerror', e => errors.push(e.message))
  const base = process.env.TEST_URL || 'http://127.0.0.1:5173'
  await host.goto(base)
  await host.getByPlaceholder('Nombre del corredor').fill('Ana prueba')
  await host.getByRole('button', { name: 'Crear sala privada' }).click()
  await host.getByRole('heading', { name: /Sala [A-Z0-9]{6}/ }).waitFor()
  const code = (await host.getByRole('heading', { name: /Sala / }).textContent()).split(' ')[1]
  await guest.goto(`${base}/?room=${code}`)
  await guest.getByPlaceholder('Nombre del corredor').fill('Luis prueba')
  await guest.getByRole('button', { name: 'Unirse con código' }).click()
  await host.getByText('Presence · 2 jugadores conectados').waitFor()
  await guest.getByText('Presence · 2 jugadores conectados').waitFor()
  await host.getByRole('button', { name: /Probar Broadcast/ }).click()
  await guest.waitForFunction(() => [...document.querySelectorAll('progress')].some(p => p.value === 0.1))
  await guest.getByRole('button', { name: /Probar Broadcast/ }).click()
  await host.waitForFunction(() => [...document.querySelectorAll('progress')].filter(p => p.value === 0.1).length === 2)
  assert.equal(errors.length, 0)
  mkdirSync('test-results', { recursive: true })
  await host.screenshot({ path: 'test-results/realtime-proof.png', fullPage: true })
  writeFileSync('test-results/realtime-proof.json', JSON.stringify({ ok: true, base, room: code, players: 2, presence: true, broadcastBothDirections: true, errors, testedAt: new Date().toISOString() }, null, 2))
  console.log(JSON.stringify({ ok: true, room: code, presence: '2 players in both tabs', broadcast: 'bidirectional confirmed', errors }))
} finally { await browser.close() }
