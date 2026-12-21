(() => {
  const place = document.querySelector('#lugar42');
  const support = document.querySelector('#aporte42');
  if (support) {
    const update = () => {
      const town = place.selectedOptions[0].textContent;
      const subject = 'Patrocinio SOMOS 42 · '+support.value+' · '+town;
      const body = 'Hola, SOMOS 42. Nos interesa apoyar en '+town+' con '+support.value+'.\nOrganización: \nEvento: \nPropuesta: ';
      document.querySelector('#correo42').href = 'mailto:info@corporacionnuevavozcolectiva.org?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    };
    for (const card of document.querySelectorAll('[data-aporte]')) {
      card.onclick = () => { support.value = card.dataset.aporte; update(); support.focus(); };
    }
    support.onchange = place.onchange = update;
    update();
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
