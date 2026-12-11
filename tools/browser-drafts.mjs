import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const origin=process.argv[2];
if (!origin) throw Error('Supply the test site origin');
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const author=await browser.newContext(),visitor=await browser.newContext();
  const page=await author.newPage(),other=await visitor.newPage();
  await page.goto(origin);await other.goto(origin);
  await visitor.addCookies([{name:'test_session',value:'private',url:origin}]);
  for(const [category,path,layers] of [['games','examples/tide.html',1],['other','examples/pocket.html',1],['models','site/assets/launch.png',22]]) {
    await page.locator('#upload').click();await page.locator('[name=category]').selectOption(category);
    await page.locator('[name=title]').fill('<b>试玩</b>');await page.locator('[name=description]').fill('浏览器验收');
    if(category==='models')await page.locator('[name=layers]').fill(String(layers));
    await page.locator('[name=file]').setInputFiles(path);await page.getByRole('button',{name:'生成私密试玩链接'}).click();
    const link=await page.locator('#handoff a').getAttribute('href',{timeout:20000});
    await other.goto(link);await other.locator('#viewer[open]').waitFor();
    assert.equal(await other.locator('#viewTitle').innerText(),'<b>试玩</b>');
    if(category==='models'){await other.getByRole('button',{name:'右转'}).click();assert.ok(await other.locator('#modelCanvas').isVisible());}
    else {
      const inner=other.frameLocator('#stage iframe').frameLocator('iframe');await inner.locator('canvas').first().click();
      const frame=other.frames().find(f=>f.url()==='about:srcdoc');assert.ok(frame);
      assert.equal(await frame.evaluate(()=>{try{return parent.parent.document.cookie}catch{return 'isolated'}}),'isolated');
      assert.equal(await frame.evaluate(async()=>{try{await fetch('https://example.org/bitendo-probe');return 'unexpected'}catch{return 'blocked'}}),'blocked');
    }
    const meta=await other.request.get(origin+'/api/drafts/current');assert.equal(meta.status(),404);
    assert.ok(!(await (await other.request.get(origin+'/catalog.json')).text()).includes('浏览器验收'));
    await other.locator('#viewer .close').click();await page.locator('#publish .close').click();console.log(category,'passed');
  }
} finally {await browser.close();}
