import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin=process.argv[2];
if(!origin)throw Error('Supply the test site origin');
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  for(const [section,title] of [['games','八候渡 · 乾卦试玩'],['games','潮汐来信'],['models','掌上终端 · 五层切片'],['other','掌上剖面']]){
    await page.goto(origin+'/#'+section);await page.getByRole('button',{name:'打开《'+title+'》',exact:true}).click();
    if(section==='models')await page.getByRole('button',{name:'右转 ↷'}).click();
    else await page.frameLocator('#stage iframe').frameLocator('iframe').locator('canvas').first().click();
    if(section==='games'){
      assert.ok(await page.locator('#viewCover').isVisible());
      assert.ok(await page.locator('#viewTags li').count()>0);
      assert.ok(await page.locator('#viewControls dt').count()>0);
      const creator=await page.locator('#creatorCard').boundingBox(),controls=await page.locator('#viewControls').boundingBox();
      assert.ok(Math.abs(creator.y+creator.height-controls.y-controls.height)<1);
      await page.locator('#viewShare').click();
      assert.equal(await page.locator('#shareDialog textarea').inputValue(),page.url());
      await page.locator('#shareDialog .close').click();
    }
    const pending=page.waitForEvent('download');await page.locator('#save').click();const download=await pending;
    const bytes=await readFile(await download.path());
    if(section==='models')assert.equal(bytes.subarray(1,4).toString(),'PNG');else assert.match(bytes.toString('utf8'),/<html/i);
    console.log(section,download.suggestedFilename(),'passed');await page.locator('#viewer .close').click();
  }
}finally{await browser.close();}
