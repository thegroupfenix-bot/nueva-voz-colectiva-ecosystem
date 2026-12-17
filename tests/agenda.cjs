const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const urls = new Set();
  const titles = new Set();
  for (const f of fs.readdirSync('portal',{recursive:true}).filter(n=>n.endsWith('.html'))) {
    const html = fs.readFileSync('portal/'+f,'utf8');
    if (!html.includes('name="robots" content="index, follow"')) continue;
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert(graph['@graph'].length);
    const url=html.match(/rel="canonical" href="([^"]+)/)[1];
    assert(fs.readFileSync('portal/sitemap.xml','utf8').includes('<loc>'+url+'</loc>'),url);
    urls.add(url);
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(urls.size,18);
  assert.equal(titles.size,18);
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    for (const width of [390,1440]) {
      const page = await browser.newPage({viewport:{width,height:844}});
      await page.route('https://**',r=>r.abort());
      await page.goto(pathToFileURL('portal/eventos.html').href);
      for (const [i,count] of [3,0,0,1,1].entries()) {
        await page.locator('#agenda button').nth(i).click();
        assert.equal(await page.locator('#agenda .card:visible').count(),count);
        assert.equal(await page.locator('#agenda button[aria-pressed=true]').count(),1);
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    console.log('PASS 18 canonical, sitemap, titles, JSON-LD and filters at 390 and 1440');
  } finally {await browser.close();}
})();
