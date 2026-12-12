import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright";

const directory = new URL("../dist/", import.meta.url);
const servedFiles = new Map();
const types = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", webmanifest: "application/manifest+json" };
const worker = await readFile(new URL("sw.js", directory), "utf8");
const assets = JSON.parse(worker.match(/^const ASSETS = (.+);$/m)[1]);
for (const path of assets) servedFiles.set(path, await readFile(new URL(path, directory)));
servedFiles.set("sw.js", worker);
const server = createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  const path = pathname === "/control-panel/" ? "index.html" : pathname.slice("/control-panel/".length);
  if (!pathname.startsWith("/control-panel/") || !servedFiles.has(path)) {
    response.writeHead(404, { "Content-Type": "text/html" }).end("Outside app");
    return;
  }
  response.writeHead(200, {
    "Content-Type": types[path.split(".").at(-1)],
    "Cache-Control": "no-store",
  }).end(servedFiles.get(path));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
const app = origin + "/control-panel/";
const errors = [];
let browser;
try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] } : {});
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  function watch(page) {
    page.on("pageerror", error => errors.push(String(error)));
    return page;
  }
  let page = watch(await context.newPage());
  const diagnostics = () => page.getByRole("region", { name: "Диагностика хранилища" });
  const count = expected => diagnostics().getByText(`Тестовых записей: ${expected}`, { exact: true }).waitFor();
  const addRecord = () => diagnostics().getByRole("button", { name: "Создать тестовую запись" }).click();
  async function exportRecords() {
    const downloaded = page.waitForEvent("download");
    await diagnostics().getByRole("button", { name: "Скачать копию JSON" }).click();
    return JSON.parse(await readFile(await (await downloaded).path(), "utf8"));
  }
  function importFile(contents) {
    return diagnostics().locator('input[type="file"]').setInputFiles({
      name: "synthetic.json", mimeType: "application/json", buffer: Buffer.from(contents),
    });
  }

  await page.goto(app + "#/settings");
  await count(0);
  await addRecord();
  await count(1);
  const backup = await exportRecords();
  assert.equal(backup.records.length, 1);
  await page.getByText("Приложение готово к работе без сети.").waitFor();
  await page.close();

  await context.setOffline(true);
  page = watch(await context.newPage());
  await page.goto(app + "#/settings");
  await count(1);
  await addRecord();
  await count(2);
  const current = await exportRecords();
  for (const invalid of ["{", JSON.stringify({ ...backup, version: 99 }),
    JSON.stringify({ ...backup, records: [backup.records[0], backup.records[0]] })]) {
    await importFile(invalid);
    await diagnostics().getByRole("alert").waitFor();
    assert.deepEqual(await exportRecords(), current);
  }
  await importFile(JSON.stringify(backup));
  await diagnostics().getByRole("button", { name: "Отмена" }).click();
  assert.deepEqual(await exportRecords(), current);
  await importFile(JSON.stringify(backup));
  await diagnostics().getByRole("button", { name: "Восстановить из копии" }).click();
  await count(1);
  assert.deepEqual(await exportRecords(), backup);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

  // Serve a second shell revision on the same origin and let the browser activate it.
  await context.setOffline(false);
  servedFiles.set("index.html", servedFiles.get("index.html").toString().replace("<html ", '<html data-revision="2" '));
  servedFiles.set("sw.js", worker.replace(/^const BUILD_ID = (.+);$/m, 'const BUILD_ID = "test-update";'));
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
  const observer = await context.newPage();
  await observer.goto(origin + "/outside");
  await page.close();
  await observer.waitForFunction(async appUrl => {
    const registration = await navigator.serviceWorker.getRegistration(appUrl);
    const keys = await caches.keys();
    return registration?.active?.state === "activated" && keys.some(key => key.endsWith(":test-update"))
      && !keys.some(key => key.startsWith(`control-panel-shell:${appUrl}:`) && !key.endsWith(":test-update"));
  }, app);
  await observer.close();

  await context.setOffline(true);
  page = watch(await context.newPage());
  await page.goto(app + "#/settings");
  assert.equal(await page.locator("html").getAttribute("data-revision"), "2");
  await count(1);
  assert.deepEqual(await exportRecords(), backup);
  assert.deepEqual(errors, []);
  console.log("PASS: local database, backup validation and restoration, offline restart, app update on a subpath");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
