const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [320,390,1440]){
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.route('https://**',r=>r.abort());
   page.setDefaultTimeout(4000);
   for(const file of fs.readdirSync('portal/valle2027').filter(x=>x.endsWith('.html'))){
    await page.goto(pathToFileURL('portal/valle2027/'+file).href);
    assert.equal(await page.locator('#municipio option').count(),43);
    assert.equal(await page.locator('.temas button').count(),12);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),file+width);
   }
   await page.fill('#buscar','tulua');
   assert.equal(await page.locator('[data-name]:visible').count(),1);
   await page.locator('.temas button').first().click();
   await page.selectOption('#municipio','76834');
   for(const id of ['problema','accion','meta'])await page.fill('#'+id,'Ejemplo');
   const download=page.waitForEvent('download');
   await page.click('button[type=submit]');
   assert.equal((await download).suggestedFilename(),'valle-2027-76834.txt');
   console.log('Valle 2027 PASS',width);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
