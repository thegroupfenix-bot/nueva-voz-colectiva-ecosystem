(() => {
  const place = document.querySelector('#lugar42');
  const support = document.querySelector('#aporte42');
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
  fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams({accion:'agenda42',programa:'42'})})
    .then(r=>{if(!r.ok) throw Error();return r.json();})
    .then(({events})=>{place.onchange=()=>render(events);render(events);})
    .catch(()=>{list.textContent='No pudimos consultar la agenda. Actualiza la página para volver a intentarlo.';});
})();
