const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const path=require('node:path');
const p=spawn(process.env.PHP_BIN,['-S','127.0.0.1:18764','-t','portal',path.resolve('ops/router.php')],{env:{...process.env,NVC_TEST_AUTH:'test-only'}});
(async()=>{
 try {
  await new Promise(r=>setTimeout(r,600));
  const url='http://127.0.0.1:18764/participa.html';
  assert.equal((await fetch(url)).status,401);
  const headers={Authorization:'Basic '+Buffer.from('ensayo:test-only').toString('base64')};
  const html=await (await fetch(url,{headers})).text();
  assert(html.includes('data-ensayo')&&!html.includes('<form hidden'));
  assert.equal((await fetch(url.replace('participa.html','smtp.secret'),{headers})).status,404);
  console.log('PASS acceso privado, formulario de ensayo y secreto fuera de la raíz');
 } finally {p.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
