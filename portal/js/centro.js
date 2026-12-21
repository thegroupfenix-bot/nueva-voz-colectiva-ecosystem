window.centro=({p,view,api,program,catalog,el})=>{
  const news=view('Noticias'), admin=p.global?view('Contenidos'):null;
  const box=(parent,tag='div',text='')=>el(tag,text,parent);
  const notice=parent=>{const out=box(parent,'p');out.setAttribute('role','status');return out;};
  const btn=(parent,text,fn)=>{
    const b=box(parent,'button',text);
    b.type='button';
    b.onclick=async()=>{
      b.disabled=true;
      try{await fn();}catch(e){alert(e.message);}finally{b.disabled=false;}
    };
    return b;
  };
  const field=(parent,name,type='text',max=120)=>{
    const label=box(parent,'label',name);
    const node=box(label,['textarea','select'].includes(type)?type:'input');
    if(node.tagName==='INPUT')node.type=type;
    if(node.tagName!=='SELECT')node.maxLength=max;
    return node;
  };
  function mount(parent,load){
    const body=box(parent);body.className='cms';
    const watch=new MutationObserver(()=>{
      if(parent.hidden)return;
      watch.disconnect();
      load(body).catch(e=>notice(body).textContent=e.message);
    });
    watch.observe(parent,{attributes:true,attributeFilter:['hidden']});
  }
  async function media(action,fields){
    const data=new FormData();
    for(const [key,value] of Object.entries({accion:action,programa:program,...fields}))data.set(key,value);
    const result=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},cache:'no-store',body:data});
    if(!result.ok)throw Error((await result.json()).error||'No se confirmó la operación.');
    return result;
  }
  function preview(parent,a){
    const slot=box(parent);
    btn(slot,'Ver · '+a.name,async()=>{
      const blob=await (await media('cmsVer',{asset:a.id})).blob();
      if(blob.type!==a.mime)throw Error('No se pudo verificar el formato.');
      const url=URL.createObjectURL(blob);
      const kind={'video/mp4':'video','audio/mpeg':'audio','image/jpeg':'img'}[blob.type];
      if(kind){
        const item=box(slot,kind);item.controls=true;item.alt=a.name;item.src=url;
      }
      const link=box(slot,'a','Descargar '+a.name);link.href=url;link.download=a.name;
      btn(slot,'Cerrar recurso',()=>{URL.revokeObjectURL(url);slot.replaceChildren();preview(slot,a);});
      slot.firstChild.hidden=true;
      const cleanup=new MutationObserver(()=>{
        if(!slot.isConnected){URL.revokeObjectURL(url);cleanup.disconnect();}
      });
      cleanup.observe(document.getElementById('solicitudes'),{childList:true,subtree:true});
    });
  }
  function pages(parent,action,render){
    const term=field(parent,'Buscar por nombre, tipo, carpeta o etiquetas','search',80);
    let offset=0;
    btn(parent,'Buscar',()=>{offset=0;return load();});
    const results=box(parent);
    async function load(){
      const data=await api(action,{buscar:term.value,offset});
      results.replaceChildren();
      render(results,data);
      if(!data.items.length)box(results,'p','Sin resultados. Intenta otra búsqueda o vuelve más tarde.');
      if(offset)btn(results,'Anterior',()=>{offset-=20;return load();});
      if(data.items.length>20)btn(results,'Siguiente',()=>{offset+=20;return load();});
    }
    return load;
  }
  function article(parent,row){
    const card=box(parent,'article');
    box(card,'small',row.kind+' · '+row.updated.slice(0,10));
    box(card,'h4',row.title);
    box(card,'p',row.body);
    row.assets.forEach(a=>preview(card,a));
    return card;
  }
  mount(news,async host=>{
    const refresh=pages(host,'cmsNoticias',(list,data)=>data.items.slice(0,20).forEach(row=>article(list,row)));
    await refresh();
  });
  if(!admin)return;
  mount(admin,async host=>{
    const editor=box(host,'article');
    box(editor,'h4','Nueva publicación');
    box(editor,'p','Las publicaciones informan. Gestiona las inscripciones, votaciones y premios en sus módulos.');
    const title=field(editor,'Título'),kind=field(editor,'Tipo','select'),body=field(editor,'Texto','textarea',5000);
    const tags=field(editor,'Etiquetas','text',160);
    box(editor,'small','La etiqueta exacta mapa-publico autoriza mostrar el texto en el mapa municipal. No incluyas datos privados.');
    const web=program==='42'?field(editor,'Autorizar la publicación del título y texto en Voces del Valle, web pública. Solo noticias verificadas, sin datos personales.','checkbox'):null;
    const source=web?field(editor,'Fuente pública (https)','url',500):null;
    const brands=box(editor);
    const zoneSearch=field(editor,'Buscar destino por nombre o código','search');
    const options=field(editor,'Destinos disponibles','select');options.multiple=true;options.size=6;
    const zones=new Map([['CO','Colombia'],['EXT','Exterior']]);
    for(const [code,d] of Object.entries(catalog)){
      zones.set('D'+code,'Departamento · '+d.nombre);
      for(const [town,name] of Object.entries(d.municipios))zones.set('M'+town,name+' · '+d.nombre);
    }
    const selected=new Set(),files=new Map();
    let post='',revision='';
    function filter(){
      const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      options.replaceChildren();
      for(const [key,label] of zones)if(normalize(key+' '+label).includes(normalize(zoneSearch.value)))options.add(new Option(label,key));
    }
    filter();zoneSearch.oninput=filter;
    const chosen=box(editor);
    function draw(){
      chosen.replaceChildren();
      box(chosen,'small',selected.size+' destinos · pulsa para quitar');
      for(const key of selected)btn(chosen,(zones.get(key)||key)+' ×',()=>{selected.delete(key);draw();});
    }
    btn(editor,'Añadir selección',()=>{for(const o of options.selectedOptions)selected.add(o.value);draw();});
    btn(editor,'Añadir todos los resultados',()=>{for(const o of options.options)selected.add(o.value);draw();});
    btn(editor,'Los 42 municipios',()=>{selected.add('D76');draw();});
    btn(editor,'Limpiar destinos',()=>{selected.clear();draw();});
    box(editor,'small','Los destinos se suman. SOMOS 42 solo alcanza el Valle. Para un sector selecciona un municipio sin añadirlo completo.');
    const area=field(editor,'Sector','select');
    for(const key of ['barrio','corregimiento','vereda'])area.add(new Option(key,key));
    const local=field(editor,'Nombre exacto del sector');
    btn(editor,'Añadir solo sector',()=>{
      if(options.selectedOptions.length!==1||!options.value.startsWith('M')||!local.value.trim())throw Error('Selecciona un municipio e indica el sector.');
      selected.add(options.value.slice(1)+':'+area.value+':'+local.value.trim());draw();
    });
    const attached=box(editor);
    function attachedList(){
      attached.replaceChildren();
      box(attached,'h4','Adjuntos · '+files.size);
      for(const [id,name] of files)btn(attached,name+' ×',()=>{files.delete(id);attachedList();});
    }
    const lib=box(editor,'details');box(lib,'summary','Biblioteca multimedia');
    const folder=field(lib,'Carpeta','text',80),labels=field(lib,'Etiquetas de archivos','text',160);
    const rights=field(lib,'Tengo autorización para estos recursos','checkbox');
    const upload=field(lib,'Elige o arrastra imágenes, MP4, MP3 o PDF estáticos. Hasta 32 MB por archivo y según servidor.','file');
    upload.multiple=true;upload.accept='.jpg,.jpeg,.png,.webp,.mp4,.mp3,.pdf';
    const status=notice(lib);
    lib.ondragover=e=>e.preventDefault();
    lib.ondrop=e=>{e.preventDefault();upload.files=e.dataTransfer.files;};
    btn(lib,'Subir y adjuntar',async()=>{
      if(!rights.checked||!upload.files.length)throw Error('Selecciona archivos y confirma la autorización.');
      try{
        for(const file of upload.files){
          status.textContent='Subiendo '+file.name;
          const result=await media('cmsArchivo',{archivo:file,nombre:file.name,derechos:'si',carpeta:folder.value,etiquetas:labels.value});
          const data=await result.json();
          files.set(String(data.asset),file.name);attachedList();
        }
        upload.value='';rights.checked=false;status.textContent='Archivos adjuntos.';
        await library();
      }catch(err){status.textContent=err.message;}
    });
    const mb=n=>(n/1048576).toFixed(2)+' MB';
    const library=pages(lib,'cmsBiblioteca',(list,{items,storage})=>{
      box(list,'p','Uso: '+mb(storage.bytes)+' · Disponible '+(storage.quota?'según cuota':'en disco, sin cuota confirmada')+': '+(storage.free===null?'sin dato':mb(storage.free)));
      for(const a of items.slice(0,20)){
        const item=box(list,'article');preview(item,a);
        box(item,'p',[a.folder,a.tags,mb(a.bytes)].join(' · '));
        btn(item,'Adjuntar',()=>{files.set(String(a.id),a.name);attachedList();status.textContent='Adjuntado: '+a.name;});
        btn(item,'Aplicar carpeta y etiquetas superiores',async()=>{
          await api('cmsOrganizar',{asset:a.id,carpeta:folder.value,etiquetas:labels.value});await library();
        });
      }
    });
    lib.ontoggle=()=>{if(lib.open)library().catch(e=>status.textContent=e.message);};
    const message=notice(editor);
    function edit(row,copy){
      if(web){web.checked=!copy&&!!row.source;source.value=row.source||'';}
      post=copy?'':row.id;revision=row.revision||'';
      title.value=row.title;body.value=row.body;tags.value=row.tags;kind.value=row.kind;
      for(const b of brands.querySelectorAll('input'))b.checked=row.dest.some(d=>d.brand===b.value);
      selected.clear();files.clear();
      row.dest.forEach(d=>selected.add(d.zone));
      row.assets.forEach(a=>files.set(String(a.id),a.name));
      draw();attachedList();title.focus();
      editor.firstChild.textContent=copy?'Nueva publicación':'Editar #'+post;
      message.textContent='';
    }
    for(const live of ['0','1'])btn(editor,live==='1'?'Publicar':'Guardar como borrador y retirar de Noticias',async()=>{
      const programs=Array.from(brands.querySelectorAll('input:checked'),n=>n.value);
      if(!title.value.trim()||!body.value.trim()||!programs.length||!selected.size)throw Error('Faltan título, texto, programa o destino.');
      const datos=JSON.stringify({programs,zones:[...selected],assets:[...files.keys()]});
      const data=await api('cmsGuardar',{web42:web?.checked?'si':'no',fuente:source?.value.trim()||'',post,revision,titulo:title.value,tipo:kind.value,detalle:body.value,etiquetas:tags.value,publicar:live,datos});
      post=data.post;revision=Number(revision)+1;
      editor.firstChild.textContent='Editar #'+post;
      message.textContent=live==='1'?'Publicado. Actualiza Noticias con Buscar.':'Borrador guardado.';
      await listPosts();
    });
    btn(editor,'Nuevo contenido',()=>edit({title:'',body:'',tags:'',kind:kind.options[0].value,dest:[],assets:[]},true));
    const listPosts=pages(host,'cmsLista',(list,{programs,kinds,items})=>{
      if(!kind.options.length){
        for(const k of kinds)kind.add(new Option(k,k));
        for(const b of programs)field(brands,b.name,'checkbox').value=b.id;
      }
      for(const row of items.slice(0,20)){
        const card=article(list,row);
        box(card,'p',row.live?'Publicado':'Borrador');
        btn(card,'Editar',()=>edit(row,false));btn(card,'Duplicar',()=>edit(row,true));
      }
    });
    await listPosts();
  });
};
