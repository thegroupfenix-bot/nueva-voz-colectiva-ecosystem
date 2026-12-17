// node tests/portal.cjs with PHP_BIN and Playwright available.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), net=require('node:tls');
const {spawn}=require('node:child_process'), assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite'), {chromium}=require('playwright');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nvc-')), root=path.join(tmp,'web');
fs.cpSync('portal',root,{recursive:true});
// Explicitly activate only the isolated fixture.
for(const name of ['participa','contacto']){
 const f=path.join(root,name+'.html');
 fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace('<form hidden ','<form ').replace('display:none;','').replace('id="canal-publico"','id="canal-publico" hidden'));
}
const policy='SYNTHETIC ONLY';
fs.writeFileSync(path.join(root,'politica-datos.html'),policy);
const mail=[];
const key=path.join(tmp,'key.pem'),cert=path.join(tmp,'cert.pem');
require('node:child_process').execFileSync('C:/Program Files/Git/usr/bin/openssl.exe',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
const smtp=net.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},s=>{
  s.write('220 localhost\r\n');
  let buf='',body=null;
  s.on('data',chunk=>{
    buf+=chunk;
    while(buf.includes('\n')){
      let line=buf.slice(0,buf.indexOf('\n')).trim(); buf=buf.slice(buf.indexOf('\n')+1);
      if(body!==null && line!=='.'){body+=line+'\n';continue;}
      if(line==='.'){mail.push(body);body=null;}
      if(line.startsWith('EHLO')){s.write('250-localhost\r\n250 AUTH LOGIN\r\n');continue;}
      if(line==='AUTH LOGIN'){s.write('334 VXNlcm5hbWU6\r\n');continue;}
      if(line===Buffer.from('noreply@corporacionnuevavozcolectiva.org').toString('base64')){s.write('334 UGFzc3dvcmQ6\r\n');continue;}
      if(line===Buffer.from('synthetic').toString('base64')){s.write('235 OK\r\n');continue;}
      if(line==='DATA'){body='';s.write('354 Continue\r\n');}
      else if(line==='QUIT')s.end('221 Bye\r\n');
      else s.write('250 OK\r\n');
    }
  });
});
(async()=>{
 let php,browser,db;
 try{
 await new Promise(r=>smtp.listen(0,'127.0.0.1',r));
 const bin=process.env.PHP_BIN;
 const port=18967,url='http://localhost:'+port+'/';
 fs.cpSync(path.join(path.dirname(bin),'vendor'),path.join(tmp,'vendor'),{recursive:true});
 fs.writeFileSync(path.join(tmp,'smtp.secret'),'synthetic');
 const mailer=path.join(root,'correo.php');
 const source=fs.readFileSync(mailer,'utf8').replace('smtp.hostinger.com','127.0.0.1').replace('Port=465','Port='+smtp.address().port);
 assert(!source.includes('smtp.hostinger.com') && source.includes('127.0.0.1'));
 fs.writeFileSync(mailer,source);
 php=spawn(bin,['-n','-d','extension_dir='+path.join(path.dirname(bin),'ext'),'-d','extension=pdo_sqlite','-d','extension=openssl','-d','openssl.cafile='+cert,'-S','127.0.0.1:'+port,'-t',root],{env:{...process.env,NVC_PRIVATE:tmp,NVC_FROM:'test@example.invalid',NVC_TO:'inbox@example.invalid',NVC_POLICY_SHA256:require('crypto').createHash('sha256').update(policy).digest('hex')}});
 php.stderr.on('data',d=>{if(/error|warning/i.test(d))console.log(String(d).slice(0,300))});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(4000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
 const pages=fs.readdirSync(root,{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>f.endsWith('.html')&&!/^(templates|design-system|politica-datos)/.test(f));
 const anchors=[], ids={},issues=[];
 for(const f of pages){
   await page.goto(url+f);
   const info=await page.evaluate(()=>({
    links:Array.from(document.links,a=>a.href), ids:Array.from(document.querySelectorAll('[id]'),a=>a.id),
    overflow:document.documentElement.scrollWidth>innerWidth,
    missing:['title','meta[name=description]','link[rel=canonical]','meta[property="og:image"]','h1','script[type="application/ld+json"]'].filter(s=>!document.querySelector(s)),
    alt:document.querySelectorAll('img:not([alt])').length,
    empty:Array.from(document.querySelectorAll('button')).filter(b=>!b.textContent.trim()&&!b.getAttribute('aria-label')).length
   }));
   ids[f]=info.ids;
   anchors.push(...info.links.filter(l=>l.startsWith(url)).map(l=>[f,l.slice(url.length)]));
   if(info.overflow||info.alt||info.empty||info.missing.length)issues.push([f,info.overflow,info.alt,info.empty,info.missing.length]);
 }
 const bad=anchors.filter(([f,l])=>{
   let [file,hash]=l.split('#');if(!file||file.endsWith('/'))file+='index.html';
   return !fs.existsSync(path.join(root,file)) || (hash&&ids[file]&&!ids[file].includes(hash));
 });
 console.log({pages:pages.length,links:anchors.length,bad:bad.slice(0,8),issues:issues.filter(i=>i[1]||i[2]||i[3]),errors});assert.equal(bad.length,0);
 await page.goto(url+'contacto.html');
 await page.click('#nvc-burger-btn'); await page.locator('#nvc-drawer a').first().waitFor({state:'visible'});
 await page.click('#nvc-drawer-close');
 const fill=async fields=>{for(const [key,value] of Object.entries(fields))await page.fill('#'+key,value)};
 const submit=async()=>{
  const response=page.waitForResponse(r=>r.url().endsWith('solicitudes.php'));
  await page.click('button[type=submit]');
  const result=await (await response).json();
  assert(!result.error,result.error);return result;
 };
 await fill({nombre:'Prueba',correo:'one@example.invalid',mensaje:'Consulta sintética'});
 await page.check('#adulto');await page.check('#consentimiento');
 assert((await submit()).notified);
 const login=async email=>{
  await page.goto(url+'participa.html');
  await fill({correo:email});await page.check('#adulto');await page.check('#consentimiento');
  assert((await submit()).sent);
  await fill({codigo:mail.at(-1).match(/personal: (\d{8})/)[1]});
  return (await submit()).exists;
 };
 async function register(email,foreign){
  if(foreign) {
    await page.setViewportSize({width:1440,height:900});
    await page.route('**/divipola.json',r=>r.abort(),{times:1});
  }
  assert.equal(await login(email),false);
  await page.waitForSelector('#departamento');
  assert.equal(await page.locator('#departamento option').count(),34);
  await page.selectOption('#departamento','11');
  assert.equal(await page.inputValue('#municipio'),'11001');
  await page.selectOption('#departamento','05');
  assert.equal(await page.inputValue('#municipio'),'');
  await page.selectOption('#departamento','76');
  assert.equal(await page.locator('#municipio option').count(),43);
  if(foreign){await page.selectOption('#residencia','Exterior');await fill({pais:'País de prueba',ciudad:'Ciudad ficticia'});}
  else await page.selectOption('#municipio','76834');
  await fill({nombre:'Prueba',apellidos:'Sintética',telefono:'+00000000000',barrio:'Ejemplo',whatsapp:'+00000000001',vereda:'Ejemplo rural',corregimiento:'Centro',mensaje:'Prueba',intereses:'Educación',disponibilidad:'Tardes'});
  await page.check('#adulto');await page.check('#consentimiento');
  assert.equal(await page.isChecked('#comunicaciones'),false);
  if(foreign) await page.check('#comunicaciones');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.route('**/solicitudes.php',r=>r.abort(),{times:1});
  await page.click('button[type=submit]');
  await page.getByText(/Sin confirmación del servidor/).waitFor();
  assert.equal(await page.inputValue('#barrio'),'Ejemplo');
  if(!foreign){
    await page.context().clearCookies();
    await page.click('button[type=submit]');
    await page.getByText('Recibir otro código sin borrar los datos').click();
    await page.waitForSelector('#codigo');
    await fill({codigo:mail.at(-1).match(/personal: (\d{8})/)[1]});
    assert.equal(await page.inputValue('#municipio'),'76834');
  }
  const registered=page.waitForResponse(r=>r.url().endsWith('solicitudes.php') && r.request().postData().includes('accion=alta'));
  await page.click('button[type=submit]');
  const result=await (await registered).json();assert(result.received,result.error);
  await page.getByText('Mi cuenta',{exact:true}).click();
  await page.getByText(/Carné digital/).waitFor();
  return result.received;
 }
 const one=await register('one@example.invalid',false);
 db=new DatabaseSync(path.join(tmp,'voluntariado.sqlite'));
 db.prepare("UPDATE users SET role='Superadministrador' WHERE id=?").run(one);
 async function call(accion,data={},expected=200){
   const response=await page.request.post(url+'solicitudes.php',{headers:{'X-NVC':'1'},form:{programa:'nvc',accion,...data}});
   const result=await response.json();assert.equal(response.status(),expected,JSON.stringify(result));return result;
 }
 const version=(await call('estado')).version;
 const join=()=>call('autorizar',{version,acepto:'si'});
 await join();
 const fecha=new Date(Date.now()-18000000).toISOString().slice(0,10);
 await call('crear',{titulo:'Prueba',fecha,zona:'',categoria:'Formación'});
 await call('proponer',{tipo:'Encuesta',titulo:'Consulta',detalle:'Prueba',inicio:fecha,fin:fecha,zona:'',preguntas:'Prioridad|Agua|Salud'});
 await call('proponer',{tipo:'Reto',titulo:'Misión',detalle:'Prueba',inicio:fecha,fin:fecha,zona:'',actividad:'1',meta:'10',categoria:'Colectivo'});
 await call('regla',{titulo:'Prueba',minimo:'1',clase:'Medalla',metrica:'Horas'});
 await call('salir');
 await call('panel',{},401);
 const two=await register('two@example.invalid',true);
 await join();
 await call('gestion',{},403);
 await call('crear',{},403);
 const items=(await call('comunidad')).items;
 assert.equal(items.length,2);
 const response={id:'1',version,acepto:'si',q0:'1'};
 await call('responder',{...response,q0:'9'},422);
 await call('responder',response);
 await call('responder',response,409);
 await call('moderar',{id:'1',estado:'retirado'},403);
 await call('proponer',{tipo:'Propuesta',titulo:'Ejemplo',detalle:'Prueba'});
 assert.equal((await call('comunidad')).items.length,2);
 assert.equal(db.prepare('SELECT n FROM totals').get().n,1);
 await call('inscribir',{actividad:'1'});
 await call('inscribir',{actividad:'1'},409);
 assert.equal((await call('panel',{programa:'42'})).events.length,0);
 await call('salir');
 assert(await login('one@example.invalid'));
 assert.equal((await call('gestion')).roles.length,2);
 await call('asignar',{id:two,rol:'Coordinador municipal',zona:'Colombia/76/76834'});
 const ref={actividad:'1',voluntario:two,horas:'2'};
 await call('validar',ref);await call('certificar',ref);
 assert.equal((await call('panel')).events[0].certificate,null);
 await call('salir');
 assert(await login('two@example.invalid'));
 await call('crear',{titulo:'Prueba',fecha,zona:'Colombia/76/76001',categoria:'Formación'},422);
 await call('crear',{titulo:'Prueba',fecha,zona:'Colombia/76/76834',categoria:'Formación'});
 await page.waitForSelector('#aporte');
 await page.selectOption('#tipoAgenda','Certificados');
 const certificate=page.getByText('Descargar certificado');
 assert(await certificate.isVisible());
 await page.fill('#diaAgenda','2000-01-01');
 assert(!await certificate.isVisible());
 await page.fill('#diaAgenda',fecha);
 await page.locator('#tipoAgenda').selectOption({index:1});
 assert(await certificate.isVisible());
 const p=await call('panel');
 assert(p.events[0].certificate && p.awards.length===1 && p.id===two);
 await call('preferencia',{version,finalidad:'encuestas',acepto:'si'});
 assert.equal((await call('panel')).preferences.encuestas,1);
 await call('preferencia',{version,finalidad:'encuestas',acepto:'no'});
 assert.equal((await call('panel')).preferences.encuestas,0);
 await call('solicitud',{tipo:'Consulta',detalle:'Ejemplo'},201);
 // Start an independent IP window for abuse tests after the multi-user suite.
 db.prepare('DELETE FROM limits WHERE id=?').run(require('crypto').createHash('sha256').update('ip:127.0.0.1').digest('hex'));
 await call('contacto',{website:'spam'},403);
 await call('contacto',{correo:'bad'},422);
 await call('contacto',{correo:'one@example.invalid',version,consentimiento:'no'},422);
 assert.equal(db.prepare("SELECT accepted FROM decisions WHERE subject=? AND purpose='promociones'").get(two).accepted,1);
 assert.equal(db.prepare("SELECT accepted FROM decisions WHERE subject=? AND purpose='promociones'").get(one).accepted,0);
 assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,2);
 assert.equal(db.prepare('SELECT count(*) n FROM contacts').get().n,1);
 await call('codigo',{correo:'two@example.invalid',version,adulto:'si',consentimiento:'si'});
 await call('codigo',{correo:'two@example.invalid',version,adulto:'si',consentimiento:'si'},429);
 await call('verificar',{correo:'two@example.invalid',codigo:'wrong'},422);
 await page.setViewportSize({width:1440,height:900});
 await page.goto(url+'participa.html');
 await page.waitForSelector('#correo');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 fs.writeFileSync(path.join(root,'politica-datos.html'),'unapproved');
 await call('estado',{},503);
 const cacheState=await page.evaluate(async()=>{
   await navigator.serviceWorker.ready;
   const names=await caches.keys();
   const entries=await Promise.all(names.map(async name=>(await (await caches.open(name)).keys()).map(r=>r.url)));
   return {names,urls:entries.flat()};
 });
 assert(cacheState.names.some(n=>n.endsWith('v2-registro')));
 assert(!cacheState.urls.some(u=>/participa[.]html|contacto[.]html|solicitudes[.]php/.test(u)));
 assert(mail.some(m=>m.includes('voluntarios@corporacionnuevavozcolectiva.org')));
 assert(mail.some(m=>m.includes('Reply-To: info@corporacionnuevavozcolectiva.org')));
 assert(mail.some(m=>m.includes('Reply-To: voluntarios@corporacionnuevavozcolectiva.org')));
 assert(mail.every(m=>m.includes('noreply@corporacionnuevavozcolectiva.org')));
 assert.deepEqual(errors,[]);
 console.log('PASS',mail.length,'local SMTP messages');
 } finally {db?.close();await browser?.close();php?.kill();smtp.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
