window.conecta=({p,view,el,api,openView,catalog})=>{
  const page=view('SOY 42 Conecta');
  const room=catalog['76'].municipios[p.profile.municipio];
  const local=room && p.profile.departamento==='76' && p.profile.pais.toLowerCase()==='colombia';
  const root=el('div','',page);root.className='conecta42';
  el('h4',local?'SOY 42 Conecta · '+room:'Comunidad del Valle',root);
  function control(parent,label,fn){
    const b=el('button',label,parent);
    b.type='button';b.className='btn btn-secondary';b.onclick=fn;
    return b;
  }
  const actions=el('div','',root);
  for(const [name,dest] of [['Equipos, proyectos y apoyo','Mi comunidad'],['Mis conexiones','Mi red comunitaria'],['Encuentros','Calendario'],['Noticias','Noticias']]){
    control(actions,name,()=>openView(dest));
  }
  if(!local)el('p','Para conversar necesitas un municipio del Valle en tu perfil.',root);
  if(!local&&!p.global)return;
  const status=el('p','',root);status.setAttribute('role','status');
  const feed=el('div','',root);
  let cache='',loading=false,sending=false,timer;
  async function send(action,values={}){
    if(sending||loading)return;
    sending=true;
    try{
      const response=await api('conecta'+action,values);
      if(!response.ok)throw Error();
      status.textContent='Operación confirmada.';
      await load();
      return true;
    }catch(err){status.textContent=err.status?err.message:'Sin confirmación. Revisa el chat antes de repetir.';}
    finally{sending=false;}
  }
  if(local){
    el('p','Hasta 50 mensajes de las últimas 24 horas. Se actualizan cada 5 segundos. No compartas datos personales, publicidad ni contenido electoral. Los reportes ocultan el mensaje hasta revisión.',root);
    const label=el('label','Mensaje para tu municipio',root);
    const text=el('textarea','',label);text.maxLength=500;text.rows=3;text.className='textarea';
    const consent=el('label','',root);
    const check=el('input','',consent);check.type='checkbox';
    consent.append(' Acepto compartir este mensaje con mi comunidad bajo seudónimo. La Dirección podrá revisar los reportes.');
    const submit=control(root,'Enviar mensaje',async()=>{
      if(!text.value.trim()||!check.checked){status.textContent='Escribe tu mensaje y confirma la autorización.';return;}
      submit.disabled=text.disabled=true;
      if(await send('Enviar',{texto:text.value,acepto:'si'})){text.value='';check.checked=false;}
      submit.disabled=text.disabled=false;
    });
  }
  const admin=el('div','',root);
  function paint(data){
    feed.replaceChildren();admin.replaceChildren();
    if(local&&!data.items.length)el('p','Aún no hay mensajes recientes. Comparte una idea para tu comunidad.',feed);
    for(const item of data.items){
      const box=el('article','',feed);
      const date=new Date(item.created.replace(' ','T')+'Z');
      el('strong',(item.mine?'Tú':item.alias)+' · '+date.toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}),box);
      el('p',item.body,box);
      const ref=item.seq;
      if(item.mine)control(box,'Retirar',()=>send('Retirar',{ref}));
      else{
        control(box,'Reportar',()=>confirm('¿Ocultar el mensaje y solicitar revisión?')&&send('Reportar',{ref}));
        control(box,'Bloquear',()=>confirm('¿Ocultar mutuamente sus mensajes en esta sala?')&&send('Bloquear',{ref}));
      }
    }
    if(data.items.length)feed.scrollTop=feed.scrollHeight;
    for(const item of data.blocked)control(admin,'Desbloquear a '+item.alias,()=>send('Desbloquear',{ref:item.seq}));
    if(data.reports.length)el('h4','Reportes pendientes',admin);
    for(const item of data.reports){
      const box=el('article','',admin);
      el('strong',catalog['76'].municipios[item.town.split('/')[2]],box);
      el('p',item.body,box);
      for(const decision of ['retirar','restaurar'])control(box,'Confirmar '+decision,()=>send('Moderar',{ref:item.seq,decision}));
    }
  }
  const active=()=>page.isConnected&&!page.hidden&&!document.hidden;
  async function load(){
    if(!active()||loading)return;
    loading=true;
    try{
      const data=await api('conectaLista');
      if(!active())return;
      const signature=JSON.stringify(data);
      if(signature!==cache){paint(data);cache=signature;}
    }catch(e){
      status.textContent=e.status?e.message:'Sin conexión con el chat.';
      if([401,403,429].includes(e.status)){clearInterval(timer);feed.replaceChildren();admin.replaceChildren();cache='';}
    }finally{loading=false;}
  }
  function sync(){
    clearInterval(timer);
    if(active()){load();timer=setInterval(()=>{if(!sending)load();},5000);}
    if(!page.isConnected){observer.disconnect();document.removeEventListener('visibilitychange',sync);}
  }
  const observer=new MutationObserver(sync);
  observer.observe(page,{attributes:true,attributeFilter:['hidden']});
  observer.observe(page.closest('form'),{childList:true});
  document.addEventListener('visibilitychange',sync);
  sync();
};
