(() => {
  const form = document.querySelector('#solicitudes');
  const fallback=document.getElementById('canal-publico');
  const contact = form.dataset.kind === 'contacto';
  const status = form.querySelector('[role=status]');
  status.style.gridColumn = '1/-1';
  status.textContent = 'Consultando disponibilidad…';
  const el = (tag, text = '', parent = form) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const full = (tag, text = '') => {
    const node = el(tag, text);
    node.style.gridColumn = '1/-1';
    node.style.minWidth = '0';
    node.style.overflowWrap = 'anywhere';
    return node;
  };
  function input(name, label, type = 'text', options = [], required = true) {
    const group = el('div');
    group.style.minWidth = '0';
    const title = el('label', label, group);
    title.htmlFor = name;
    title.className = 'field-label';
    const node = el(['select','textarea'].includes(type) ? type : 'input', '', group);
    node.id = node.name = name;
    node.className = node.localName;
    if (node.localName === 'input') node.type = type;
    if (type === 'checkbox') {
      group.className = 'check-row';
      group.prepend(node);
      node.className = 'chk';
      node.value = 'si';
    }
    if (type === 'select') options.forEach(v => node.add(new Option(v,v)));
    else node.maxLength = type === 'textarea' ? 2000 : type === 'email' ? 254 : 120;
    node.required = required;
    if (type === 'textarea') group.style.gridColumn = '1/-1';
    return node;
  }
  let busy = false, version, catalog, email, program = 'nvc', step, ready = false;
  async function api(accion, values = {}) {
    const res = await fetch(form.action, {method:'POST', headers:{'X-NVC':'1'},
      body:new URLSearchParams({...values, accion, version, programa:program}), cache:'no-store'});
    const data = await res.json();
    if (!res.ok || data.error) throw Object.assign(new Error(data.error || 'Operación rechazada.'),{status:res.status});
    return data;
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    status.textContent = 'Procesando…';
    try { await fn(); if(status.textContent==='Procesando…') status.textContent=''; }
    catch (err) { status.textContent = err instanceof TypeError || err instanceof SyntaxError ?
      'Sin confirmación del servidor. Comprueba la conexión antes de reintentar.' : err.message; }
    finally { busy = false; form.append(status); }
  }
  function button(label, fn) {
    const b = full('button',label);
    b.className = 'btn btn-primary btn-lg';
    b.type = fn ? 'button' : 'submit';
    if (fn) b.onclick = () => run(fn);
    return b;
  }
  function clear() {
    form.replaceChildren(status);
    status.textContent = '';
    step = null;
  }
  function consent() {
    input('adulto','Confirmo que soy mayor de edad','checkbox');
    const check = input('consentimiento',contact ?
      'Autorizo a Nueva Voz Colectiva a tratar mis datos para responder esta solicitud.' :
      'Autorizo a Nueva Voz Colectiva a verificar mi correo y gestionar mi cuenta y participación.', 'checkbox');
    if (ready) {
      const link = el('a',' Política de tratamiento de datos',check.parentNode);
      link.href = 'politica-datos.html';
      link.target = '_blank';
      link.rel = 'noopener';
    }
    const trap = input('website','Dejar vacío','text',[],false);
    trap.autocomplete = 'off';
    trap.parentNode.hidden = true;
  }
  function start() {
    clear();
    if (contact) input('nombre','Nombre');
    else full('p','Registro, acceso y recuperación de cuenta mediante un código enviado a tu correo.');
    input('correo','Correo electrónico','email').autocomplete = 'email';
    if (contact) {
      input('asunto','Asunto','select',['Consulta general','Prensa','Cooperación','Programas']);
      input('mensaje','Mensaje','textarea');
    }
    consent();
    button(contact ? 'Enviar mensaje' : 'Recibir código').disabled = !ready;
    if (!ready) status.textContent = 'Servicio pendiente de habilitación. No se enviarán datos.';
    step = async values => {
      if (!ready) return;
      if (contact) return receipt(await api('contacto',values));
      if (!(await api('codigo',values)).sent) throw new Error('Envío sin confirmar.');
      email = values.correo;
      clear();
      input('codigo','Código de ocho cifras','text').autocomplete = 'one-time-code';
      button('Verificar correo');
      button('Volver o solicitar otro código',start);
      step = async code => {
        const result = await api('verificar',{...code,correo:email});
        if (!result.verified) throw new Error('Correo sin verificar.');
        if (result.exists) return panel();
        await loadRegistration();
      };
    };
  }
  function receipt(data) {
    if (!data.received) throw new Error('Recepción sin confirmar.');
    clear();
    full('p','Solicitud registrada con referencia '+data.received+(data.notified ? '.' : '. Aviso institucional pendiente.'));
    if (!contact) button('Mi cuenta',panel);
    else button('Nueva consulta',start);
  }
  async function loadRegistration() {
    clear();
    status.textContent='Cargando municipios…';
    try {
      const response=await fetch('divipola.json',{cache:'no-cache'});
      if (!response.ok) throw new Error();
      catalog=await response.json();
      if (Object.keys(catalog).length!==33 || Object.keys(catalog['76'].municipios).length!==42) throw new Error();
    } catch {
      try { catalog=(await api('territorios')).catalog; }
      catch {
        button('Reintentar carga de municipios',loadRegistration);
        button('Salir',logout);
        throw new Error('No se pudo cargar el catálogo territorial. Tu correo ya está verificado.');
      }
    }
    register();
  }
  function register() {
    clear();
    input('nombre','Nombres');
    input('apellidos','Apellidos');
    const verified=input('correo','Correo verificado','email');
    verified.value=email;
    verified.readOnly=true;
    for(const [key,label] of [['telefono','Teléfono'],['whatsapp','WhatsApp opcional']]){
      const number=input(key,label+' con indicativo','tel',[],key==='telefono');
      number.pattern='[+]?[0-9]{7,15}';
      number.title='De 7 a 15 dígitos sin espacios, con + opcional';
      number.autocomplete=key==='telefono'?'tel':'off';
    }
    const location=input('residencia','País de residencia','select',['Colombia','Exterior']);
    const country=input('pais','País fuera de Colombia');
    country.autocomplete='country-name';
    const dep=input('departamento','Departamento','select');
    dep.add(new Option('Selecciona tu departamento',''));
    Object.entries(catalog).sort((a,b)=>a[1].nombre.localeCompare(b[1].nombre,'es'))
      .forEach(([code,d])=>dep.add(new Option(d.nombre,code)));
    const region=input('region','Estado, provincia o región','text',[],false);
    const city=input('municipio','Municipio','select');
    const foreign=input('ciudad','Ciudad o municipio en el exterior');
    function show(node,visible){
      node.disabled=node.parentNode.hidden=!visible;
    }
    location.onchange=()=>{
      const abroad=location.value==='Exterior';
      for(const n of [country,region,foreign]) show(n,abroad);
      for(const n of [dep,city]) show(n,!abroad);
    };
    dep.onchange=()=>{
      city.replaceChildren(new Option('Selecciona municipio',''));
      const list=Object.entries(catalog[dep.value]?.municipios || {});
      list.sort((a,b)=>a[1].localeCompare(b[1],'es')).forEach(([code,label])=>city.add(new Option(label,code)));
      if(list.length===1) city.selectedIndex=1;
    };
    location.onchange();
    dep.onchange();
    input('zona','Zona','select',['Urbana','Rural']);
    full('p','Escribe al menos un barrio, corregimiento o vereda. No incluyas tu dirección.');
    const areas=['barrio','corregimiento','vereda'].map(k=>input(k,k[0].toUpperCase()+k.slice(1),'text',[],false));
    input('forma','Forma de participación','select',['Voluntariado','Liderazgo','Alianza institucional']);
    input('intereses','Áreas de interés');
    input('disponibilidad','Disponibilidad');
    input('mensaje','Motivación personal opcional','textarea',[],false);
    consent();
    input('comunicaciones','Autorizo recibir comunicaciones promocionales por correo (opcional)','checkbox',[],false);
    button('Completar registro');
    button('Salir',logout);
    const submitRegistration=async values=>{
      if(!areas.some(n=>n.value.trim())){
        areas[0].focus();
        throw new Error('Indica un barrio, corregimiento o vereda.');
      }
      const abroad=values.residencia==='Exterior';
      try {
        receipt(await api('alta',{...values,correo:email,pais:abroad?values.pais:'Colombia',
          departamento:abroad?'Exterior':values.departamento,municipio:abroad?values.ciudad:values.municipio}));
      } catch(err) {
        if(err.status!==401) throw err;
        if (form.querySelector('[data-renew]')) throw err;
        const send=button('Recibir otro código sin borrar los datos',async()=>{
          if(!(await api('codigo',{correo:email,adulto:'si',consentimiento:'si'})).sent) throw new Error('Envío sin confirmar.');
          send.remove();
          const code=input('codigo','Nuevo código de verificación');
          code.autocomplete='one-time-code';
          code.focus();
          step=async data=>{
            const verified=await api('verificar',{correo:email,codigo:data.codigo});
            if(verified.exists) return panel();
            code.parentNode.remove();
            step=submitRegistration;
            await submitRegistration(data);
          };
          status.textContent='Introduce el nuevo código y pulsa Completar registro.';
        });
        send.dataset.renew='true';
        throw new Error('Tu sesión venció. Solicita otro código aquí mismo.');
      }
    };
    step=submitRegistration;
  }
  async function logout() {
    await api('salir');
    email = null;
    start();
  }
  const brands = {nvc:'Nueva Voz Colectiva','42':'Somos 42, Un Solo Corazón'};
  function share(text) {
    button('Compartir '+text,async ()=>{
      const url = 'https://corporacionnuevavozcolectiva.org/participa.html';
      if (navigator.share) await navigator.share({text,url});
      else { await navigator.clipboard.writeText(text+' '+url); status.textContent='Enlace copiado.'; }
    });
  }
  function credential(token,label){
    const url=new URL('verificar.html',location.href);
    url.hash=token;
    const details=full('details');
    el('summary',label,details);
    const qr=qrcode(0,'M');
    qr.addData(url.href);
    qr.make();
    const image=el('img','',details);
    image.alt=label;
    image.src=qr.createDataURL(4,16);
    image.style.maxWidth='100%';
    el('a','Verificar folio',details).href=url.href;
    return url.href;
  }
  async function panel() {
    const p = await api('panel');
    if (!catalog) catalog = (await api('territorios')).catalog;
    clear();
    full('h3','Carné digital · '+p.profile.nombre+' '+p.profile.apellidos);
    full('p',p.id+' · '+p.role+' · '+email);
    full('p',[p.profile.pais,catalog[p.profile.departamento]?.municipios[p.profile.municipio] || p.profile.municipio,p.profile.intereses,p.profile.disponibilidad].join(' · '));
    button('Salir',logout);
    for (const [key,label] of Object.entries(brands)) button(label,async ()=>{program=key;await panel();});
    full('h3',brands[program]);
    const act = async (action,values) => {
      const result = await api(action,values);
      if (!result.ok && !result.received) throw new Error('Sin confirmación.');
      await panel();
      status.textContent='Operación registrada.';
    };
    if (!p.member) {
      const consentBox = input('programConsent','Autorizo usar mi perfil para participar en '+brands[program],'checkbox');
      button('Confirmar participación',()=>{
        if (!consentBox.reportValidity()) { status.textContent='Se requiere autorización.'; return; }
        return act('autorizar',{acepto:'si'});
      });
    }
    else {
      for(const [aviso,text] of Object.entries(p.notifications)){
        full('p',text);
        button('Marcar como leído',()=>act('leido',{aviso}));
      }
      credential(p.pass,'Mostrar QR de mi carné');
      button('Invalidar mi QR y generar otro',()=>act('renovar',{}));
      if(p.progress.length) full('h4','Tus próximas metas');
      for(const goal of p.progress){
        full('p',goal.title+' · '+goal.current+' de '+goal.minimum+' · '+goal.metric);
        const bar=full('progress');
        bar.max=goal.minimum;bar.value=goal.current;
        bar.setAttribute('aria-label',goal.title);
      }
      full('h4','Calendario e historial · '+p.events.reduce((n,a)=>n+(a.hours||0),0)+' horas verificadas');
      const filterDay=input('diaAgenda','Filtrar por fecha','date',[],false);
      const filterKind=input('tipoAgenda','Mostrar','select',['Todo','Formación','Mis inscripciones','Certificados']);
      const matches=full('p');
      matches.setAttribute('role','status');
      const rows=[];
      for (const a of p.events) {
        const first=form.childElementCount;
        full('p',a.day+' · '+a.kind+' · '+a.title+(a.joined?' · Inscripción registrada':'')+(a.hours?' · '+a.hours+' h':''));
        if(a.mode) full('p',a.mode+' · Cupos disponibles: '+a.remaining);
        if(a.material){
          const lesson=full('details');
          el('summary',a.kind==='Formación'?'Academia · '+a.title:'Información del encuentro',lesson);
          el('p',a.material,lesson);
          if(a.kind==='Formación' && !a.read) button('Marcar lectura completada',()=>act('estudiar',{actividad:a.id}));
          if(a.read) full('p','Lectura completada. La acreditación requiere validación.');
        }
        if (!a.joined && a.remaining!==0 && a.day>=new Date(Date.now()-18000000).toISOString().slice(0,10))
          button('Inscribirme en '+a.title,()=>act('inscribir',{actividad:a.id}));
        if (a.certificate) {
          const proof=full('p','Certificado de participación · '+p.profile.nombre+' '+p.profile.apellidos+' · '+a.title+' · '+a.hours+' h · '+a.certificate);
          const validation=credential(a.certificate,'Verificar certificado por QR');
          const link=full('a','Descargar certificado');
          link.download='certificado-'+a.certificate+'.txt';
          link.href='data:text/plain;charset=utf-8,'+encodeURIComponent(brands[program]+'\n'+proof.textContent+'\n'+a.day+'\n'+validation);
        }
        rows.push({a,nodes:Array.from(form.children).slice(first)});
      }
      function filterCalendar(){
        let count=0;
        for(const {a,nodes} of rows){
          const visible=(!filterDay.value || a.day===filterDay.value) &&
            [true,a.kind==='Formación',!!a.joined,!!a.certificate][filterKind.selectedIndex];
          for(const node of nodes) node.style.display=visible?'':'none';
          if(visible) count++;
        }
        matches.textContent=count?'Jornadas encontradas: '+count:'Sin jornadas para esta selección.';
      }
      filterDay.onchange=filterKind.onchange=filterCalendar;
      filterCalendar();
      share('Oportunidades de voluntariado en '+brands[program]);
      for (const award of p.awards) share(award.kind+': '+award.title);
      if (p.manage) {
        full('h4','Administración · '+p.scope);
        const title=input('titulo','Título'), date=input('fecha','Fecha','date');
        const category=input('categoria','Categoría','select',['Actividad','Formación','Aporte','Coordinación']);
        const zone=input('zona','Ámbito territorial', 'text',[],false);
        zone.value=p.scope;
        const mode=input('modalidad','Modalidad','select',['Presencial','Virtual','Mixta']);
        const capacity=input('cupo','Cupos disponibles','number');
        capacity.min=1;
        const lesson=input('material','Contenido de formación o instrucciones del encuentro','textarea',[],false);
        lesson.maxLength=1800;
        button('Crear jornada',()=>{if(capacity.reportValidity()) return act('crear',{modalidad:mode.value,cupo:capacity.value,material:lesson.value,titulo:title.value,fecha:date.value,categoria:category.value,zona:zone.value});});
        if (p.global) {
          const kind=input('clase','Distinción','select',['Medalla','Nivel','Reconocimiento']);
          const metric=input('metrica','Criterio','select',['Horas','Jornadas','Formación','Aporte','Coordinación']);
          const min=input('minimo','Mínimo','number');
          button('Crear regla con el título indicado',()=>act('regla',{titulo:title.value,metrica:metric.value,clase:kind.value,minimo:min.value}));
        }
        for (const a of p.admin) {
          full('h4',a.title+' · '+a.participants.length+' inscripciones · '+a.participants.reduce((n,t)=>n+(t.hours||0),0)+' h');
          for (const t of a.participants) {
            const ref={actividad:a.id,voluntario:t.user};
            if (!t.hours) {
              const hours=input('h'+a.id+t.user,'Horas de '+t.user,'number');
              button('Validar '+t.user,()=>act('validar',{...ref,horas:hours.value}));
            } else if (!t.certificate && p.role!=='Gestor de actividades') button('Certificar '+t.user,()=>act('certificar',ref));
          }
        }
      }
      if (p.role==='Superadministrador') {
        const overview=await api('gestion');
        full('h4','Administración central · permisos comunes a ambos programas');
        full('h4','Automatizaciones · '+brands[program]);
        for(const id of ['recordatorios','certificados','reconocimientos']){
          const estado=overview.tasks[id]?'pausar':'activar';
          button(estado+' '+id,()=>act('automatizar',{id,estado}));
        }
        for(const [state,count] of Object.entries(overview.queue)) full('p',state+' · '+count);
        const person=input('persona','Cuenta','select');
        for(const row of overview.roles) person.add(new Option(row.id+' · '+row.role,row.id));
        const role=input('permiso','Rol','select',['Voluntario','Coordinador departamental','Coordinador municipal','Coordinador comunitario','Gestor de actividades','Administrador institucional']);
        const area=input('ambito','Ámbito del rol','text',[],false);
        button('Asignar rol',()=>act('asignar',{id:person.value,rol:role.value,zona:area.value}));
        for(const r of overview.requests){
          full('p',r.kind+' #'+r.id+' · '+r.detail+' · '+r.status);
          if(r.status!=='Atendida') button('Actualizar trámite #'+r.id,()=>act('tramitar',{id:r.id,estado:r.status==='Pendiente'?'En trámite':'Atendida'}));
        }
        for(const section of ['audit','mail','consent']){
          const details=full('details');
          el('summary',({audit:'Auditoría',mail:'Correo',consent:'Decisiones de consentimiento'})[section],details);
          for(const row of overview[section]) el('p',Object.values(row).join(' · '),details);
        }
        const ref=input('rebote','Referencia de devolución confirmada','text',[],false);
        button('Registrar rebote',()=>act('rebote',{id:ref.value}));
      }
      const {items,networks}=await api('comunidad');
      window.renderCommunity({items,networks,full,button,input,el,act,p,version});
    }
    full('h4','Privacidad y solicitudes');
    const policyLink = full('a','Política de tratamiento de datos');
    policyLink.href='politica-datos.html';
    policyLink.target='_blank';
    for(const [purpose,label] of Object.entries({promociones:'Comunicaciones promocionales',encuestas:'Invitaciones a encuestas'})){
      const enabled = p.preferences[purpose]===1;
      button((enabled?'Revocar permiso para ':'Autorizar ')+label,()=>act('preferencia',{finalidad:purpose,acepto:enabled?'no':'si'}));
    }
    button(p.privacy==='privado'?'Aceptar avisos de jornadas':'Desactivar avisos',()=>act('privacidad',{visibilidad:p.privacy==='privado'?'avisos de jornadas':'privado'}));
    const type=input('tipo','Solicitud','select',['Rectificación','Supresión','Consulta','Revocación']);
    const detail=input('detalle','Detalle','textarea');
    button('Registrar solicitud',()=>act('solicitud',{tipo:type.value,detalle:detail.value}));
    p.requests.forEach(r=>full('p',r.kind+' #'+r.id+' · '+r.status));
  }
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if (step) run(()=>step(Object.fromEntries(new FormData(form))));
  });
  window.addEventListener('pagehide',()=>{form.reset();clear();});
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
  run(async ()=>{
    version=(await api('estado')).version;
    if(!/^[a-f0-9]{64}$/.test(version)) throw new Error('Servicio temporalmente no disponible.');
    ready=true;
    start();
    form.hidden=false;
    form.style.removeProperty('display');
    if(fallback) fallback.style.display='none';
  });
})();
