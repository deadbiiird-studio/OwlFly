import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit, devices } from "playwright";

const port = 18829;
const url = "http://127.0.0.1:" + port + "/index.html";
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", "web"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser;
try {
  for (let n=0; n<50; n++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    if (n===49) throw Error("Local game server did not start");
    await sleep(100);
  }
  const engine = process.env.OWL_QA_BROWSER === "chromium" ? chromium : webkit;
  const profile = engine === chromium ? "Pixel 7" : "iPhone 13";
  browser = await engine.launch();
  const context = await browser.newContext({ ...devices[profile] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    // Simulate Safari media activation that never resolves.
    const Native = window.AudioContext || window.webkitAudioContext;
    if (Native) {
      const proto = Native.prototype;
      Object.defineProperty(proto, "resume", { configurable: true, value: () => new Promise(() => {}) });
      try { Object.defineProperty(proto, "state", { configurable: true, get: () => "suspended" }); } catch {}
    }
    window.__launchSeen = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (this.canvas.id === "game" && ["Tap to start","GO!"].includes(String(text))) window.__launchSeen.push(String(text));
      return original.call(this, text, ...args);
    };
  });
  // Hold a building request open so the entire sprite preload cannot settle.
  let held;
  await page.route("**/assets/obstacles/buildings/building_01.png", route => { held = route; });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("#startBtn").waitFor({ state: "visible", timeout: 12000 });
  await page.locator(".menuFlightOwl.framesReady").waitFor({ state: "attached", timeout: 10000 });
  await page.waitForFunction(() => {
    const x = document.querySelector(".menuFlightOwl").getBoundingClientRect().x;
    return x > 18 && x < innerWidth / 2;
  }, null, { timeout: 10000 });
  const firstX = await page.locator(".menuFlightOwl").evaluate(el => el.getBoundingClientRect().x);
  await page.waitForTimeout(180);
  const secondX = await page.locator(".menuFlightOwl").evaluate(el => el.getBoundingClientRect().x);
  assert.ok(secondX > firstX, "decoded owl moves left to right");
  assert.equal(await page.locator(".menuFlightFrame").evaluateAll(frames => frames.every(i => i.complete && i.naturalWidth > 0)), true);
  let stable = 0;
  for (let n=0;n<12;n++) {
    if (await page.locator(".menuFlightFrame").evaluateAll(frames => frames.filter(i => Number(getComputedStyle(i).opacity) > .9).length) === 1) stable++;
    await page.waitForTimeout(38);
  }
  assert.ok(stable >= 10, "one decoded wing pose visible across sampled animation frames");
  assert.ok(held, "building preload deliberately held");
  // A real touch gesture; no second click or browser resets.
  await page.locator("#startBtn").tap();
  const departure = page.locator(".menuDeparting .menuFlightTrack");
  await departure.waitFor({ state: "attached" });
  assert.equal(await departure.evaluate(el => getComputedStyle(el).animationDuration), "2s");
  await page.waitForTimeout(300);
  const departureX = await departure.evaluate(el => el.getBoundingClientRect().x);
  await page.waitForTimeout(180);
  assert.ok(await departure.evaluate(el => el.getBoundingClientRect().x) < departureX, "departure moves right to left at the normalized duration");
  await page.locator("#journeyEndless").tap({ timeout: 12000 });
  await page.waitForFunction(() => document.querySelector("#hud:not(.hidden)") && document.querySelector("#menu.hidden"), null, { timeout: 3000 });
  await page.waitForFunction(() => window.__launchSeen.includes("Tap to start"), null, { timeout: 2500 });
  await page.waitForTimeout(3600);
  assert.equal(await page.evaluate(() => window.__launchSeen.includes("GO!")), false, "no automatic start");
  await page.locator("#game").tap();
  await page.waitForFunction(() => window.__launchSeen.includes("GO!"), null, { timeout: 2500 });
  console.log("PASS " + profile + " Fly enters ready state even with stalled media and sprite loading");
  await held.abort().catch(() => {});
  await page.unrouteAll({ behavior: "ignoreErrors" });
  // Warm navigation and accessibility path in the same context, preserving storage.
  await page.evaluate(() => localStorage.setItem("owlfly_qa_sentinel", "kept"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#startBtn").waitFor({ state: "visible", timeout: 12000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("owlfly_qa_sentinel")), "kept");
  await page.locator("#startBtn").tap();
  await page.locator("#journeyEndless").tap({ timeout: 12000 });
  await page.waitForFunction(() => document.querySelector("#hud:not(.hidden)") && document.querySelector("#menu.hidden"), null, { timeout: 2000 });
  await page.waitForFunction(() => window.__launchSeen.includes("Tap to start"), null, { timeout: 2500 });
  await page.locator("#game").tap();
  await page.waitForFunction(() => window.__launchSeen.includes("GO!"), null, { timeout: 2500 });
  assert.deepEqual(errors, []);
  console.log("PASS warm reload, saved storage, reduced-motion touch and no uncaught runtime exceptions");
} finally {
  await browser?.close();
  server.kill();
}
