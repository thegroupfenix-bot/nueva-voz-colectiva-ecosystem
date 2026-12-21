(()=>{
 const select=document.querySelector('#canal42'),feed=document.querySelector('#nuevas42');
 const status=document.querySelector('#estadoVoces'),empty=document.querySelector('#sinNoticias');
 const code=new URLSearchParams(location.search).get('municipio');
 if([...select.options].some(o=>o.value===code))select.value=code;
 const archive=[...document.querySelectorAll('#archivo42 section[data-town]')];
 const more=document.querySelector('#anteriores42');
 function illustrate(item,code){
   const source=item.querySelector('a:last-child[href^="https://"]');
   const u=source && new URL(source.href);
   const host=u?.hostname.replace(/^(www|m)\./,'');
   const id=host==='youtu.be'?u.pathname.slice(1):['youtube.com','youtube-nocookie.com'].includes(host)?
     (u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]+)$/)?.[1]):'';
   const video=/^[a-zA-Z0-9_-]{11}$/.test(id||'');
   const frame=document.createElement(video?'a':'figure'), img=new Image(),caption=document.createElement('span');
   frame.className='fotoVoces';
   img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
   const fallback=()=>{
     img.onload=img.onerror=null;
     img.src='somos42/valle/'+(/^76[0-9]{3}$/.test(code)?code:'escena2')+'.webp';
     caption.textContent=(video?'Ver en YouTube · ':'')+'Ilustración de referencia · IA';
   };
   if(video){
     frame.href=u.href;frame.target='_blank';frame.rel='noopener noreferrer';
     caption.textContent='▶ Ver en YouTube';
     img.onerror=fallback;img.onload=()=>{if(img.naturalWidth<=120)fallback()};
     img.src='https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';
   }else fallback();
   frame.append(img,caption);item.prepend(frame);
 }
 for(const item of archive)illustrate(item,item.dataset.town);
 function show(town,live){
   const items=[...live,...archive.filter(n=>!town||n.dataset.town===town)]
     .sort((a,b)=>(b.dataset.fecha||'').localeCompare(a.dataset.fecha||''));
   const target=items.find(n=>n.id&&'#'+n.id===location.hash);
   let expanded=items.indexOf(target)>=5;
   function render(){
     feed.replaceChildren(...items.slice(0,expanded?items.length:5));
     more.hidden=items.length<=5;
     more.textContent=expanded?'Mostrar solo las cinco últimas':'Ver anteriores';
     more.setAttribute('aria-expanded',String(expanded));
     empty.hidden=!!items.length;
     if(town)for(let i=items.length;i<5;i++){
       const invite=document.createElement('a');
       invite.className='invita42';invite.href=document.querySelector('#contar42').href;
       invite.textContent=['Comparte una noticia local','Recomienda una iniciativa vecinal','Cuéntanos sobre un oficio','Propón una historia cultural','Envía una actividad comunitaria'][i]+' ↗';
       feed.append(invite);
     }
   }
   more.onclick=()=>{expanded=!expanded;render()};
   render();
   if(target)target.scrollIntoView();
 }
 document.querySelector('#archivo42').replaceChildren();
 let revision=0;
 async function update(){
   const seq=++revision, town=select.value, label=select.selectedOptions[0].text;
   document.querySelector('#lugarVoces').textContent=town?(town==='76113'?'Bugalagrande 42':label):'Actualidad regional';
   document.querySelector('#contar42').href='contacto.html?tema=historia'+(town?'&municipio='+encodeURIComponent(label):'');
   document.querySelector('#agendaLocal').href='somos42/eventos.html'+(town?'?municipio='+town+'#agenda':'');
   show(town,[]);
   status.textContent='Consultando noticias…';
   try{
     const response=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams({accion:'voces42',municipio:town})});
     if(!response.ok)throw Error();
     const data=await response.json();
     if(seq!==revision)return;
     const live=[];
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
       item.dataset.fecha=row.published;
       illustrate(item,town||row.towns.split(',')[0]);
       live.push(item);
     }
     status.textContent='';
     show(town,live);
   }catch{if(seq===revision)status.textContent='No se pudieron actualizar las noticias. Puedes consultar las notas disponibles.';}
 }
 select.onchange=()=>{
   const url=new URL(location.href);url.hash='';url.search=select.value?'?municipio='+select.value:'';
   history.replaceState(null,'',url);update();
 };
 update();
})();
