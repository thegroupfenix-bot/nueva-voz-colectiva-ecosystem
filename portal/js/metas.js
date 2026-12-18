window.renderMetas=({p,program,home,missions,el,view,button,act,openView,input,full})=>{
  const data=p.goals;
  if(!data)return;
  const levels=['Primer paso','Corazón activo','Manos solidarias','Embajador local','Ejemplo comunitario','Orgullo del Valle'];
  const index=Math.min(5,Math.floor(data.points/100));
  const level=el('div','',home);
  level.className='meta-nivel';
  el('strong',levels[index]+' · '+data.points+' puntos',level);
  if(index<5){
    const bar=el('progress','',level);
    bar.max=100;bar.value=data.points%100;
    bar.setAttribute('aria-label','Progreso al siguiente nivel');
    el('p',(100-bar.value)+' puntos para '+levels[index+1],level);
  }
  level.append(button('Explorar misiones',()=>openView('Misiones')));
  if(data.won.length){
    const celebration=el('p','¡Lo lograste! '+data.won.join(' · '),level);
    celebration.className='meta-fiesta';
    celebration.setAttribute('role','status');
  }
  const trophy=home.parentElement.querySelector('[data-view="Reconocimientos"]');
  const notices=home.parentElement.querySelector('[data-view="Notificaciones"]');
  if(data.news.length){
    if(!Object.keys(p.notifications).length) notices.querySelector('p')?.remove();
    for(const n of data.news){
      const card=el('article','',notices);
      el('p',n.body,card);
      card.append(button('Marcar aviso como leído',()=>act('verAviso',{aviso:n.id})));
    }
    level.append(button('Avisos de coordinación · '+data.news.length,()=>openView('Notificaciones')));
  }
  const intro=el('details','',missions);
  el('summary','Conoce tu programa',intro);
  el('p',program==='42'?'SOMOS 42 reúne a los municipios del Valle del Cauca. En RUTA 42 encontrarás misiones de cultura, formación y participación territorial.':'Nueva Voz Colectiva reúne voluntariado social, formación y propuestas comunitarias. Consulta Actividades y aporta ideas en Mi comunidad.',intro);
  if(!data.orientation)intro.append(button('He leído la presentación',()=>act('introduccion',{})));
  else el('p','Presentación leída',intro);
  const symbols=['✦','▤','◆','★','✎','◷','♫','❋'];
  function badge(g,parent){
    const tile=el('article','',parent);
    tile.className='meta-ficha';
    const mark=el('span',g?symbols[data.metrics.indexOf(g.metric)]:'✓',tile);
    mark.setAttribute('aria-hidden','true');
    if(!g){el('strong','Perfil completado · Sin puntos',tile);return;}
    el('strong',g.title+' · '+g.points+' puntos',tile);
    el('p',g.created?'Medalla obtenida':g.metric+' · '+g.current+' de '+g.target,tile);
    if(!g.created){
      const bar=el('progress','',tile);bar.max=g.target;bar.value=g.current;bar.setAttribute('aria-label',g.title);
      el('p',g.start+' — '+g.end,tile);
      const next=({Lecturas:'Academia','Formación':'Academia',Propuestas:'Mi comunidad'})[g.metric]||'Actividades';
      if(g.metric!=='Programas')tile.append(button(next,()=>openView(next)));
    }
  }
  el('h4','Vitrina de misiones',trophy);
  if(p.profile.intereses&&p.profile.disponibilidad)badge(null,trophy);
  for(const goal of data.items){
    if(goal.created||goal.available)badge(goal,trophy);
    if(!goal.created&&goal.available)badge(goal,missions);
  }
  if(!p.global)return;
  view('Gestionar metas');
  full('p','Las jornadas cuentan dentro del periodo elegido. Las lecturas, presentaciones y propuestas aprobadas cuentan el historial del programa. Las medallas se asignan al entrar durante la vigencia. Cada 100 puntos se avanza un nivel.');
  full('p','No ofrezcas puntos por afiliaciones, votos, entregar datos personales ni captar participantes.');
  const title=input('tituloMeta','Nombre de la misión');
  const criterion=input('criterioMeta','Acción comprobable','select',data.metrics);
  const target=input('cantidadMeta','Cantidad requerida','number');
  target.value=1;
  const points=input('valorMeta','Puntos','number');points.value=25;
  const start=input('desdeMeta','Desde','date'),end=input('hastaMeta','Hasta','date');
  const event=input('actividadMeta','Jornada de cultura o ambiente','select');
  for(const a of p.admin)event.add(new Option(a.title,a.id));
  criterion.onchange=()=>{event.parentElement.hidden=!['Cultura','Ambiente'].includes(criterion.value);};
  criterion.onchange();
  button('Crear misión',()=>act('mision',{titulo:title.value,criterio:criterion.value,meta:target.value,puntos:points.value,inicio:start.value,fin:end.value,actividad:event.value}));
  for(const g of data.items)button((g.enabled?'Pausar ':'Reactivar ')+g.title,()=>act('pausarMeta',{meta:g.id}));
  const notice=input('avisoPrograma','Aviso interno a todo el programa','textarea');
  notice.maxLength=500;
  button('Publicar aviso interno',()=>act('avisoInterno',{detalle:notice.value}));
};
