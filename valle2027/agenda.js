(() => {
  const areas = [
    ['Economía','¿Qué podría fortalecer la producción y el consumo local?'],
    ['Empleo y emprendimiento','¿Qué política pública facilitaría la creación de empresas sostenibles?'],
    ['Seguridad','¿Cómo pueden los barrios mejorar la convivencia y prevenir riesgos?'],
    ['Ruralidad y agroindustria','¿Cómo conectar mejor a productores rurales con mercados regionales?'],
    ['Educación','¿Qué barreras dificultan el acceso o la permanencia escolar?'],
    ['Salud','¿Qué facilitaría la atención preventiva en tu comunidad?'],
    ['Infraestructura y movilidad','¿Qué trayecto necesita mejoras de accesibilidad o seguridad vial?'],
    ['Desarrollo social','¿Qué apoyos hacen falta para las personas cuidadoras?'],
    ['Ambiente','¿Cómo proteger las fuentes de agua de tu municipio?'],
    ['Tecnología e inteligencia artificial','¿Qué servicio podría mejorar con tecnología y supervisión humana?'],
    ['Transparencia','¿Qué información pública necesita ser más fácil de consultar?'],
    ['Gobernanza','¿Cómo incluir más voces en las decisiones municipales?']
  ];
  const get = id => document.getElementById(id);
  const area = get('area'), form = get('ficha');
  const update = () => {
    get('pregunta').textContent=areas[area.selectedIndex][1];
    document.querySelectorAll('.temas button').forEach((item,i)=>item.setAttribute('aria-pressed',String(i===area.selectedIndex)));
  };
  areas.forEach(([name],i)=>{
    area.add(new Option(name,name));
    const button=document.createElement('button');
    button.type='button';
    button.textContent=String(i+1).padStart(2,'0')+' · '+name;
    button.addEventListener('click',()=>{
      area.selectedIndex=i;
      update();
      area.focus({preventScroll:true});
      form.scrollIntoView({block:'start'});
    });
    document.querySelector('.temas').append(button);
  });
  area.onchange=update;
  update();
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  get('buscar').oninput=event=>{
    const q=normalize(event.target.value);
    let count=0;
    for(const item of document.querySelectorAll('[data-name]')){
      item.hidden=!normalize(item.dataset.name).includes(q);
      if(!item.hidden) count++;
    }
    get('resultado').textContent=count?'Páginas disponibles · '+count:'Sin página propia todavía. Puedes seleccionar cualquier municipio en Mi propuesta.';
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const city=get('municipio');
    const draft=['Valle 2027 · Borrador local',city.selectedOptions[0].textContent,area.value,
      'Situación y evidencia',get('problema').value,'Acción y plazo',get('accion').value,'Seguimiento',get('meta').value];
    const link=document.createElement('a');
    link.download='valle-2027-'+city.value+'.txt';
    link.href=URL.createObjectURL(new Blob([draft.join('\n\n')],{type:'text/plain;charset=utf-8'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
})();
