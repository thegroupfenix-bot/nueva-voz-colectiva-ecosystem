window.renderCommunity = function({items,networks,full,button,input,el,act,p,version,go,api,openView,pending=[]}) {
  const wall=full('div');
  wall.className='muro';
  if (!document.getElementById('muro-css')) {
    const link=el('link','',document.head);
    link.id='muro-css';link.rel='stylesheet';link.href='css/muro.css';
  }
  const composer=el('article','',wall);
  el('h4','Te escuchamos. ¿Qué cambiarías en tu comunidad?',composer);
  const activity=button('Consultar actividades',()=>openView('Actividades'));
  const guide=full('p','No incluyas nombres, datos sensibles ni direcciones. Cuenta qué hace falta, a quién ayudaría y cómo podrías participar. El equipo revisará tu aporte antes de compartirlo.');
  const type=input('aporte','Tipo de aporte','select',['Propuesta','Publicación','Equipo']);
  const network=input('red','Red comunitaria','select',networks);

  const title=input('tema','Tema'), text=input('aporteTexto','Contenido','textarea');
  composer.append(guide,type.parentElement,network.parentElement,title.parentElement,text.parentElement);
  const file=el('input','',el('label','Foto opcional · JPEG o PNG de hasta 5 MB',composer));
  file.type='file';file.accept='image/png,image/jpeg';
  const photoOk=input('permisoMuro','Tengo autorización para compartir esta foto con mi red. No contiene menores ni datos sensibles.','checkbox',[],false);
  photoOk.parentElement.hidden=true;
  file.onchange=()=>{photoOk.checked=false;photoOk.parentElement.hidden=!file.files.length;};
  composer.append(photoOk.parentElement);
  composer.append(button('Enviar a moderación',async()=>{
    const payload={red:network.value,tipo:type.value,titulo:title.value,detalle:text.value};
    const image=file.files[0];
    if(image){
      if(!photoOk.checked) throw Error('Confirma los permisos de la foto.');
      if(image.size>5242880 || !['image/png','image/jpeg'].includes(image.type)) throw Error('Revisa el formato y tamaño.');
      const bitmap=await createImageBitmap(image);
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      for(const quality of [.82,.66,.45]){
        payload.imagen=canvas.toDataURL('image/jpeg',quality).split(',')[1];
        if(payload.imagen.length<=340000) break;
      }
      if(payload.imagen.length>340000) throw Error('Elige una imagen más pequeña.');
      Object.assign(payload,{version,acepto:'si'});
    }
    return act('proponer',payload);
  }),activity);
  for(const entry of pending) el('p',entry.title+' · '+entry.state,wall);
  const posts=items.filter(i=>!['Encuesta','Reto'].includes(i.kind));
  if(!posts.length) el('p','Aún no hay publicaciones. Comparte una idea para tu comunidad.',wall);
  const cards=new Map();
  for(const post of posts){
    const {id,kind,title,details,state,moderate,network}=post;
    const card=el('article','',wall);
    cards.set(id,card);
    el('small',[kind,network,state].filter(Boolean).join(' · '),card);
    el('h4',title,card);
    el('p',details,card);
    const add=(label,fn)=>{const b=button(label,fn);card.append(b);return b;};
    if(post.media){
      const show=add('Ver foto',async()=>{
        const {jpeg}=await api('responder',{id,muro:'foto'});
        const img=el('img','',card);
        img.alt=title;img.src='data:image/jpeg;base64,'+jpeg;
        show.replaceWith(img);
      });
    }
    if(moderate){
      if(post.flags?.length) el('p','Reportes: '+post.flags.join(', '),card);
      if(state==='pendiente'||post.flags?.length) add(state==='pendiente'?'Aprobar':'Conservar y cerrar reportes',()=>act('moderar',{id,estado:'visible'}));
      if(state!=='retirado') add('Retirar',()=>act('moderar',{id,estado:'retirado'}));
    }
    if(!post.active) continue;
    if(kind==='Equipo'){
      if(post.joined) el('p','Participación registrada',card);
      else add('Unirme al equipo',()=>act('responder',{id}));
    }
    add('Me gusta · '+post.likes,()=>act('responder',{id,muro:'reaccion',valor:post.liked?'no':'si'})).setAttribute('aria-pressed',String(post.liked));
    if(kind!=='Comentario' && network){
      const reply=el('details','',card);
      el('summary','Comentar',reply);
      const msg=el('textarea','',el('label','Tu comentario',reply));
      msg.maxLength=1000;msg.className='textarea';
      reply.append(button('Enviar comentario a moderación',()=>act('proponer',{tipo:'Comentario',titulo:'Comentario',detalle:msg.value,padre:id,red:network})));
    }
    if(post.flagged) el('p','Reporte recibido',card);
    else if(!post.mine){
      const report=el('details','',card);
      el('summary','Reportar contenido',report);
      const reason=el('select','',el('label','Motivo',report));
      reason.className='select';
      for(const r of ['Privacidad','Abuso','Spam','Otro']) reason.add(new Option(r,r));
      report.append(button('Enviar reporte',()=>act('responder',{id,muro:'reporte',motivo:reason.value})));
    }
  }
  for(const post of posts) if(post.parent && cards.has(post.parent)) cards.get(post.parent).append(cards.get(post.id));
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
    if(kind!=='Reto' && kind!=='Encuesta') continue;
    go(kind);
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
