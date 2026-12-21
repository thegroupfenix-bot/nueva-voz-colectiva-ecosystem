(()=>{
 const select=document.querySelector('#canal42'),feed=document.querySelector('#nuevas42');
 const status=document.querySelector('#estadoVoces'),empty=document.querySelector('#sinNoticias');
 const code=new URLSearchParams(location.search).get('municipio');
 if([...select.options].some(o=>o.value===code))select.value=code;
 let revision=0;
 async function update(){
   const seq=++revision, town=select.value, label=select.selectedOptions[0].text;
   document.querySelector('#lugarVoces').textContent=town?(town==='76113'?'Bugalagrande 42':label):'Actualidad regional';
   document.querySelector('#contar42').href='contacto.html?tema=historia'+(town?'&municipio='+encodeURIComponent(label):'');
   document.querySelector('#agendaLocal').href='somos42/eventos.html'+(town?'?municipio='+town+'#agenda':'');
   const archive=[...document.querySelectorAll('[data-town]')];
   for(const item of archive)item.hidden=!!town&&item.dataset.town!==town;
   feed.replaceChildren();empty.hidden=true;status.textContent='Consultando noticias…';
   try{
     const response=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams({accion:'voces42',municipio:town})});
     if(!response.ok)throw Error();
     const data=await response.json();
     if(seq!==revision)return;
     for(const row of data.items){
       const item=document.createElement('section');
       const names=[...select.options].filter(o=>row.towns.split(',').includes(o.value)).map(o=>o.text);
       for(const [tag,value] of [['small',names.join(', ')+' · '+row.published.slice(0,10)],['h3',row.title],['p',row.body]]){
         const el=document.createElement(tag);el.textContent=value;item.append(el);
       }
       const source=new URL(row.source);
       if(source.protocol==='https:'){
         const link=document.createElement('a');link.href=source.href;link.textContent='Fuente · '+source.hostname+' ↗';link.target='_blank';link.rel='noopener noreferrer';item.append(link);
       }
       feed.append(item);
     }
     status.textContent='';
     empty.hidden=!!feed.childElementCount||archive.some(n=>!n.hidden);
   }catch{if(seq===revision)status.textContent='No se pudieron actualizar las noticias. Puedes consultar las notas disponibles.';}
 }
 select.onchange=()=>{
   const url=new URL(location.href);url.hash='';url.search=select.value?'?municipio='+select.value:'';
   history.replaceState(null,'',url);update();
 };
 update();
})();
