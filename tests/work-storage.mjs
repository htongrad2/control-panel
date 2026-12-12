import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
const profile = await mkdtemp(join(tmpdir(), "control-panel-work-"));
const launchOptions = process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] } : {};
let context;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const start = "2026-03-01T22:30:00.000Z"; // Monday, March 2 in Moscow.
  context = await chromium.launchPersistentContext(profile, { ...launchOptions, timezoneId: "America/Los_Angeles" });
  let page = context.pages()[0];
  await page.goto(url);

  const legacyRecord = await page.evaluate(() => new Promise((resolve, reject) => {
    const record = { id: crypto.randomUUID(), createdAt: "2026-02-01T00:00:00.000Z" };
    const request = indexedDB.open("control-panel", 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("testRecords", { keyPath: "id" }).add(record);
    };
    request.onsuccess = () => {
      request.result.close();
      resolve(record);
    };
  }));

  await page.goto(url + "#/settings");
  await page.getByText("Тестовых записей: 1", { exact: true }).waitFor();
  await page.clock.setFixedTime(new Date(start));
  const saved = await page.evaluate(async () => {
    const { readWorkData, createWorkLocation, createWorkAction, completeWorkAction } =
      await import("/src/panels/work/storage.ts");
    const { readTestRecords } = await import("/src/core/storage/database.ts");
    const before = await readWorkData();
    const locations = await Promise.all([
      createWorkLocation({ title: "Тестовая пекарня", format: "bakery" }),
      createWorkLocation({ title: "Тестовый корнер", format: "corner" }),
      createWorkLocation({ title: "Тестовый остров", format: "island" }),
    ]);
    const fields = { title: "Тест качества", goal: "Проверить образец", direction: "product", startDate: "2026-03-02" };
    const scoped = { scope: "location", recurrence: "weekly", dueDate: null };
    const network = { scope: "network", locationId: null, recurrence: "once", dueDate: "2026-03-03" };
    const [first, second, once, future] = await Promise.all([
      createWorkAction({ ...fields, ...scoped, locationId: locations[0].id }),
      createWorkAction({ ...fields, ...scoped, locationId: locations[1].id }),
      createWorkAction({ ...fields, ...network }),
      createWorkAction({ ...fields, ...scoped, locationId: locations[2].id, startDate: "2026-03-03" }),
    ]);
    const week = "week:2026-03-02";
    const attempts = await Promise.allSettled([
      completeWorkAction(first.id, week, "Тестовая отметка"),
      completeWorkAction(first.id, week, "Дубликат"),
    ]);
    await completeWorkAction(second.id, week);
    await completeWorkAction(once.id, "once");
    const failures = await Promise.allSettled([
      createWorkAction({ ...fields, ...scoped, locationId: crypto.randomUUID() }),
      createWorkAction({ ...fields, ...network, dueDate: "2026-02-30" }),
      completeWorkAction(first.id, "week:2026-02-23"),
      completeWorkAction(future.id, week),
    ]);
    return {
      before, data: await readWorkData(), legacy: await readTestRecords(),
      attempts: attempts.map(result => result.status === "rejected" ? result.reason.name : result.status),
      failures: failures.map(result => result.status),
      firstId: first.id, onceId: once.id,
      successfulNote: attempts.find(result => result.status === "fulfilled")?.value.resultNote,
    };
  });
  assert.deepEqual(saved.before, { locations: [], actions: [], completions: [] });
  assert.deepEqual(saved.legacy, [legacyRecord]);
  assert.deepEqual(saved.attempts.sort(), ["ConstraintError", "fulfilled"]);
  assert.deepEqual(saved.failures, ["rejected", "rejected", "rejected", "rejected"]);
  assert.equal(saved.data.locations.length, 3);
  assert.equal(saved.data.actions.length, 4);
  assert.equal(saved.data.completions.length, 3);
  const original = saved.data.completions.find(item => item.actionId === saved.firstId);
  assert.equal(original.snapshot.locationTitle, "Тестовая пекарня");
  assert.equal(original.snapshot.timeZone, "Europe/Moscow");
  assert.equal(original.completedAt, start);
  assert.equal(original.resultNote, saved.successfulNote);

  await context.close();
  context = await chromium.launchPersistentContext(profile, { ...launchOptions, timezoneId: "Asia/Tokyo" });
  page = context.pages()[0];
  await page.goto(url + "#/settings");
  await page.getByText("Тестовых записей: 1", { exact: true }).waitFor();
  const reloaded = await page.evaluate(async () => (await import("/src/panels/work/storage.ts")).readWorkData());
  assert.deepEqual(reloaded, saved.data);

  await page.clock.setFixedTime(new Date("2026-03-08T22:30:00.000Z"));
  const next = await page.evaluate(async ({ firstId, onceId }) => {
    const { completeWorkAction } = await import("/src/panels/work/storage.ts");
    const { workPeriodKey } = await import("/src/panels/work/model.ts");
    const { calendarDate } = await import("/src/core/calendar.ts");
    const following = await completeWorkAction(firstId, "week:2026-03-09");
    const repeated = await completeWorkAction(onceId, "once").then(() => null, error => error.name);
    const april = calendarDate(new Date("2026-03-31T22:30:00.000Z"));
    return { following, repeated, day: workPeriodKey("daily", april), month: workPeriodKey("monthly", april) };
  }, { firstId: saved.firstId, onceId: saved.onceId });
  assert.equal(next.following.periodKey, "week:2026-03-09");
  assert.equal(next.repeated, "ConstraintError");
  assert.equal(next.day, "day:2026-04-01");
  assert.equal(next.month, "month:2026-04");
  const history = await page.evaluate(async firstId => {
    const { readWorkData, editWorkAction, archiveWorkAction, completeWorkAction } =
      await import("/src/panels/work/storage.ts");
    const previous = await readWorkData();
    const current = previous.actions.find(action => action.id === firstId);
    const changed = await editWorkAction(current, { ...current, title: "Обновлённая проверка" });
    const stale = await archiveWorkAction(current).then(() => false, () => true);
    const daily = { ...changed.action, recurrence: "daily", dueDate: null };
    const premature = await editWorkAction(changed.action, { ...daily, startDate: "2026-03-10" })
      .then(() => false, () => true);
    const replaced = await editWorkAction(changed.action, { ...daily, startDate: "2026-03-16" });
    const discontinued = await completeWorkAction(firstId, "week:2026-03-09").then(() => false, () => true);
    const future = await completeWorkAction(replaced.action.id, "day:2026-03-09").then(() => false, () => true);
    const archived = await archiveWorkAction(replaced.action);
    const after = await readWorkData();
    return {
      changed, archived, replaced, premature, stale, discontinued, future,
      previous: previous.completions, after: after.completions, locations: after.locations,
    };
  }, saved.firstId);
  assert.equal(history.changed.action.id, saved.firstId);
  assert.equal(history.changed.action.title, "Обновлённая проверка");
  assert.equal(history.replaced.archived.id, saved.firstId);
  assert.notEqual(history.replaced.action.id, saved.firstId);
  assert.ok(history.archived.archivedAt);
  assert.ok(history.premature && history.stale && history.discontinued && history.future);
  assert.deepEqual(history.after, history.previous);
  assert.deepEqual(history.locations, saved.data.locations);
  const backupPanel = page.getByRole("region", { name: "Резервная копия Работы" });
  const restore = backupPanel.getByRole("button", { name: "Восстановить записи Работы" });
  const snapshot = () => page.evaluate(async () => (await import("/src/panels/work/storage.ts")).readWorkData());
  const jsonData = records => JSON.parse(JSON.stringify(records));
  const selectBackup = contents => backupPanel.locator('input[type="file"]').setInputFiles({
    name: "work-copy.json", mimeType: "application/json", buffer: Buffer.from(contents),
  });
  async function downloadCopy(button, filename) {
    const downloaded = page.waitForEvent("download");
    await backupPanel.getByRole("button", { name: button }).click();
    const file = await downloaded;
    assert.equal(file.suggestedFilename(), filename);
    return JSON.parse(await readFile(await file.path(), "utf8"));
  }

  const originalWork = await snapshot();
  const workBackup = await downloadCopy("Скачать копию Работы", "control-panel-work-2026-03-09.json");
  assert.deepEqual(workBackup.data, jsonData(originalWork));
  const invalidBackups = [
    "{",
    JSON.stringify({ ...workBackup, version: 99 }),
    JSON.stringify({ format: "control-panel-test-backup", version: 1, records: [legacyRecord] }),
    JSON.stringify({ ...workBackup, data: { ...workBackup.data, locations: [] } }),
    JSON.stringify({ ...workBackup, data: { ...workBackup.data, actions: [] } }),
    JSON.stringify({ ...workBackup, data: {
      ...workBackup.data, completions: [...workBackup.data.completions, workBackup.data.completions[0]],
    } }),
  ];
  for (const invalid of invalidBackups) {
    await selectBackup(invalid);
    await backupPanel.getByRole("alert").waitFor();
    assert.equal(await restore.count(), 0);
    assert.deepEqual(await snapshot(), originalWork);
  }

  const addExtraLocation = () => page.evaluate(async () => {
    const { createWorkLocation } = await import("/src/panels/work/storage.ts");
    return createWorkLocation({ title: "Точка после экспорта", format: "island" });
  });
  await selectBackup(JSON.stringify(workBackup));
  await restore.waitFor();
  assert.ok(await restore.isDisabled());
  await backupPanel.getByRole("button", { name: "Отмена" }).click();
  assert.deepEqual(await snapshot(), originalWork);

  await selectBackup(JSON.stringify(workBackup));
  await downloadCopy("Скачать текущую копию", "control-panel-work-2026-03-09-before-restore.json");
  await addExtraLocation();
  const changedWork = await snapshot();
  await restore.click();
  await backupPanel.getByText("Данные изменились после выбора файла. Выберите копию заново.").waitFor();
  assert.deepEqual(await snapshot(), changedWork);

  await selectBackup(JSON.stringify(workBackup));
  await backupPanel.getByText(/Архивных действий: 2/).waitFor();
  assert.ok(await restore.isDisabled());
  const beforeRestore = await downloadCopy("Скачать текущую копию", "control-panel-work-2026-03-09-before-restore.json");
  assert.deepEqual(beforeRestore.data, jsonData(changedWork));
  await restore.click();
  await backupPanel.getByText("Записи Работы восстановлены.").waitFor();
  await page.reload();
  await page.getByText("Тестовых записей: 1", { exact: true }).waitFor();
  assert.deepEqual(jsonData(await snapshot()), workBackup.data);
  console.log("PASS: work backup, invalid files, concurrent changes and restoration of archived data");

  console.log("PASS: work storage v1 migration, browser restart, unique completions, local periods and history across edits");
} finally {
  await context?.close();
  await server.close();
  await rm(profile, { recursive: true, force: true });
}
