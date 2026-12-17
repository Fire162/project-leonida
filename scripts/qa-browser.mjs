import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const cwd = process.cwd();
const out = resolve(cwd, "dist");
const reports = resolve(cwd, process.env.LEONIDA_QA_REPORTS || "test-results/leonida");
assert.ok(existsSync(resolve(out, "index.html")), "Run npm run build first");
await mkdir(reports, { recursive: true });
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
    const file = resolve(out, path === "/" ? "index.html" : "." + path);
    if (!file.startsWith(out + sep) || !["GET", "HEAD"].includes(req.method ?? "")) throw Error("Not found");
    const bytes = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream", "Content-Length": bytes.length });
    res.end(req.method === "HEAD" ? undefined : bytes);
  } catch {
    res.writeHead(404).end("Not found");
  }
});
await Promise.all([once(server, "listening"), server.listen(0, "127.0.0.1")]);
const origin = "http://127.0.0.1:" + server.address().port;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync("/tmp/chromium") ? "/tmp/chromium" : undefined);
let browser;
const results = [];
const listIssues = [];
const trace = (message) => { if (process.env.LEONIDA_QA_TRACE === "1") console.log(message); };
const pause = (ms) => new Promise(r => setTimeout(r, ms));
const state = (page) => page.evaluate(() => window.leonidaQA?.state);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function waitState(page, predicate, message, timeout = 25000) {
  const end = Date.now() + timeout;
  let now;
  do {
    now = await state(page);
    if (now && predicate(now)) return now;
    await pause(70);
  } while (Date.now() < end);
  assert.fail(message + " (position " + JSON.stringify(now?.position) + ", active " + now?.active + ")");
}
async function ensureNoOverflow(page) {
  assert.ok(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) <= window.innerWidth + 1),
    "Horizontal overflow");
}
async function sceneColors(page) {
  const direct = await page.evaluate(() => window.leonidaQA?.frame?.());
  const encodedFrame = direct || "data:image/png;base64," + (await page.screenshot({ timeout: 45000 })).toString("base64");
  const colors = await page.evaluate(async (encoded) => {
    const image = new Image();
    image.src = encoded;
    await image.decode();
    const sample = document.createElement("canvas");
    sample.width = 128; sample.height = 72;
    const ctx = sample.getContext("2d");
    ctx.drawImage(image, image.width * .18, image.height * .16, image.width * .64, image.height * .66, 0, 0, 128, 72);
    const bits = ctx.getImageData(0, 0, 128, 72).data;
    const palette = new Set();
    let visible = 0;
    for (let i = 0; i < bits.length; i += 4) {
      palette.add(((bits[i] >> 4) << 8) | ((bits[i + 1] >> 4) << 4) | (bits[i + 2] >> 4));
      if (Math.max(bits[i], bits[i + 1], bits[i + 2]) > 28) visible++;
    }
    return { bins: palette.size, visible };
  }, encodedFrame);
  assert.ok(colors.bins >= 15 && colors.visible > 128 * 72 * .5, "Game canvas is blank or mostly unlit: " + JSON.stringify(colors));
  return colors;
}

function collect(page, name) {
  const issues = [];
  page.on("pageerror", error => issues.push("Page error: " + error.message));
  page.on("console", message => { if (message.type() === "error") issues.push("Console error: " + message.text()); });
  page.on("request", request => {
    const url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== origin)
      issues.push("Unexpected remote request: " + url.origin);
  });
  page.on("response", response => { if (response.status() >= 400) issues.push(response.status() + " " + response.url()); });
  listIssues.push({ name, issues });
  return issues;
}
async function begin(page, mobile) {
  await page.goto(origin + "/?qa=1", { waitUntil: "load" });
  await page.locator("#game[data-ready=true]").waitFor({ timeout: 16000 });
  const btn = page.getByTestId("start-game");
  if(mobile) await btn.tap(); else await btn.click();
  await waitState(page, s => s.playing, "The start control did not enter the game");
  await page.getByTestId("game-canvas").waitFor({ state: "visible" });
  await ensureNoOverflow(page);
}
async function holdKey(page, key, predicate, description, timeout) {
  await page.keyboard.down(key);
  try { return await waitState(page, predicate, description, timeout); }
  finally { await page.keyboard.up(key); }
}
async function openDialer(page, mobile) {
  if (mobile) await page.locator('#touch [data-command="phone"]').tap();
  else await page.keyboard.press("p");
  const dialog = page.getByRole("dialog", { name: "Leonida phone" });
  await dialog.waitFor();
  const dial = dialog.locator('[data-app="dial"]');
  if (mobile) await dial.tap(); else await dial.click();
  await dialog.getByTestId("cheat-code").waitFor();
  trace("Opened phone Dialer");
  return dialog;
}
async function dial(dialog, code) {
  await dialog.getByTestId("cheat-code").fill(code);
  await dialog.getByTestId("submit-cheat").click();
}
async function closePhone(dialog) {
  await dialog.getByRole("button", { name: "Close phone" }).click();
  await dialog.waitFor({ state: "hidden" });
}

async function desktop() {
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const issues = collect(page, "desktop");
  try {
    await begin(page, false);
    const gpsPhone = await openDialer(page, false);
    await gpsPhone.locator('[data-app="map"]').click();
    await gpsPhone.locator(".ln-locations button").first().click();
    await waitState(page, s => s.waypoint?.x === 43 && s.waypoint?.z === 70,
      "Picking Marina Loft did not set that GPS waypoint");
    await gpsPhone.locator('[data-action="clear-waypoint"]').click();
    await waitState(page, s => s.waypoint === null, "Clear pin did not remove the GPS waypoint");
    trace("GPS waypoint set and cleared");
    await closePhone(gpsPhone);
    const colors = await sceneColors(page);
    trace("WebGL frame: " + JSON.stringify(colors));
    const initial = await state(page);
    assert.ok(initial.actors.some(a => a.kind === "poi" || a.kind === "traffic"), "No living city markers at spawn");
    const parked = initial.actors.find(a => a.kind === "vehicle");
    assert.ok(parked, "The starting coupe did not appear");
    if (dist(initial.position, parked.position) > 5.4) {
      await holdKey(page, "d", s => s.position.x > initial.position.x + 3.2, "Could not move around the entry plaza", 10000);
      await holdKey(page, "w", s => dist(s.position, parked.position) < 5.2, "Could not walk to the parked coupe at " + JSON.stringify(parked.position), 18000);
    }
    await page.keyboard.press("f");
    await waitState(page, s => s.vehicle === "sports", "Could not board the initial parked coupe");
    const boarded = await state(page);
    trace("Boarded starting coupe: " + JSON.stringify(boarded.position));
    await holdKey(page, "w", s => s.speed > 3 && dist(s.position, boarded.position) > 1, "Coupe did not drive");
    await page.keyboard.press("f");
    await waitState(page, s => s.vehicle === null, "Couldn't step out of the initial coupe");
    const outside = await state(page);
    trace("Drive and exit passed: " + JSON.stringify(outside.position));
    await holdKey(page, "w", s => dist(s.position, outside.position) > .6, "Keyboard walking did not move the protagonist");
    const before = await state(page);
    await page.keyboard.press("Tab");
    await waitState(page, s => s.active !== before.active && !s.switching, "Tab did not finish swapping characters");
    await page.keyboard.press("Tab");
    const restored = await waitState(page, s => s.active === before.active && !s.switching, "Second switch did not restore the original protagonist");
    trace("Round-trip character switch passed");
    assert.ok(dist(restored.position, before.position) < 1.5, "Character switch did not preserve prior location");
    const dialer = await openDialer(page, false);
    await dial(dialer, "#6666#");
    await waitState(page, s => s.gravity === 1.62, "Phone moon-gravity alias had no effect");
    await dial(dialer, "#2020#");
    await waitState(page, s => s.weather === "storm", "Phone storm alias had no effect");
    await dial(dialer, "#2222#");
    await waitState(page, s => s.cash >= initial.cash + 100000, "Wallet bonus did not land");
    await dial(dialer, "#5555#");
    await waitState(page, s => s.wanted === 5 && s.search, "Arcade five-star challenge did not start");
    await dial(dialer, "#0000#");
    await waitState(page, s => s.wanted === 0 && s.search === null, "Arcade heat did not clear");
    await closePhone(dialer);
    await page.getByTestId("game-canvas").focus();
    await page.keyboard.type("HIGHGRAV", { delay: 28 });
    await waitState(page, s => s.gravity === 25, "Direct keyboard high-gravity command did not apply");
    await page.keyboard.type("SUNNY", { delay: 28 });
    await waitState(page, s => s.weather === "sunny", "Direct keyboard sunshine command did not apply");
    await ensureNoOverflow(page);
    assert.deepEqual(issues, []);
    if (process.env.LEONIDA_QA_SCREENSHOTS === "1") await page.screenshot({ path: resolve(reports, "desktop.png") });
    return { profile: "1100×700 desktop", passed: true, colors,
      checks: ["WebGL pixels", "board/drive/exit", "walking", "dual character switch with preserved position", "phone gravity and weather", "wallet bonus", "arcade heat and clear", "GPS waypoint set/clear", "keyboard cheats", "no overflow or runtime errors"] };
  } catch (error) {
    if (process.env.LEONIDA_QA_SCREENSHOTS === "1") await page.screenshot({ path: resolve(reports, "desktop-failure.png"), timeout: 10000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}
async function mobile() {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const issues = collect(page, "mobile");
  try {
    await begin(page, true);
    const colors = await sceneColors(page);
    trace("WebGL frame: " + JSON.stringify(colors));
    const right = page.getByRole("button", { name: "Right", exact: true });
    const rect = await right.boundingBox();
    assert.ok(rect, "Touch pad not visible on phone viewport");
    const before = await state(page);
    const cdp = await context.newCDPSession(page);
    try {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }] });
      await waitState(page, s => dist(s.position, before.position) > 1.1, "Touch right did not move the player");
    } finally {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await cdp.detach();
    }
    await page.locator('#touch [data-command="switch"]').tap();
    await waitState(page, s => s.active !== before.active && !s.switching, "Touch swap did not switch");
    const dialer = await openDialer(page, true);
    await dial(dialer, "#6666#");
    await waitState(page, s => s.gravity === 1.62, "On-screen phone failed to change gravity");
    await ensureNoOverflow(page);
    await closePhone(dialer);
    assert.deepEqual(issues, []);
    if (process.env.LEONIDA_QA_SCREENSHOTS === "1") await page.screenshot({ path: resolve(reports, "mobile.png") });
    return { profile: "390×844 emulated mobile", passed: true, colors,
      checks: ["WebGL pixels", "Chromium touch hold walking", "touch swap", "touch phone dial", "no overflow or runtime errors"] };
  } catch (error) {
    if (process.env.LEONIDA_QA_SCREENSHOTS === "1") await page.screenshot({ path: resolve(reports, "mobile-failure.png"), timeout: 10000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function standalone() {
  const file = resolve(out, "Project-Leonida.html");
  assert.ok(existsSync(file), "The portable HTML was not built");
  const context = await browser.newContext({ viewport: { width: 960, height: 620 } });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const issues = collect(page, "standalone");
  const remote = [];
  page.on("request", r => { if (/^https?:/.test(r.url())) remote.push(r.url()); });
  try {
    await page.goto(pathToFileURL(file).href + "?qa=1", { waitUntil: "load" });
    await page.locator("#game[data-ready=true]").waitFor({ timeout: 25000 });
    await page.getByTestId("start-game").click();
    const initial = await waitState(page, s => s.playing, "Portable build could not enter the coast");
    await holdKey(page, "w", s => dist(s.position, initial.position) > 1, "Portable build could not walk");
    assert.deepEqual(issues, []);
    assert.deepEqual(remote, []);
    return { profile: "file:// standalone", passed: true, checks: ["no web server", "no HTTP requests", "WebGL ready", "start and movement"] };
  } catch (error) {
    await page.screenshot({ path: resolve(reports, "standalone-failure.png"), timeout: 10000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch({ headless: true, executablePath,
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const [name, audit] of [["desktop", desktop], ["mobile", mobile], ["standalone", standalone]]) {
    if (process.env.LEONIDA_QA_PROFILE && process.env.LEONIDA_QA_PROFILE !== name) continue;
    try {
      const report = await audit();
      results.push(report);
      console.log("PASS " + report.profile + " · " + report.checks.join("; "));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      results.push({ profile: name, passed: false, detail });
      console.error("FAIL " + name + " · " + detail);
    }
  }
  await writeFile(resolve(reports, "report.json"), JSON.stringify({ browser: browser.version(), results, issues: listIssues }, null, 2) + "\n");
  assert.ok(results.every(r => r.passed), "Browser QA failed");
} finally {
  await browser?.close();
  server.close();
}
