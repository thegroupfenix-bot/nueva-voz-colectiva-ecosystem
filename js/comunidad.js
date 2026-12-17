window.renderCommunity = function({items,networks,full,button,input,el,act,p,version}) {
  full('h4','Muro, equipos y propuestas');
  full('p','No incluyas nombres, datos sensibles ni direcciones. Un moderador revisará tu aporte.');
  const type=input('aporte','Tipo de aporte','select',['Propuesta','Publicación','Equipo','Comentario']);
  const network=input('red','Red comunitaria','select',networks);
  const parent=input('padre','Número de publicación para comentarios','number',[],false);
  const title=input('tema','Tema'), text=input('aporteTexto','Contenido','textarea');
  button('Enviar a moderación',()=>act('proponer',{red:network.value,tipo:type.value,titulo:title.value,detalle:text.value,padre:parent.value}));
  if (p.manage) {
    full('h4','Programar encuesta o reto');
    const kind=input('convocatoria','Convocatoria','select',['Encuesta','Reto']);
    const start=input('inicio','Apertura','date'), end=input('fin','Cierre','date');
    const place=input('territorio','Ámbito de la convocatoria','text',[],false);
    place.value=p.scope;
    const questions=input('preguntas','Una pregunta por línea. Usa Pregunta | Opción A | Opción B','textarea');
    const category=input('clasificacion','Clase de reto','select',['Departamental','Municipal','Barrial','Rural','Temático','Individual','Colectivo']);
    const event=input('jornada','Jornada del reto','select');
    for (const a of p.admin) event.add(new Option(a.title,a.id));
    const goal=input('meta','Meta de horas verificadas','number');
    button('Programar con el tema y contenido anteriores',()=>act('proponer',{
      tipo:kind.value,titulo:title.value,detalle:text.value,inicio:start.value,fin:end.value,
      zona:place.value,preguntas:questions.value,categoria:category.value,actividad:event.value,meta:goal.value
    }));
  }
  for (const item of items) {
    const {id,kind,settings}=item;
    full('h4','#'+id+' · '+kind+' · '+item.title+(item.parent?' en #'+item.parent:''));
    if(item.network) full('p','Red · '+item.network);
    full('p',item.details);
    if (item.moderate) {
      full('p',item.state);
      if (item.state==='pendiente') button('Aprobar #'+id,()=>act('moderar',{id,estado:'visible'}));
      if (item.state!=='retirado') button('Retirar #'+id,()=>act('moderar',{id,estado:'retirado'}));
    }
    if (kind==='Equipo' && item.active && !item.joined)
      button('Unirme al equipo #'+id,()=>act('responder',{id}));
    if (item.joined) full('p','Participación registrada');
    if (kind==='Encuesta' || kind==='Reto') full('p',item.start+' — '+item.end);
    if (kind==='Reto') {
      full('p',settings.categoria+' · Meta de '+settings.meta+' h · '+(item.hours===null?'Sin agregado publicable':item.hours+' h verificadas'));
      if (item.hours!==null) {
        const progress=full('progress');
        progress.max=settings.meta;
        progress.value=item.hours;
        progress.setAttribute('aria-label',item.title);
      }
    }
    if (kind==='Encuesta' && item.active && !item.joined) {
      const choices=settings.questions.map(([title,...options],i)=>{
        const q=input('q'+id+'-'+i,title,'select');
        q.add(new Option('Selecciona',''));
        options.forEach((label,n)=>q.add(new Option(label,n+1)));
        return q;
      });
      const approve=input('si'+id,'Autorizo registrar mi participación y contar mis respuestas de forma agregada.','checkbox');
      button('Responder #'+id,()=>act('responder',{id,version,acepto:approve.checked?'si':'no',
        ...Object.fromEntries(choices.map((q,i)=>['q'+i,q.value]))}));
    }
    if (item.results) {
      const csv=['Pregunta,Opción,Total'];
      for (const r of item.results) {
        const q=settings.questions[r.question];
        full('p',q[0]+' · '+q[r.option]+' · '+r.n);
        const bar=full('meter');
        bar.max=item.count;
        bar.value=r.n;
        bar.setAttribute('aria-label',q[r.option]);
        csv.push([r.question+1,r.option,r.n].join(','));
      }
      const link=full('a','Descargar totales CSV por número de pregunta y opción');
      link.download='consulta-'+id+'.csv';
      link.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv.join('\r\n'));
    }
  }
};
