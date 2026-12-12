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
  await page.getByRole("heading", { name: "Резервная копия Работы" }).waitFor();
  await page.clock.setFixedTime(new Date(start));
  const saved = await page.evaluate(async () => {
    const { readWorkData, createWorkLocation, createWorkAction, completeWorkAction } =
      await import("/src/panels/work/storage.ts");
    const { requestResult, runTransaction } = await import("/src/core/storage/database.ts");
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
      before, data: await readWorkData(),
      legacy: await runTransaction("testRecords", "readonly", tx => requestResult(tx.objectStore("testRecords").getAll())),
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
  await page.getByRole("heading", { name: "Резервная копия Работы" }).waitFor();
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

  await page.evaluate(async () => {
    const { readWorkData, editWorkLocation } = await import("/src/panels/work/storage.ts");
    const location = (await readWorkData()).locations.find(point => point.title === "Тестовая пекарня");
    await editWorkLocation(location, { title: "Обновлённая точка", format: "custom:Мобильная стойка" });
  });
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
  await page.getByRole("heading", { name: "Резервная копия Работы" }).waitFor();
  assert.deepEqual(jsonData(await snapshot()), workBackup.data);
  console.log("PASS: work backup, invalid files, concurrent changes and restoration of archived data");

  await page.getByRole("navigation", { name: "Панели управления" }).getByRole("link", { name: "Работа" }).click();
  await page.getByRole("link", { name: /История/ }).click();
  await page.getByRole("heading", { name: "История", level: 1 }).waitFor();
  const storedHistory = page.getByRole("region", { name: "Отметки выполнения" });
  const archivedEntry = storedHistory.locator("li").filter({ hasText: "Неделя с 02.03.2026" })
    .filter({ hasText: "Тестовая пекарня · В архиве" });
  await archivedEntry.getByText("Тест качества", { exact: true }).click();
  await archivedEntry.getByText(saved.successfulNote, { exact: true }).waitFor();
  assert.equal(await archivedEntry.getByText("Обновлённая точка", { exact: true }).count(), 0);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date("2026-03-29T20:30:00Z")); // Sunday in Moscow.
  await page.evaluate(async () => {
    const { readWorkData, replaceWorkData, createWorkAction, createWorkLocation, archiveWorkAction, completeWorkAction } =
      await import("/src/panels/work/storage.ts");
    await replaceWorkData({ locations: [], actions: [], completions: [] }, await readWorkData());
    const location = await createWorkLocation({ title: "Точка проверки", format: "corner" });
    const base = { goal: "Проверка экрана", direction: "product", startDate: "2026-03-01",
      scope: "network", locationId: null, dueDate: null };
    const action = (title, overrides) => createWorkAction({ ...base, title, ...overrides });
    const daily = await action("Ежедневное дело", { recurrence: "daily" });
    const weekly = await action("Еженедельное дело", {
      recurrence: "weekly", direction: "team", scope: "location", locationId: location.id,
    });
    const monthly = await action("Ежемесячное дело", { recurrence: "monthly" });
    await completeWorkAction(daily.id, "day:2026-03-29");
    await completeWorkAction(weekly.id, "week:2026-03-23");
    await completeWorkAction(monthly.id, "month:2026-03", "Март закрыт");
    await action("Срок прошёл", { recurrence: "once", dueDate: "2026-03-28" });
    await action("Срок сегодня", { recurrence: "once", dueDate: "2026-03-30" });
    await action("Срок в марте", { recurrence: "once", dueDate: "2026-03-31" });
    await action("Срок в апреле", { recurrence: "once", dueDate: "2026-04-02" });
    await action("Срок на следующей неделе", { recurrence: "once", dueDate: "2026-04-06" });
    await action("Начало завтра", { recurrence: "daily", startDate: "2026-03-31" });
    await action("Будущее еженедельное дело", { recurrence: "weekly", startDate: "2026-04-13" });
    await archiveWorkAction(await action("Архивное дело", { recurrence: "once", dueDate: "2026-03-20" }));
  });

  await page.clock.setFixedTime(new Date("2026-03-29T21:15:00Z")); // Monday in Moscow.
  await page.getByRole("navigation", { name: "Панели управления" }).getByRole("link", { name: "Работа" }).click();
  await page.getByRole("link", { name: /Текущие дела/ }).click();
  await page.getByRole("heading", { name: "Текущие дела", level: 1 }).waitFor();
  const selectPeriod = name => page.getByRole("button", { name, exact: true }).click();
  const task = (section, title) => page.getByRole("region", { name: section, exact: true }).getByText(title, { exact: true });
  const absent = async title => assert.equal(await page.getByText(title, { exact: true }).count(), 0, title);
  await task("К выполнению", "Ежедневное дело").waitFor();
  await task("К выполнению", "Срок сегодня").waitFor();
  await task("Просрочено", "Срок прошёл").waitFor();
  await absent("Срок в марте");
  await absent("Еженедельное дело");
  await absent("Архивное дело");

  await selectPeriod("Неделя");
  await task("К выполнению", "Еженедельное дело").waitFor();
  await task("Запланировано", "Срок в марте").waitFor();
  await task("Запланировано", "Срок в апреле").waitFor();
  await task("Запланировано", "Начало завтра").waitFor();
  await absent("Срок на следующей неделе");
  await absent("Ежемесячное дело");
  await page.getByLabel("Точка", { exact: true }).selectOption({ label: "Точка проверки" });
  await task("К выполнению", "Еженедельное дело").waitFor();
  await absent("Ежедневное дело");
  await page.getByLabel("Направление", { exact: true }).selectOption("product");
  await page.getByText("За этот период дел нет.").waitFor();
  await page.getByLabel("Направление", { exact: true }).selectOption("");
  await page.getByLabel("Точка", { exact: true }).selectOption("network");
  await task("К выполнению", "Ежедневное дело").waitFor();
  await absent("Еженедельное дело");
  await page.getByLabel("Точка", { exact: true }).selectOption("");

  const card = (section, title) => task(section, title).locator("xpath=ancestor::details");
  await task("Запланировано", "Начало завтра").click();
  assert.equal(await card("Запланировано", "Начало завтра").getByRole("button").count(), 0);

  await task("К выполнению", "Ежедневное дело").click();
  const dailyCard = card("К выполнению", "Ежедневное дело");
  await dailyCard.getByLabel("Результат (необязательно)").fill("Готово по чек-листу");
  await dailyCard.getByRole("button", { name: "Отметить выполнение" }).click();
  await page.getByText("Выполнение отмечено.").waitFor();
  await task("Завершено", "Ежедневное дело").waitFor();
  await page.reload();
  await task("Завершено", "Ежедневное дело").click();
  const finishedCard = card("Завершено", "Ежедневное дело");
  await finishedCard.getByText("Готово по чек-листу").waitFor();
  await finishedCard.getByRole("button", { name: "Отменить выполнение" }).click();
  await page.getByText("Отметка отменена.").waitFor();
  await page.reload();
  await task("К выполнению", "Ежедневное дело").waitFor();

  await task("Просрочено", "Срок прошёл").click();
  await card("Просрочено", "Срок прошёл").getByRole("button", { name: "Отметить выполнение" }).click();
  await task("Завершено", "Срок прошёл").waitFor();
  await task("Завершено", "Срок прошёл").click();
  await card("Завершено", "Срок прошёл").getByRole("button", { name: "Отменить выполнение" }).click();
  await task("Просрочено", "Срок прошёл").waitFor();

  await selectPeriod("Месяц");
  await task("Завершено", "Ежемесячное дело").click();
  await page.getByText("Март закрыт").waitFor();
  await absent("Срок в апреле");
  await page.clock.setFixedTime(new Date("2026-03-31T21:15:00Z")); // April 1 in Moscow.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await task("К выполнению", "Ежемесячное дело").waitFor();
  const staleMarkRemained = await page.evaluate(async () => {
    const { cancelWorkCompletion, readWorkData } = await import("/src/panels/work/storage.ts");
    const previousMark = (await readWorkData()).completions.find(item => item.periodKey === "month:2026-03");
    const rejected = await cancelWorkCompletion(previousMark).then(() => false, () => true);
    return rejected && (await readWorkData()).completions.some(mark =>
      mark.actionId === previousMark.actionId && mark.periodKey === previousMark.periodKey);
  });
  assert.ok(staleMarkRemained);
  await task("Запланировано", "Будущее еженедельное дело").click();
  const futureCard = card("Запланировано", "Будущее еженедельное дело");
  await futureCard.getByText("Отметка доступна с").waitFor();
  assert.equal(await futureCard.getByRole("button", { name: "Отметить выполнение" }).count(), 0);
  await selectPeriod("Неделя");
  await absent("Будущее еженедельное дело");
  await page.clock.setFixedTime(new Date("2026-04-12T21:15:00Z")); // April 13 in Moscow.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await task("К выполнению", "Будущее еженедельное дело").click();
  await card("К выполнению", "Будущее еженедельное дело").getByRole("button", { name: "Отметить выполнение" }).click();
  await task("Завершено", "Будущее еженедельное дело").waitFor();
  await page.clock.setFixedTime(new Date("2026-03-31T21:15:00Z"));
  await selectPeriod("Месяц");

  await task("Просрочено", "Срок в марте").waitFor();
  await task("Запланировано", "Срок в апреле").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await page.getByRole("link", { name: "Назад" }).click();
  await page.getByRole("heading", { level: 1, name: "Работа" }).waitFor();
  console.log("PASS: current work navigation, dates and period rollovers, filters, completion and cancellation at 320px");

  console.log("PASS: work storage v1 migration, browser restart, unique completions, local periods and history across edits");
} finally {
  await context?.close();
  await server.close();
  await rm(profile, { recursive: true, force: true });
}
