window.red=({p,view,el,api,openView})=>{
  const page=view('Mi red comunitaria');
  const root=el('div','',page);root.className='red-local';
  const status=el('p','',root);status.setAttribute('role','status');
  const box=el('div','',root);
  let busy=false;
  function action(parent,label,fn){
    const btn=el('button',label,parent);
    btn.type='button';btn.className='btn btn-primary';
    btn.onclick=async()=>{
      if(busy)return;
      busy=true;btn.disabled=true;status.textContent='Procesando…';
      try{status.textContent=await fn()||'';}
      catch(e){status.textContent=e.status?e.message:'Comprueba tu conexión y vuelve a abrir Mi red.';}
      finally{busy=false;btn.disabled=false;}
    };
    return btn;
  }
  async function change(action,values){
    const result=await api(action,values);
    if(!result.ok)throw Error();
    await render();
    return 'Red actualizada.';
  }
  async function render(){
    const {links,teams}=await api('red');
    box.replaceChildren();
    el('h4','De un encuentro puede nacer una amistad',box);
    el('p','Puedes empezar en una jornada o en un equipo. Si ambos quieren seguir en contacto, intercambien una invitación. No necesitas compartir tu teléfono.',box);
    action(box,'Explorar mi comunidad',()=>{openView('Mi comunidad');return '';});
    el('p','Comparte un código de un solo uso en privado. Caduca en 15 minutos. Antes de aceptar, compara la referencia por otro canal. Tu nombre y tu ubicación no se comparten.',box);
    const code=el('output','',box);
    action(box,'Generar nuevo código',async()=>{
      code.textContent=(await api('redCodigo')).code;
      return 'Código listo. El anterior ya no se puede usar.';
    });
    const input=el('input','',el('label','Código recibido',box));
    input.className='input';input.autocomplete='off';input.maxLength=32;
    action(box,'Solicitar conexión',()=>change('redSolicitar',{codigo:input.value.trim()}));
    el('h4','Solicitudes',box);
    if(!links.some(x=>!x.accepted))el('p','No hay solicitudes pendientes.',box);
    const graph=el('article','',box);graph.className='red-grafo';
    el('h4','Mapa de colaboración',graph);
    el('strong','Tú',graph);
    const count=links.filter(x=>x.accepted).length;
    if(!count)el('p','Tus conexiones confirmadas aparecerán aquí.',graph);
    for(const link of links){
      const card=el('div','',link.accepted?graph:box);
      card.className='red-nodo';
      const reference=link.ref.slice(0,10).toUpperCase();
      el('strong',(link.accepted?'Conexión':link.outgoing?'Enviada':'Recibida')+' · '+reference,card);
      el('p',link.created.slice(0,10),card);
      if(!link.accepted&&!link.outgoing)action(card,'Aceptar',()=>change('redAceptar',{ref:link.ref}));
      action(card,link.accepted?'Eliminar conexión':link.outgoing?'Cancelar':'Rechazar',()=>{
        if(confirm('¿Quitar la referencia '+reference+' de tu red?'))return change('redQuitar',{ref:link.ref});
      });
    }
    box.append(graph);
    el('h4','Mis equipos y grupos de trabajo',box);
    if(!teams.length)el('p','En Mi comunidad puedes proponer un equipo o unirte a uno aprobado.',box);
    for(const team of teams)el('p',team.title+' · '+team.start,box);
    action(box,'Explorar equipos',()=>openView('Mi comunidad'));
    el('h4','Historial de proyectos colectivos',box);
    const history=p.events.filter(e=>e.joined);
    if(!history.length)el('p','Tus actividades colectivas aparecerán aquí cuando te inscribas.',box);
    for(const e of history)el('p',e.day+' · '+e.title+(e.hours?' · '+e.hours+' h verificadas':''),box);
    action(box,'Participar en actividades',()=>openView('Actividades'));
    const url='https://corporacionnuevavozcolectiva.org/participa.html';
    const share=el('a','Compartir oportunidades públicas por WhatsApp',box);
    share.href='https://wa.me/?text='+encodeURIComponent('Conoce las oportunidades de voluntariado de Nueva Voz Colectiva. '+url);
    share.target='_blank';share.rel='noopener noreferrer';
  }
  const refresh=()=>{if(!page.hidden&&!busy)render().catch(()=>{status.textContent='No pudimos actualizar la red. Vuelve a abrir esta vista.';});};
  new MutationObserver(refresh).observe(page,{attributes:true,attributeFilter:['hidden']});
};
