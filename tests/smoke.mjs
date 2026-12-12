import { chromium } from 'playwright';
import assert from 'node:assert/strict';
(async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {});
 try{
  const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2});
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
  assert.deepEqual(errors,[]);
  console.log('PASS: first launch, all 3 tabs, roadmap, browser back, settings, theme persistence, last tab, invalid route, reload, panel accents in both themes, 320px width, no JS errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
