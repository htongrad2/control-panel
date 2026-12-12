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
  const workBackup = () => page.getByRole("region", { name: "Резервная копия Работы" });

  async function addPoint(name) {
    await page.goto(app + "#/work/roadmap");
    await page.getByRole("button", { name: "Новая точка" }).click();
    await page.getByLabel("Название точки").fill(name);
    await page.getByRole("button", { name: "Сохранить" }).click();
    await page.getByText("Точка сохранена.").waitFor();
    await page.goto(app + "#/settings");
  }

  async function exportRecords(button = "Скачать копию Работы") {
    const downloaded = page.waitForEvent("download");
    await workBackup().getByRole("button", { name: button }).click();
    return JSON.parse(await readFile(await (await downloaded).path(), "utf8"));
  }

  function importFile(contents) {
    return workBackup().locator('input[type="file"]').setInputFiles({
      name: "synthetic.json", mimeType: "application/json", buffer: Buffer.from(contents),
    });
  }

  await page.goto(app + "#/settings");
  await addPoint("Точка для офлайн-проверки");
  const backup = await exportRecords();
  assert.equal(backup.data.locations.length, 1);
  assert.equal(await page.getByText("Диагностика хранилища").count(), 0);
  await page.getByText("Приложение готово к работе без сети.").waitFor();
  await page.close();

  await context.setOffline(true);
  page = watch(await context.newPage());
  await page.goto(app + "#/settings");
  assert.deepEqual((await exportRecords()).data, backup.data);
  await addPoint("Дополнительная точка");
  const current = await exportRecords();
  assert.equal(current.data.locations.length, 2);
  await importFile("{");
  await workBackup().getByRole("alert").waitFor();
  assert.deepEqual((await exportRecords()).data, current.data);
  await importFile(JSON.stringify(backup));
  await workBackup().getByRole("button", { name: "Отмена" }).click();
  assert.deepEqual((await exportRecords()).data, current.data);
  await importFile(JSON.stringify(backup));
  assert.deepEqual((await exportRecords("Скачать текущую копию")).data, current.data);
  await workBackup().getByRole("button", { name: "Восстановить записи Работы" }).click();
  await page.getByText("Записи Работы восстановлены.").waitFor();
  assert.deepEqual((await exportRecords()).data, backup.data);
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
  assert.deepEqual((await exportRecords()).data, backup.data);
  assert.deepEqual(errors, []);
  console.log("PASS: local database, backup validation and restoration, offline restart, app update on a subpath");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
