// node tests/portal.cjs with PHP_BIN and Playwright available.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), net=require('node:tls');
const {spawn}=require('node:child_process'), assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite'), {chromium}=require('playwright');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nvc-')), root=path.join(tmp,'web');
fs.cpSync('portal',root,{recursive:true});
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
 php=spawn(bin,['-n','-d','extension_dir='+path.join(path.dirname(bin),'ext'),'-d','extension=fileinfo','-d','extension=gd','-d','extension=pdo_sqlite','-d','extension=openssl','-d','openssl.cafile='+cert,'-S','127.0.0.1:'+port,'-t',root],{env:{...process.env,NVC_PRIVATE:tmp,NVC_FROM:'test@example.invalid',NVC_TO:'inbox@example.invalid',NVC_POLICY_SHA256:require('crypto').createHash('sha256').update(policy).digest('hex')}});
 php.stderr.on('data',d=>{if(/error|warning/i.test(d))console.log(String(d).slice(0,300))});
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--host-resolver-rules=MAP localhost 127.0.0.1']});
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
   file=file.split('?')[0];
   if(file==='participa.html' && /^voluntariado\/nvc\/(Mi comunidad|Academia|Calendario)$/.test(decodeURIComponent(hash)))return !ids[file]?.includes('voluntariado');
   if(file==='somos42/unete.html' && /^voluntariado\/42\/(Inicio|Calendario|Concursos|Academia|Mi comunidad|SOY 42 Conecta|Valle del Cauca)$/.test(decodeURIComponent(hash)))return !ids[file]?.includes('voluntariado');
   return !fs.existsSync(path.join(root,file)) || (hash&&ids[file]&&!ids[file].includes(hash));
 });
 console.log({pages:pages.length,links:anchors.length,bad:bad.slice(0,8),issues:issues.filter(i=>i[1]||i[2]||i[3]),errors});assert.equal(bad.length,0);
 await page.goto(url+'somos42/viste-tu-valle.html');
 await page.fill('#filtraTerritorio42','tulua');
 assert.equal(await page.locator('.territorio42:visible').count(),1);
 await page.locator('#idea-76834 a').first().click();
 await page.getByText('Viste tu Valle · Diseño municipal · Tuluá',{exact:true}).waitFor();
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
 const login=async (email,existing=true)=>{
  await page.goto(url+(email==='soy@example.invalid'?'somos42/unete.html':'participa.html'));
  const adminEntry=existing && email==='one@example.invalid';
  if(adminEntry) await page.locator('.invita a[href="administracion.html"]').click();
  await page.locator('#correo').waitFor();
  if(email==='one@example.invalid'){
    await page.screenshot({path:'vista-registro.png'});

  }
  if(existing && !adminEntry) await page.locator('.modos button').first().click();
  await fill({correo:email});
  if(!existing){await page.check('#adulto');await page.check('#consentimiento');}
  else assert.equal(await page.locator('#adulto').count(),0);
  assert((await submit())[existing?'requested':'sent']);
  await fill({codigo:mail.at(-1).match(/personal: (\d{8})/)[1]});
  return (await submit()).exists;
 };
 async function register(email,foreign){
  if(foreign) {
    await page.setViewportSize({width:1440,height:900});
    await page.route('**/divipola.json',r=>r.abort(),{times:1});
  }
  assert.equal(await login(email,false),false);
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
  if(email==='soy@example.invalid'){
    await page.check('#soy42');
    await page.getByText('Formación, oficios y experiencia (opcional)',{exact:true}).click();
    await page.getByLabel('Tipo de perfil',{exact:true}).selectOption('Técnico');
    await page.getByLabel('Buscar en el catálogo').fill('Logística');
    await page.getByText('Agregar saber',{exact:true}).click();
    await page.getByLabel('Tipo de perfil',{exact:true}).selectOption('Otro');
    await page.getByLabel('Especifica otro saber').fill('Telar');
    await page.getByText('Agregar saber',{exact:true}).click();
    assert.equal(await page.getByText('Quitar',{exact:true}).count(),2);
  }
  else assert.equal(await page.isChecked('#comunicaciones'),false);
  assert.equal(await page.locator('[id^=ofertas_]:checked').count(),0);
  if(foreign) {await page.check('#comunicaciones');await page.check('#ofertas_sms');}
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
  await page.getByRole('button',{name:'Mi cuenta',exact:true}).click();
  await page.locator('[data-view="Inicio"]').waitFor();
  return result.received;
 }
 const one=await register('one@example.invalid',false);
 await page.goto(url+'administracion.html');
 await page.getByText('Acceso restringido',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-key="Dirección"]').count(),0);
 db=new DatabaseSync(path.join(tmp,'voluntariado.sqlite'));
 db.prepare("UPDATE users SET role='Superadministrador' WHERE id=?").run(one);
 async function call(accion,data={},expected=200){
   const response=await page.request.post(url+'solicitudes.php',{headers:{'X-NVC':'1'},form:{programa:'nvc',accion,...data}});
   const result=await response.json();assert.equal(response.status(),expected,JSON.stringify(result));return result;
 }
 assert.equal(db.prepare('SELECT message FROM contacts LIMIT 1').get().message,'Viste tu Valle · Diseño municipal · Tuluá\nConsulta sintética');
 const version=(await call('estado')).version;
 const join=()=>call('autorizar',{version,acepto:'si'});
 await join();
 const talentData={version,saberes:JSON.stringify([{kind:'Técnico',label:'Logística'}])};
 await call('guardarTalentos',talentData);
 await call('buscarTalentos',{version},403);
 await call('agregarSaber',{version,categoria:'Técnico',saber:'Telar'});
 assert((await call('panel')).skillOptions['Técnico'].includes('Telar'));
 db.exec('DELETE FROM limits');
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
 await call('direccion',{},403);
 await call('cmsLista',{},403);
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
 db.prepare('DELETE FROM limits WHERE id=?').run(require('crypto').createHash('sha256').update('ip:127.0.0.1').digest('hex'));
 await page.locator('[data-view="Dirección"]').waitFor();
 await call('autorizar',{programa:'42',version,acepto:'si'});
 for(const [code,label] of [['42','SOMOS 42'],['nvc','Nueva Voz Colectiva']]){
   await page.locator('.programas').getByText(label,{exact:true}).click();
   const direction=page.locator('[data-space="'+code+'"] [data-view="Dirección"]');
   await direction.getByText(/Rol · Superadministrador/).waitFor();
   assert.equal(await direction.locator('.atajos button').count(),code==='42'?7:6);
   assert((await call('gestion',{programa:code})).roles.some(r=>r.id===one && r.role==='Superadministrador'));
 }
 const lead42={asunto:'Patrocinio 42',nombre:'Empresa de prueba',mensaje:'Muestra',correo:'sponsor@example.org',municipio:'76834',formato:'Degustación',version,adulto:'si',consentimiento:'si'};
 await call('contacto',{...lead42,consentimiento:'no'},422);
 const ref42=(await call('contacto',lead42,201)).received;
 await call('alianzas42',{programa:'nvc'},403);
 const deal={programa:'42',ref:ref42,revision:'0',estado:'En conversación',detalle:'Pendiente'};
 await call('revisar42',deal);
 await call('revisar42',deal,409);
 assert.equal((await call('alianzas42',{programa:'42'})).requests[0].state,deal.estado);
 const webStory={programa:'42',web42:'si',titulo:'Voces',tipo:'Noticias',detalle:'Historia',fuente:'https://example.org/',publicar:'1',datos:JSON.stringify({programs:['42'],zones:['M76834'],assets:[]})};
 await call('cmsGuardar',{...webStory,fuente:'javascript:void(0)'},422);
 const story=await call('cmsGuardar',webStory);
 assert.equal((await call('voces42',{municipio:'76834'})).items.length,1);
 assert.equal((await call('voces42',{municipio:'76113'})).items.length,0);
 await call('cmsGuardar',{...webStory,post:story.post,revision:'1',publicar:'0'});
 assert.equal((await call('voces42')).items.length,0);
 const privateEvent={programa:'42',titulo:'Encuentro temporal',fecha,zona:'Colombia/76/76834',categoria:'Actividad',modalidad:'Presencial',cupo:'10'};
 await call('crear',privateEvent);
 const event42=(await call('alianzas42',{programa:'42'})).dates[0];
 for(const visible of ['si','no']){
   await call('visibilidad42',{programa:'42',evento:String(event42.id),visible});
   assert.equal((await call('agenda42')).events.length,visible==='si'?1:0);
 }
 await call('revisar42',{...deal,revision:'1',evento:String(event42.id),estado:'Acuerdo confirmado'});
 assert.equal((await call('alianzas42',{programa:'42'})).requests[0].event,event42.id);
 const demo=await page.context().browser().newPage();
 await demo.goto(url+'somos42/patrocinadores.html');
 await demo.locator('[data-aporte="Movilidad"]').click();
 const proposal=demo.locator('#propuesta');
 await proposal.locator('[name=nombre]').fill('Prueba de movilidad');
 await proposal.locator('[name=correo]').fill('demo@example.org');
 await proposal.locator('textarea').fill('Vehículos de apoyo');
 for(const control of await proposal.locator('input[type=checkbox]').all())await control.check();
 await proposal.locator('button').click();
 await proposal.getByText(/Propuesta recibida. Guarda/).waitFor();
 await demo.close();
 const upload=await page.request.post(url+'solicitudes.php',{headers:{'X-NVC':'1'},multipart:{accion:'cmsArchivo',programa:'nvc',derechos:'si',nombre:'prueba.png',archivo:{name:'prueba.png',mimeType:'image/png',buffer:fs.readFileSync('portal/assets/icons/icon-192x192.png')}}});
 assert(upload.ok(),await upload.text());
 assert.equal((await call('cmsBiblioteca')).items.length,1);
 const article={titulo:'Ejemplo',detalle:'Prueba territorial',publicar:'1',tipo:'Noticias',datos:JSON.stringify({programs:['nvc'],zones:['M76834'],assets:[]})};
 await call('cmsGuardar',article);
 assert.equal((await call('cmsNoticias')).items.length,1);
 await page.getByText('Consultar indicadores',{exact:true}).click();
 await page.getByText('Descargar informe CSV',{exact:true}).waitFor();
 assert.equal((await call('direccion')).metrics.vinculaciones,2);
 assert.equal((await call('direccion',{ciudad:'76834'})).restricted,true);
 await page.screenshot({path:'vista-direccion.png',animations:'disabled'});
 await page.locator('[data-key="Contenidos"]').click();
 await page.locator('[data-view="Contenidos"] input[type=file]').waitFor({state:'attached'});
 await page.screenshot({path:'vista-contenidos.png',animations:'disabled'});
 for(const [name,action,file] of [['Concursos','concursoLista','concursos'],['Mi red comunitaria','red','red'],['Noticias','cmsNoticias','noticias']]){
   const response=page.waitForResponse(r=>r.url().endsWith('solicitudes.php')&&r.request().postData()?.includes(action),{timeout:6000});
   await page.locator('[data-key="'+name+'"]').click();
   const answer=await response;assert(answer.ok(),name+' '+answer.status());
   await page.screenshot({path:'vista-'+file+'.png',animations:'disabled'});
 }
 await page.locator('[data-key="Inicio"]').click();
 await call('crear',{titulo:'Serie',fecha:'2099-01-01',publicacion:'2098-12-01',semanas:'2',hora:'09:00',cupo:'10',modalidad:'Virtual',categoria:'Actividad',zona:''});
 assert.equal(db.prepare("SELECT count(*) n FROM activities WHERE title='Serie'").get().n,2);
 assert(!(await call('panel')).events.some(e=>e.title==='Serie'));
 await call('asignar',{id:two,rol:'Coordinador municipal',zona:'Colombia/76/76834'});
 const ref={actividad:'1',voluntario:two,horas:'2'};
 await call('validar',ref);await call('certificar',ref);
 assert.equal((await call('panel')).events[0].certificate,null);
 await call('salir');
 assert(await login('two@example.invalid'));
 assert.equal((await call('cmsNoticias')).items.length,0);
 await call('cmsGuardar',{},403);
 await call('crear',{titulo:'Prueba',fecha,zona:'Colombia/76/76001',categoria:'Formación'},422);
 await call('crear',{titulo:'Prueba',fecha,zona:'Colombia/76/76834',categoria:'Formación'});
 // Isolate UI tests from the preceding multi-user IP quota in the disposable database.
 db.prepare('DELETE FROM limits WHERE id=?').run(require('crypto').createHash('sha256').update('ip:127.0.0.1').digest('hex'));
 const tab=async name=>page.locator('nav [data-key="'+name+'"]').click();
 await page.locator('[data-view="Inicio"]').waitFor();
 await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished)));
 const side=await page.locator('nav[aria-label="Mi voluntariado"]').boundingBox();
 const main=await page.locator('[data-view="Inicio"]').boundingBox();
 assert(side.x+side.width<=main.x && Math.abs(side.y-main.y)<5);
 await page.screenshot({path:'vista-inicio.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:'vista-movil.png'});
 await page.locator('button.mas').click();
 await tab('Encuestas');
 await page.goBack();
 await page.locator('[data-view="Inicio"]').waitFor();
 await page.setViewportSize({width:1440,height:900});
 await page.locator('.programas').getByText('SOMOS 42',{exact:true}).click();
 await page.locator('#programConsent').check();
 await page.getByText('Confirmar participación',{exact:true}).click();
 await page.locator('[data-key="Misiones"]').waitFor();
 await call('alianzas42',{programa:'42'},403);
 const open42={programa:'42',fecha,zona:'Colombia/76/76834',categoria:'Actividad',modalidad:'Presencial',cupo:'20',hora:'12:30'};
 await call('crear',{...open42,titulo:'Prueba privada'});
 await call('crear',{...open42,titulo:'Prueba pública',agenda:'si'});
 await call('crear',{...open42,titulo:'Aplazada',agenda:'si',fecha:'2099-02-02',publicacion:'2099-01-01'});
 const public42=await call('agenda42',{programa:'42'});
 assert.deepEqual(public42.events.map(a=>a.title),['Prueba pública']);
 assert.deepEqual(Object.keys(public42.events[0]).sort(),['code','day','starts','title']);
 const mark=page.locator('.saludo img').first();
 assert((await mark.boundingBox()).width>=238);
 await page.screenshot({path:'vista-somos.png',animations:'disabled',fullPage:true});
 await tab('Valle del Cauca');
 await page.locator('.valle-mapa button').first().waitFor();
 assert.equal(await page.locator('.valle-mapa button').count(),42);
 await page.locator('.valle-mapa button[value="76834"]').click();
 assert.match(await page.locator('[data-view="Valle del Cauca"] h4').innerText(),/tuluá/i);
 await page.setViewportSize({width:390,height:844});
 await tab('Inicio');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'vista-somos-movil.png',animations:'disabled'});
 await page.setViewportSize({width:1440,height:900});
 await tab('Mi carné');
 await page.locator('.credencial canvas:visible').waitFor();
 await page.getByText('Descargar PNG',{exact:true}).click();
 await page.locator('.credencial canvas:visible').screenshot({path:'vista-soy42.png'});
 await page.locator('.programas').getByText('Nueva Voz Colectiva',{exact:true}).click();
 await page.locator('[data-space="nvc"] [data-key="Mi comunidad"]').waitFor();
 await tab('Mi comunidad');
 await page.waitForSelector('#aporte');
 await tab('Mi carné');
 await page.getByText('Consultar vigencia',{exact:true}).click();
 await page.getByText(/Carné vigente/).waitFor();
 await page.reload();
 await page.locator('.credencial canvas:visible').waitFor();
 await page.getByText('Girar carné').click();
 await page.getByText('Girar carné').click();
 const file=page.waitForEvent('download');
 await page.getByText('Descargar PNG').click();
 assert.equal((await file).suggestedFilename(),'carne-nvc.png');
 const pdfFile=page.waitForEvent('download');
 await page.getByText('Descargar PDF',{exact:true}).click();
 const data=fs.readFileSync(await (await pdfFile).path()).toString('latin1');
 assert(data.startsWith('%PDF-1.4') && data.includes('/Count 2'));
 assert.equal(data.slice(Number(data.split('startxref\n')[1].split('\n')[0]),-1).slice(0,4),'xref');
 await page.locator('[data-view="Mi carné"]').evaluate(n=>n.scrollIntoView({block:'start'}));
 await page.screenshot({path:'vista-carne.png',animations:'disabled'});
 await tab('Mi perfil');
 const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=480;return c.toDataURL('image/jpeg').split(',')[1]});
 await call('foto',{version,acepto:'si',jpeg:'invalid'},422);
 await page.getByText('Fotografía opcional',{exact:false}).click();
 await page.locator('input[type=file]').first().setInputFiles({name:'synthetic.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
 await page.check('#usoFoto');
 await page.getByText('Guardar foto',{exact:true}).click();
 await page.locator('.saludo .retrato').waitFor();
 assert((await call('panel')).photo);
 await call('quitarFoto');
 assert.equal((await call('panel')).photo,null);
 await page.fill('#misIntereses','Ambiente');
 await page.getByText('Guardar perfil',{exact:true}).click();
 await page.getByText('Operación registrada.',{exact:true}).waitFor();
 assert.equal((await call('panel')).profile.intereses,'Ambiente');
 await tab('Calendario');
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
 const {anexo}=await call('estado');
 await tab('Configuración y privacidad');
 await page.locator('#ofertas_sms').waitFor();
 assert(await page.isChecked('#ofertas_sms'));
 await page.check('#ofertas_email');
 await page.getByText('Acepto y guardo los canales seleccionados',{exact:true}).click();
 await page.getByText('Preferencias comerciales guardadas.',{exact:true}).waitFor();
 assert.deepEqual((await call('panel')).channels,['email','sms']);
 await page.getByText('Retirar todos los permisos de esta campaña',{exact:true}).click();
 await page.getByText('No tienes canales comerciales autorizados.',{exact:true}).waitFor();
 assert.deepEqual((await call('panel')).channels,[]);
 await call('permisosComerciales',{version,anexo,canales:'sms'});
 assert.deepEqual((await call('panel')).channels,['sms']);
 await call('permisosComerciales',{version,anexo:'viejo',canales:'email'},409);
 await call('permisosComerciales',{version,anexo,canales:'socios'},422);
 assert.deepEqual((await call('permisosComerciales',{version,anexo,canales:'email,llamadas'})).channels,['email','llamadas']);
 assert.deepEqual((await call('permisosComerciales',{version,anexo,canales:''})).channels,[]);
 assert.deepEqual((await call('panel')).channels,[]);
 await call('contacto',{website:'spam'},403);
 await call('contacto',{correo:'bad'},422);
 await call('contacto',{correo:'one@example.invalid',version,consentimiento:'no'},422);
 assert.equal(db.prepare("SELECT accepted FROM decisions WHERE subject=? AND purpose='promociones'").get(two).accepted,1);
 assert.equal(db.prepare("SELECT accepted FROM decisions WHERE subject=? AND purpose='promociones'").get(one).accepted,0);
 assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,2);
 assert.equal(db.prepare('SELECT count(*) n FROM contacts').get().n,3);
 assert.equal((await call('sesion')).active,true);
 await page.locator('.nvc-account summary').click();
 await page.locator('.nvc-account button').click();
 await page.locator('#correo').waitFor();
 assert.equal((await call('sesion')).active,false);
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
 assert(cacheState.names.some(n=>n.endsWith('v13-redaccion')));
 assert(!cacheState.urls.some(u=>/participa[.]html|contacto[.]html|solicitudes[.]php/.test(u)));
 assert(mail.some(m=>m.includes('voluntarios@corporacionnuevavozcolectiva.org')));
 assert(mail.some(m=>m.includes('Reply-To: info@corporacionnuevavozcolectiva.org')));
 assert(mail.some(m=>m.includes('Reply-To: voluntarios@corporacionnuevavozcolectiva.org')));
 assert(mail.every(m=>m.includes('noreply@corporacionnuevavozcolectiva.org')));
 assert.deepEqual(errors,[]);
 await page.context().clearCookies();
 await page.setViewportSize({width:390,height:844});
 fs.writeFileSync(path.join(root,'politica-datos.html'),policy);
 db.exec('DELETE FROM limits');
 const soy=await register('soy@example.invalid',false);
 assert.deepEqual(db.prepare('SELECT brand FROM memberships WHERE user=?').all(soy).map(r=>r.brand),['42']);
 assert.equal(await page.locator('#solicitudes').getAttribute('data-space'),'42');
 await page.setViewportSize({width:1440,height:900});
 await tab('SOY 42 Conecta');
 const room=page.locator('.conecta42');
 await room.getByText(/Aún no hay mensajes/).waitFor();
 await room.locator('textarea').fill('Proyecto de biblioteca vecinal');
 await room.locator('input[type=checkbox]').check();
 await room.getByText('Enviar mensaje',{exact:true}).click();
 await room.getByText('Proyecto de biblioteca vecinal',{exact:true}).waitFor();
 const soyPanel=await call('panel',{programa:'42'});
 assert.equal(JSON.parse(soyPanel.talent.skills).length,2);
 assert.equal(soyPanel.talent.shared,0);
 await tab('Valle del Cauca');
 await page.locator('.valle-mapa button[value="76834"]').click();
 assert.equal(await page.locator('[data-view="Valle del Cauca"] .atajos button').count(),5);
 assert.equal(Object.keys((await call('mapa',{programa:'42'})).summary).length,0);
 await page.locator('.valle-mapa button[value="76001"]').click();
 assert.equal(await page.locator('[data-view="Valle del Cauca"] .atajos button').count(),0);
 await tab('Mi perfil');
 await page.getByText('Formación, oficios y experiencia (opcional)',{exact:true}).click();
 await page.getByLabel('Experiencia opcional').fill('Taller comunitario');
 const saved=page.waitForResponse(r=>r.request().postData()?.includes('accion=guardarTalentos'));
 await page.getByText('Actualizar mi información',{exact:true}).click();
 assert((await saved).ok());
 assert.equal((await call('panel',{programa:'42'})).talent.experience,'Taller comunitario');
 assert(!soyPanel.skillOptions['Técnico'].includes('Telar'));
 await call('buscarTalentos',{programa:'42',version},403);
 console.log('PASS',mail.length,'local SMTP messages');
 } finally {db?.close();await browser?.close();php?.kill();smtp.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
