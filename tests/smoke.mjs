import { chromium } from 'playwright';
import assert from 'node:assert/strict';
(async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
 try{
  const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2,timezoneId:"America/Los_Angeles"});
  const errors=[]; page.on('pageerror',e=>errors.push(String(e)));
  const base=process.env.APP_URL || 'http://127.0.0.1:4173/';
  async function check(title){
   await page.getByRole('heading',{level:1,name:title,exact:true}).waitFor();
   const fits=await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
   assert.ok(fits,'horizontal overflow: '+title);
  }
  async function checkAccent(accent, background) {
   await page.waitForFunction(([expectedAccent, expectedBackground]) => {
    const style = getComputedStyle(document.querySelector(".app-shell"));
    return style.getPropertyValue("--accent").trim() === expectedAccent
      && style.getPropertyValue("--active").trim() === expectedBackground;
   }, [accent, background]);
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(base);await check('Личное');
  await checkAccent("#21634a", "#e6f3eb");
  const nav=page.getByRole('navigation',{name:'Панели управления'});
  await nav.getByRole('link',{name:'Работа'}).click();await check('Работа');
  await checkAccent("#6f5000", "#fff3cd");
  await page.getByRole('link',{name:/Дорожная карта/}).click();await check('Дорожная карта');
  await checkAccent("#6f5000", "#fff3cd");
  await nav.getByRole('link',{name:'Хтонград'}).click();await check('Хтонград');
  await checkAccent("#9c3941", "#fceaec");
  await page.goBack();await check('Дорожная карта');
  await page.goBack();await check('Работа');
  await page.getByRole('link',{name:'Настройки'}).click();await check('Настройки');
  await checkAccent("#185b8c", "#e1edf7");
  await page.getByRole('radio',{name:'Тёмная'}).check();
  await checkAccent("#a6d4ff", "#293f55");
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.reload();await check('Настройки');assert.ok(await page.getByRole('radio',{name:'Тёмная'}).isChecked());
  await page.getByRole('link',{name:'Назад'}).click();await check('Работа');
  await checkAccent("#ffd166", "#40351f");
  await nav.getByRole('link',{name:'Хтонград'}).click();await check('Хтонград');
  await checkAccent("#ffa0a0", "#442a32");
  await page.goto(base);await check('Хтонград');
  await page.goto(base+'#/unknown');await check('Хтонград');assert.equal(page.url(),base+'#/htongrad');
  await nav.getByRole('link',{name:'Личное'}).click();await check('Личное');
  await checkAccent("#76d7aa", "#243b32");
  await page.reload();await check('Личное');
  await page.clock.setFixedTime(new Date("2026-03-01T22:30:00Z"));
  await nav.getByRole("link", { name: "Работа" }).click();
  await page.getByRole("link", { name: /Дорожная карта/ }).click();
  const directions = page.getByRole("region", { name: "Направления" });
  await directions.getByRole("button", { name: /Продукт и качество/ }).waitFor();
  assert.equal(await directions.getByRole("heading", { level: 2 }).count(), 7);

  await page.getByRole("button", { name: "Новая точка" }).click();
  const pointForm = page.getByRole("form", { name: "Новая точка" });
  await pointForm.getByLabel("Название точки").fill("Тестовый остров");
  await pointForm.getByLabel("Формат").selectOption("island");
  await pointForm.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Точка сохранена.").waitFor();
  await page.getByText("Точки (1)", { exact: true }).click();
  await page.getByText("Тестовый остров · Остров", { exact: true }).waitFor();

  const actionForm = page.getByRole("form", { name: "Новое действие" });
  await page.getByRole("button", { name: "Новое действие" }).click();
  assert.equal(await actionForm.getByLabel("Дата начала").inputValue(), "2026-03-02");
  await actionForm.getByLabel("Название действия").fill("Тест качества");
  await actionForm.getByLabel("Ожидаемый результат").fill("Проверить образец");
  await actionForm.getByLabel("Заметка").fill("Вымышленная запись");
  await actionForm.getByLabel("Срок").fill("2026-03-04");
  assert.ok(await page.getByRole("dialog").evaluate(node => node.scrollWidth <= node.clientWidth));
  await actionForm.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Действие добавлено.").waitFor();

  await page.getByRole("button", { name: "Новое действие" }).click();
  await actionForm.getByLabel("Название действия").fill("Тест обучения");
  await actionForm.getByLabel("Ожидаемый результат").fill("Провести пробное занятие");
  await actionForm.getByLabel("Направление").selectOption("team");
  await actionForm.getByLabel("Область").selectOption({ label: "Тестовый остров (Остров)" });
  await actionForm.getByLabel("Периодичность").selectOption("weekly");
  assert.equal(await actionForm.getByLabel("Срок").count(), 0);
  await actionForm.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Действие добавлено.").waitFor();

  await page.reload();
  await directions.getByRole("button", { name: /Команда и обучение/ }).click();
  await page.getByText("Тест обучения", { exact: true }).click();
  await page.getByText("Провести пробное занятие").waitFor();
  await page.getByText("Еженедельно", { exact: true }).waitFor();
  await page.getByText("Тестовый остров", { exact: true }).waitFor();
  assert.ok(!(await page.getByText("Тест качества", { exact: true }).isVisible()));
  await directions.getByRole("button", { name: /Продукт и качество/ }).click();
  await page.getByText("Тест качества", { exact: true }).click();
  await page.getByText("Вся сеть", { exact: true }).waitFor();
  await page.getByText("Вымышленная запись").waitFor();
  await page.getByText("04.03.2026", { exact: true }).waitFor();
  await check("Дорожная карта");
  console.log("PASS: roadmap forms, Moscow calendar, seven directions and saved actions at 320px");
  async function openAction(title) {
    const summaryTitle = page.getByText(title, { exact: true });
    if (!(await summaryTitle.evaluate(node => node.closest("details").open))) await summaryTitle.click();
  }
  await page.getByRole("button", { name: "Редактировать" }).click();
  const edit = page.getByRole("form", { name: "Редактирование действия" });
  assert.equal(await edit.getByLabel("Название действия").inputValue(), "Тест качества");
  await edit.getByLabel("Название действия").fill("Обновлённый тест качества");
  await edit.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Действие сохранено.").waitFor();
  await page.getByText("Обновлённый тест качества", { exact: true }).waitFor();

  await directions.getByRole("button", { name: /Команда и обучение/ }).click();
  await openAction("Тест обучения");
  await page.getByRole("button", { name: "Редактировать" }).click();
  await edit.getByLabel("Периодичность").selectOption("daily");
  assert.equal(await edit.getByLabel("Дата начала").inputValue(), "2026-03-09");
  await edit.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Действие сохранено.").waitFor();
  assert.equal(await page.getByText("Тест обучения", { exact: true }).count(), 1);
  await openAction("Тест обучения");
  await page.getByText("Ежедневно", { exact: true }).waitFor();

  await page.getByRole("button", { name: "В архив", exact: true }).click();
  const confirmArchive = page.getByRole("region", { name: "Перенести действие в архив?" });
  await confirmArchive.getByRole("button", { name: "Отмена" }).click();
  await page.getByText("Тест обучения", { exact: true }).waitFor();
  await page.getByRole("button", { name: "В архив", exact: true }).click();
  await confirmArchive.getByRole("button", { name: "Перенести в архив" }).click();
  await page.getByText("Действие в архиве.").waitFor();
  await page.reload();
  await directions.getByRole("button", { name: /Команда и обучение/ }).click();
  await page.getByText("Действий пока нет.", { exact: true }).filter({ visible: true }).waitFor();
  assert.equal(await page.getByText("Тест обучения", { exact: true }).count(), 0);
  await directions.getByRole("button", { name: /Продукт и качество/ }).click();
  await page.getByText("Обновлённый тест качества", { exact: true }).waitFor();
  await page.getByText("Точки (1)", { exact: true }).waitFor();
  console.log("PASS: roadmap edits, future schedule, archive, and points after reload");
  await page.getByText("Точки (1)", { exact: true }).click();
  await page.getByRole("button", { name: "Редактировать точку Тестовый остров" }).click();
  const pointEdit = page.getByRole("form", { name: "Редактирование точки" });
  await pointEdit.getByLabel("Название точки").fill("Тестовая площадка");
  await pointEdit.getByRole("combobox").selectOption("new");
  await pointEdit.getByLabel("Название формата").fill("Мобильная стойка");
  await pointEdit.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Тестовая площадка · Мобильная стойка", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("Точки (1)", { exact: true }).click();
  await page.getByText("Тестовая площадка · Мобильная стойка", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Новая точка" }).click();
  assert.ok(await pointForm.getByRole("option", { name: "Мобильная стойка" }).count());
  await pointForm.getByRole("button", { name: "Отмена" }).click();

  await nav.getByRole("link", { name: "Личное" }).click();
  await page.getByRole("button", { name: "Новое действие" }).click();
  await actionForm.getByLabel("Название действия").fill("Тест из Личного");
  await actionForm.getByLabel("Ожидаемый результат").fill("Проверить общую кнопку");
  await actionForm.getByRole("button", { name: "Сохранить" }).click();
  await page.getByText("Действие добавлено.").waitFor();
  await check("Личное");
  await nav.getByRole("link", { name: "Работа" }).click();
  await page.getByRole("link", { name: /Текущие дела/ }).click();
  await page.getByText("Тест из Личного", { exact: true }).waitFor();
  await check("Текущие дела");
  console.log("PASS: point editing, custom formats, and action creation across panels");
  assert.deepEqual(errors,[]);
  console.log('PASS: first launch, all 3 tabs, roadmap, browser back, settings, theme persistence, last tab, invalid route, reload, panel accents in both themes, 320px width, no JS errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
