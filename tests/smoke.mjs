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
  await page.goto(base);await check('Личное');
  const nav=page.getByRole('navigation',{name:'Панели управления'});
  await nav.getByRole('link',{name:'Работа'}).click();await check('Работа');
  await page.getByRole('link',{name:/Дорожная карта/}).click();await check('Дорожная карта');
  await page.goBack();await check('Работа');
  await page.getByRole('link',{name:'Настройки'}).click();await check('Настройки');
  await page.getByRole('radio',{name:'Тёмная'}).check();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.reload();await check('Настройки');assert.ok(await page.getByRole('radio',{name:'Тёмная'}).isChecked());
  await page.getByRole('link',{name:'Назад'}).click();await check('Работа');
  await nav.getByRole('link',{name:'Хтонград'}).click();await check('Хтонград');
  await page.goto(base);await check('Хтонград');
  await page.goto(base+'#/unknown');await check('Хтонград');assert.equal(page.url(),base+'#/htongrad');
  await nav.getByRole('link',{name:'Личное'}).click();await check('Личное');
  await page.reload();await check('Личное');
  assert.deepEqual(errors,[]);
  console.log('PASS: first launch, all 3 tabs, roadmap, browser back, settings, theme persistence, last tab, invalid route, reload, 320px width, no JS errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
