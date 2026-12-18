// node tests/navegacion.cjs. NVC_URL=https://.../ tests the live site read-only.
// Set NVC_SHOTS to retain screenshots outside the temporary directory.
const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
const official='https://corporacionnuevavozcolectiva.org/';
const shots=process.env.NVC_SHOTS || fs.mkdtempSync(path.join(require('node:os').tmpdir(),'nvc-nav-'));
fs.mkdirSync(shots,{recursive:true});
const root=path.resolve('portal');
const server=require('node:http').createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(route==='/'?'/index.html':route));
  const type={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(file)];
  if(req.method!=='GET'||!file.startsWith(root+path.sep)||!type||!fs.existsSync(file))return res.writeHead(404).end();
  res.setHeader('Content-Type',type);
  fs.createReadStream(file).pipe(res);
});
async function geometry(page,selector,width){
  const issues=await page.evaluate(selector=>{
    const errors=[];
    if(document.documentElement.scrollWidth>innerWidth)errors.push('desbordamiento');
    const controls=[...document.querySelectorAll(selector)].filter(e=>e.checkVisibility()&&e.getClientRects().length && getComputedStyle(e).visibility==='visible');
    controls.forEach((e,index)=>{
      const r=e.getBoundingClientRect();
      const label=e.innerText||e.className;
      if(r.left<-.5||r.right>innerWidth+.5)errors.push('fuera de pantalla: '+label);
      for(const other of controls.slice(index+1)){
        if(other.contains(e)||e.contains(other))continue;
        const b=other.getBoundingClientRect();
        if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>1 && Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>1)
          errors.push(label+' / '+other.innerText);
      }
    });
    return errors;
  },selector);
  assert.deepEqual(issues,[],width+' px: '+issues.join('; '));
}
(async()=>{
  let browser;
  try{
    if(!process.env.NVC_URL)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url=new URL(process.env.NVC_URL||'http://127.0.0.1:'+server.address().port+'/');
    browser=await chromium.launch({channel:'chrome',headless:true});
    console.log(url.href,shots);
    for(const width of [320,360,390,414,768,1024,1280,1440,1920]){
      const mobile=width<768;
      const context=await browser.newContext({
        ...(mobile?devices[width===390?'iPhone 13':'Pixel 5']:{}),
        viewport:{width,height:width===1920?1080:mobile?844:900},deviceScaleFactor:1
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(6500);
      page.on('pageerror',e=>errors.push(e.message));
      await context.route('**/*',r=>{
        const req=r.request(),u=new URL(req.url());
        if(req.method()==='POST'){
          const action=new URLSearchParams(req.postData()).get('accion');
          if(!['estado','sesion'].includes(action)||u.origin!==url.origin)return r.abort();
          if(!process.env.NVC_URL)return r.fulfill({json:action==='estado'?{version:'a'.repeat(64)}:{authenticated:false}});
        }else if(!['GET','HEAD'].includes(req.method()))return r.abort();
        if(u.origin!==url.origin&&!['fonts.gstatic.com','fonts.googleapis.com'].includes(u.hostname))return r.abort();
        if(!process.env.NVC_URL&&u.origin!==url.origin)return r.abort();
        return r.continue();
      });
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'share',{value:async data=>{window.shareURL=data.url;}});
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copyURL=text;}}});
      });
      const home=await page.goto(url.href,{waitUntil:'domcontentloaded'});
      assert(home.ok());
      await page.locator('#nvc-header .nvc-login').waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const header='#nvc-header :is(button,a,summary):not(.megamenu *)';
      await geometry(page,header,width);
      const capture=async name=>page.screenshot({path:path.join(shots,name+'-'+width+'.png'),animations:'disabled'});
      if([390,1440,1920].includes(width))await capture('inicio');
      const burger=page.locator('#nvc-burger-btn');
      const drawer=await burger.isVisible();
      const area=page.locator(drawer?'#nvc-drawer':'#nvc-header');
      async function open(){
        if(drawer && !await page.locator('#nvc-drawer.open').count())await burger.click();
        if(drawer)await page.locator('#nvc-drawer-close').click({trial:true});
      }
      await open();
      if(drawer){
        await geometry(page,'#nvc-drawer :is(button,a,summary)',width);
        if(width===390)await capture('menu');
      }
      const share=area.locator('[data-app-share]'),install=area.locator('[data-app-install]');
      await share.click();
      assert.equal(await page.inputValue('#nvc-app-link'),official);
      const wa=new URL(await page.locator('.nvc-app-dialog a').getAttribute('href'));
      assert.equal(wa.hostname,'wa.me');assert(wa.searchParams.get('text').includes(official));
      await page.click('[data-app-copy]'); await page.click('[data-app-native]');
      assert.deepEqual(await page.evaluate(()=>[window.copyURL,window.shareURL]),[official,official]);
      if(await page.locator('[data-app-close]').isVisible())await page.click('[data-app-close]');
      await open();
      await page.evaluate(()=>{
        const e=new Event('beforeinstallprompt');
        e.prompt=async()=>{window.prompted=true;};
        e.userChoice=Promise.resolve({outcome:'dismissed'});
        dispatchEvent(e);
      });
      await install.click();
      assert(await page.evaluate(()=>window.prompted));
      await open(); await install.click();
      assert.match(await page.innerText('[data-app-help]'),width===390?/Safari/:/pantalla de inicio/);
      await page.click('[data-app-close]');
      await page.evaluate(()=>dispatchEvent(new Event('appinstalled')));
      assert(await install.isHidden());
      await open(); assert(await share.isVisible());
      if(drawer)await page.click('#nvc-drawer-close');
      await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
      await page.reload({waitUntil:'domcontentloaded'});
      const login=page.locator('#nvc-header .nvc-login');
      await login.waitFor();
      assert(await install.isHidden());
      await login.click();
      await page.waitForURL(/participa\.html/);
      await page.locator('#correo').waitFor();
      await geometry(page,header,width);
      if([390,1440].includes(width))await capture('ingreso');
      await page.locator('.modos button').last().click();
      await page.locator('#consentimiento').waitFor();
      await geometry(page,header,width);
      if([390,1440].includes(width)){
        await page.locator('#solicitudes').scrollIntoViewIfNeeded();
        await capture('registro');
      }
      const policies=await page.locator('a[href*="politica-datos.html"]').evaluateAll(links=>links.map(a=>a.href));
      assert(policies.length && policies.every(h=>new URL(h).origin===url.origin));
      if(width===390){
        const policy=await page.goto(policies[0]);
        assert(policy.ok());await page.locator('h1').waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log(width,drawer?'drawer':'desktop','OK');
      await context.close();
    }
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
