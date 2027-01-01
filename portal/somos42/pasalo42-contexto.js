(()=>{
  const code=new URLSearchParams(location.search).get('municipio');
  if(!/^76\d{3}$/.test(code||''))return;
  fetch('divipola.json').then(r=>r.json()).then(geo=>{
    const name=geo['76']?.municipios?.[code];if(!name)return;
    const main=document.querySelector('main');if(!main)return;
    const section=document.createElement('section');section.className='p42-contexto';
    const label=document.createElement('span');label.textContent='PÁSALO 42 · '+name;
    const title=document.createElement('strong');title.textContent=code==='76834'?'Un tulueño ayuda a otro tulueño.':`En ${name}, el bien empieza entre vecinos.`;
    const copy=document.createElement('p');copy.textContent='Ofrece tiempo, conocimiento o una mano cercana. También puedes pedir apoyo. Cada caso se revisa en privado.';
    const link=document.createElement('a');link.href='somos42/pasalo42/'+code+'.html';link.textContent='Participa en PÁSALO 42';
    section.append(label,title,copy,link);main.prepend(section);
  }).catch(()=>{});
})();
