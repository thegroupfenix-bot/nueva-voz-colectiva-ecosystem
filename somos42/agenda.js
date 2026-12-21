(() => {
  const place = document.querySelector('#lugar42');
  const support = document.querySelector('#aporte42');
  const requested=new URLSearchParams(location.search).get('municipio');
  if (/^76[0-9]{3}$/.test(requested) && [...place.options].some(o=>o.value===requested)) place.value=requested;
  if (support) {
    const form=document.querySelector('#propuesta');
    const send=form.querySelector('button');
    const status=form.querySelector('[role=status]');
    const post=async fields=>{
      const res=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams(fields)});
      const data=await res.json();
      if(!res.ok)throw new Error(data.error||'Servicio no disponible');
      return data;
    };
    for(const card of document.querySelectorAll('[data-aporte]')){
      card.onclick=()=>{support.value=card.dataset.aporte;};
    }
    let version;
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled)return;
      send.disabled=true;
      status.textContent='Enviando propuesta…';
      try{
        const result=await post({...Object.fromEntries(new FormData(form)),accion:'contacto',asunto:'Patrocinio 42',version});
        if(!result.received)throw new Error('Sin confirmación de recepción.');
        status.textContent='Propuesta recibida. Guarda tu referencia: '+result.received;
        form.reset();
        send.textContent='Propuesta recibida';
      }catch(err){
        status.textContent='No se pudo confirmar la recepción. '+err.message+' Puedes escribirnos por correo.';
        send.disabled=false;
      }
    };
    post({accion:'estado',programa:'42'}).then(data=>{
      if(!data.version)throw new Error();
      version=data.version;
      send.disabled=false;
    }).catch(()=>{status.textContent='El formulario no está disponible. Escríbenos por correo.';});
    return;
  }
  const list = document.querySelector('#fechas42');
  const towns = new Map([...place.options].map(o=>[o.value,o.textContent]));
  function render(events) {
    list.replaceChildren();
    for (const event of events) {
      if (place.value && event.code !== place.value) continue;
      const card = document.createElement('article');
      const title = document.createElement('h3');
      title.textContent = event.title;
      const date = new Date(event.day+'T12:00:00').toLocaleDateString('es-CO',{dateStyle:'long'});
      const time = event.starts ? ' · '+event.starts+' (Colombia)' : '';
      card.append(title, towns.get(event.code)+' · '+date+time);
      list.append(card);
    }
    if (!list.childElementCount) list.textContent = 'No hay eventos públicos programados para esta selección.';
  }
  const community=document.querySelector('#comunidadLocal');
  const sponsor=document.querySelector('.feature42');
  let schedule;
  function update(){
    const query=place.value?'?municipio='+place.value:'';
    const url=new URL(location.href);
    url.search=query;
    history.replaceState(null,'',url);
    community.href='somos42/unete.html'+query+'#voluntariado/42/Valle%20del%20Cauca';
    community.textContent=place.value?'Mi comunidad en '+towns.get(place.value)+' ↗':'Mi comunidad ↗';
    sponsor.href='somos42/patrocinadores.html'+query;
    if(schedule)render(schedule);
  }
  place.onchange=update;
  update();
  async function load(){
    list.textContent='Consultando la agenda…';
    try{
      const response=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams({accion:'agenda42',programa:'42'})});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!Array.isArray(data.events))throw Error();
      schedule=data.events;
      render(schedule);
    }catch{
      list.textContent='No pudimos consultar la agenda. ';
      const retry=document.createElement('button');
      retry.type='button';
      retry.textContent='Volver a intentar';
      retry.onclick=load;
      list.append(retry);
    }
  }
  load();
})();
