const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
(async()=>{
 const root=path.resolve(process.argv[2]||'portal');
 const live=process.argv[2]==='live';
 const server=http.createServer((req,res)=>{
   const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
   if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()||f.endsWith('.php'))return res.writeHead(404).end();
   res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'}[path.extname(f)]||'application/octet-stream')+';charset=utf-8');
   res.end(fs.readFileSync(f));
 });
 if(!live) await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const site=live?'https://corporacionnuevavozcolectiva.org/':'http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:844}});
   page.setDefaultTimeout(8000);
   const errors=[],posts=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{if(r.method()!=='POST')return;
     const data=new URLSearchParams(r.postData());
     if(r.url()!==site+'solicitudes.php'||!['estado','sesion'].includes(data.get('accion'))||
        [...data.keys()].some(k=>!['accion','programa','version'].includes(k)))posts.push(r.url());});
   await page.route('**/*',r=>r.request().url().startsWith(site)?r.continue():r.abort());
   if(!live && width===390)await page.route('**/divipola.json',r=>r.abort(),{times:1});
   await page.goto(site+'participa.html');
   if(!live && width===390)await page.click('#reintentar-territorios');
   if(live) await page.waitForSelector('#correo');
   await page.waitForFunction(()=>document.querySelector('#depto-publico')?.options.length===34);
   const counts=await page.evaluate(()=>{
    const dep=document.querySelector('#depto-publico'),city=document.querySelector('#municipio-publico');
    return Array.from(dep.options).slice(1).map(o=>{
      dep.value=o.value; dep.dispatchEvent(new Event('change'));
      return city.options.length-1;
    });
   });
   assert.equal(counts.reduce((a,b)=>a+b),1122);
   await page.selectOption('#depto-publico','76');
   assert.equal(await page.locator('#municipio-publico option').count(),43);
   await page.selectOption('#municipio-publico','76834');
   assert.match(await page.innerText('#territorio-estado'),/Tuluá/);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.selectOption('#origen','Exterior');
   assert(!await page.isVisible('#municipio-publico'));
   assert.equal(await page.isVisible('#solicitudes'),live);
   assert(await page.locator('a[href^="mailto:voluntarios@"]').count());
   await page.goto(site+'contacto.html');
   if(live) await page.waitForSelector('#correo');
   assert(await page.locator('a[href^="mailto:info@"]').count());
   assert.equal(await page.isVisible('#solicitudes'),live);
   assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
   console.log('PASS',site,width,'33 territorios, 1122 registros, 42 Valle, Exterior, contacto, sin envíos de formularios');
  }
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
