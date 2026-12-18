window.concursos=({p,program,view,el,catalog})=>{
  const page=view('Concursos'), prizes=p.global?view('Premios'):null;
  const inventory=prizes?el('div','',prizes):null;
  if(inventory)inventory.className='concursos';
  const msg=el('p','',page);msg.setAttribute('role','status');
  const main=el('div','',page);main.className='concursos';
  const options=[];
  for(const [code,dept] of Object.entries(catalog)){
    if(program==='42'&&code!=='76')continue;
    options.push([code,dept.nombre]);
    for(const [key,name] of Object.entries(dept.municipios))options.push([key,dept.nombre+' · '+name]);
  }
  const label=zones=>zones.map(z=>options.find(o=>o[0]===z)?.[1]).join(', ')||'Colombia';
  let version,busy=false;
  async function request(action,values={},file=false){
    const body=new FormData();
    for(const [name,value] of Object.entries({...values,programa:program,accion:'concurso'+action,version}))if(value!==undefined)body.append(name,value);
    const res=await fetch('solicitudes.php',{method:'POST',body,headers:{'X-NVC':'1'},cache:'no-store'});
    if(file&&res.ok)return res;
    const result=await res.json();
    if(!res.ok||result.error)throw Error(result.error||'Solicitud rechazada.');
    return result;
  }
  function btn(parent,title,fn){
    const b=el('button',title,parent);b.type='button';b.className='btn btn-primary';
    b.onclick=async()=>{
      if(busy)return;
      const active=parent.closest('.vista');
      active.insertBefore(msg,active.children[1]);
      busy=b.disabled=true;
      try{await fn();}catch(error){msg.textContent=error.message;msg.scrollIntoView({block:'center'});}
      finally{busy=b.disabled=false;}
    };
  }
  function card(parent,title,expand=false){
    const box=el(expand?'details':'article','',parent);el(expand?'summary':'h4',title,box);return box;
  }
  function file(parent,ref,title){
    if(!ref)return;
    btn(parent,title,async()=>{
      const res=await request('Archivo',{archivo:ref},true);
      const url=URL.createObjectURL(await res.blob());
      if(res.headers.get('content-type')==='image/jpeg'){
        const img=el('img','',parent);img.alt=title;img.src=url;
      }else{
        const a=el('a','Descargar archivo privado',parent);a.download=res.headers.get('content-disposition')?.includes('mp4')?'aporte.mp4':'aporte.txt';a.href=url;a.click();a.remove();
      }
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    });
  }
  function editor(parent,action,submit,base={}){
    const values={};
    const add=(name,title,type='text',choices=[],optional=false)=>{
      const l=el('label',title,parent);
      const node=el(type==='select'?'select':type==='textarea'?'textarea':'input','',l);
      if(node.tagName==='INPUT')node.type=type;
      if(type==='select')for(const v of choices)node.add(Array.isArray(v)?new Option(v[1],v[0]):new Option(v,v));
      if(type==='file')node.accept=action==='Inscribir'?'image/jpeg,image/png,video/mp4,text/plain':'image/jpeg,image/png';
      if(name==='zonas')node.multiple=true;
      if(type==='number'){node.min=0;node.max=100;}
      values[name]={node,optional};return node;
    };
    return [add,()=>btn(parent,submit,async()=>{
      const payload={...base};
      for(const [name,{node,optional}] of Object.entries(values)){
        const val=node.multiple?Array.from(node.selectedOptions,o=>o.value).join('|'):node.type==='file'?node.files[0]:node.type==='checkbox'?(node.checked?'si':''):node.value.trim();
        if(!optional&&!val){node.focus();throw Error('Completa '+node.parentNode.firstChild.textContent);}
        payload[name]=val;
      }
      const response=await request(action,payload);
      if(!response.ok)throw Error('Operación sin confirmar.');
      await load();msg.textContent='Operación registrada.';msg.scrollIntoView({block:'center'});
    })];
  }
  const simple=(box,action,title,base)=>editor(box,action,title,base)[1]();
  function admin(data){
    for(const prize of [true,false]){
      const box=card(prize?inventory:main,prize?'Registrar premio':'Preparar concurso',true);
      const [add,save]=editor(box,prize?'Premio':'Crear',prize?'Añadir al inventario':'Guardar borrador');
      add('titulo','Nombre');add('categoria','Categoría');add('detalle','Descripción','textarea');
      add('mensaje',prize?'Condiciones de adjudicación':'Bases y condiciones','textarea');
      add('inicio',prize?'Disponible desde':'Apertura','date');
      add('zonas',program==='42'?'Municipios · vacío incluye todo el Valle':'Departamentos y municipios · vacío incluye toda Colombia','select',options,true);
      add('archivo','Fotografía JPEG o PNG autorizada (opcional)','file',[],true);
      if(prize){
        add('tipo','Tipo','select',['Físico','Digital']);add('cantidad','Unidades','number').max=99999;
        add('patrocinador','Patrocinador autorizado (opcional)','text',[],true);
      }else{
        add('fin','Cierre','date');add('premio','Premio · se reserva una unidad al publicar','select',data.inventory.filter(a=>a.stock).map(a=>[a.id,a.title]));
        add('requisitos','Requisitos');el('p','Separa las opciones con |. No solicites datos personales, afiliación política ni captación de personas.',box);
        add('categorias','Categorías de participación');add('preguntas','Preguntas opcionales','text',[],true);
        add('jurados','Identificadores de jurados');add('criterios','Criterios de evaluación');
      }
      save();
    }
    const inv=card(inventory,'Inventario · '+data.inventory.length,true);
    for(const item of data.inventory){
      const box=card(inv,item.title);
      el('p',[item.stock+' disponibles',item.start,item.config.tipo,label(item.config.zonas),item.config.categoria,item.config.patrocinador,item.config.descripcion,item.config.condiciones].filter(Boolean).join(' · '),box);
      file(box,item.config.archivo,'Ver premio');
    }
    const log=card(main,'Historial · últimas operaciones',true);
    for(const item of data.history)el('p',[item.created+' UTC',item.action,item.target].join(' · '),log);
  }
  async function load(){
    const data=await request('Lista');version=data.version;
    main.replaceChildren();inventory?.replaceChildren();
    if(!data.policyReady)el('p','Publicación e inscripciones pendientes de habilitación de la política de concursos.',main);
    if(p.global)admin(data);
    if(!data.list.length)el('p','Todavía no hay convocatorias en tu territorio. Consulta las actividades de tu comunidad.',main);
    for(const c of data.list){
      const cfg=c.config,base={concurso:c.id},box=card(main,c.title);
      el('strong',c.phase+' · '+cfg.categoria,box);
      file(box,cfg.archivo,'Ver portada');
      el('p',[label(cfg.zonas),c.start+' — '+c.end,cfg.descripcion].join(' · '),box);
      const terms=card(box,'Bases, requisitos y premio',true);
      for(const text of [cfg.condiciones,cfg.requisitos,cfg.categorias.join(' · '),'Cada jurado valora de 0 a 100 cada criterio. Gana el mayor promedio. Empates por orden de inscripción. Criterios: '+cfg.criterios.join(', '),c.prize.title,c.prize.config.descripcion,c.prize.config.condiciones,c.prize.config.patrocinador])if(text)el('p',text,terms);
      file(terms,c.prize.config.archivo,'Ver premio');
      if(p.global){
        const next=({Borrador:data.policyReady?['Publicado','Archivado']:['Archivado'],'Evaluación':['Finalizado'],Finalizado:['Archivado']})[c.phase]||[];
        for(const estado of next)simple(box,'Estado','Cambiar a '+estado,{...base,estado});
      }else if(!c.judge&&data.policyReady&&c.phase==='Abierto'&&!c.entries.some(e=>e.own)){
        const join=card(box,'Inscribirme',true);
        const [add,send]=editor(join,'Inscribir','Enviar a revisión',base);
        add('categoria','Categoría','select',cfg.categorias);
        cfg.preguntas.forEach((q,i)=>add('r'+i,q));
        add('archivo','Aporte autorizado sin datos privados · JPEG, PNG, MP4 hasta 8 MB o TXT hasta 99 KB','file',[],true);
        const policy=el('a','Consultar política',join);policy.href='politica-datos.html';policy.target='_blank';policy.rel='noopener';
        add('acepto','Acepto las bases y autorizo la evaluación del aporte conforme a la política.','checkbox');
        add('galeria','Autorizo mostrar mi fotografía aprobada en la galería (opcional).','checkbox',[],true);
        send();
      }
      const gallery=card(box,'Participaciones y resultados · '+c.entries.length,true);
      for(const e of c.entries){
        const key={...base,entrada:e.id};
        const entry=card(gallery,(e.own?'Tu inscripción ':'Participación ')+'#'+e.id+' · '+e.data.categoria);
        el('p',[e.status,e.user,e.prize?'Ganador':'',e.average!=null?'Promedio '+Number(e.average).toFixed(2):'',e.delivered?'Entregado':''].filter(Boolean).join(' · '),entry);
        e.data.respuestas?.forEach((v,i)=>el('p',cfg.preguntas[i]+' · '+v,entry));
        file(entry,e.data.archivo,'Consultar aporte autorizado');
        if(p.global&&e.status==='Pendiente')for(const estado of ['Aprobado','Rechazado'])simple(entry,'Moderar',estado,{...key,estado});
        if(c.phase==='Evaluación'&&e.status==='Aprobado'){
          if(c.judge&&e.mine==null){
            const [add,vote]=editor(entry,'Puntuar','Confirmar puntuación',key);
            cfg.criterios.forEach((q,i)=>add('nota'+i,q,'number'));vote();
          }
          if(p.global&&!c.entries.some(a=>a.prize))simple(entry,'Adjudicar','Adjudicar según clasificación',key);
        }
        if(p.global&&e.prize){
          if(e.delivered)file(entry,e.delivered,'Ver evidencia privada');
          else if(c.phase==='Finalizado'){
            const [add,deliver]=editor(entry,'Entregar','Confirmar entrega',key);
            add('archivo','Evidencia autorizada de entrega sin datos sensibles','file');deliver();
          }
        }
      }
    }
  }
  const watch=new MutationObserver(()=>{
    if(page.hidden&&(!prizes||prizes.hidden))return;
    watch.disconnect();
    load().catch(err=>{const target=page.hidden?inventory:main;target.append(msg);msg.textContent=err.message;btn(target,'Reintentar',load);});
  });
  if(prizes)watch.observe(prizes,{attributes:true,attributeFilter:['hidden']});
  watch.observe(page,{attributes:true,attributeFilter:['hidden']});
};
