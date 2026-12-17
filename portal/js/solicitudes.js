(() => {
  const form = document.querySelector('#solicitudes');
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
    if (!res.ok || data.error) throw new Error(data.error || 'Operación rechazada.');
    return data;
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    status.textContent = 'Procesando…';
    try { await fn(); }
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
        catalog = await fetch('divipola.json').then(r=>r.json());
        register();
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
  function register() {
    clear();
    input('nombre','Nombres');
    input('apellidos','Apellidos');
    input('telefono','Teléfono con indicativo, sin espacios','tel').pattern = '[+]?[0-9]{7,15}';
    const dep = input('departamento','Departamento o Exterior','select');
    dep.add(new Option('Selecciona tu territorio',''));
    Object.entries(catalog).sort((a,b)=>a[1].nombre.localeCompare(b[1].nombre,'es'))
      .forEach(([code,d])=>dep.add(new Option(d.nombre,code)));
    dep.add(new Option('Exterior','Exterior'));
    const country = input('pais','País');
    country.value = 'Colombia';
    country.readOnly = true;
    const city = input('municipio','Municipio','select');
    const foreign = input('ciudad','Ciudad o localidad en el exterior');
    dep.onchange = () => {
      const abroad = dep.value === 'Exterior';
      country.readOnly = !abroad;
      country.value = abroad ? '' : 'Colombia';
      foreign.disabled = foreign.parentNode.hidden = !abroad;
      city.disabled = city.parentNode.hidden = abroad;
      city.replaceChildren(new Option('Selecciona municipio',''));
      if (catalog[dep.value]) Object.entries(catalog[dep.value].municipios)
        .forEach(([code,label])=>city.add(new Option(label,code)));
    };
    dep.onchange();
    input('zona','Zona','select',['Urbana','Rural']);
    input('localidad','Barrio, corregimiento o vereda (sin dirección)');
    input('forma','Forma de participación','select',['Voluntariado','Liderazgo','Alianza institucional']);
    input('intereses','Áreas de interés');
    input('disponibilidad','Disponibilidad');
    input('mensaje','Mensaje opcional','textarea',[],false);
    consent();
    button('Completar registro');
    button('Salir',logout);
    step = async values => receipt(await api('alta',{...values,correo:email,municipio:values.ciudad || values.municipio}));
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
  async function panel() {
    const p = await api('panel');
    if (!catalog) catalog = await fetch('divipola.json').then(r=>r.json());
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
      full('h4','Calendario e historial · '+p.events.reduce((n,a)=>n+(a.hours||0),0)+' horas verificadas');
      for (const a of p.events) {
        full('p',a.day+' · '+a.kind+' · '+a.title+(a.joined?' · Inscripción registrada':'')+(a.hours?' · '+a.hours+' h':''));
        if (!a.joined && a.day>=new Date(Date.now()-18000000).toISOString().slice(0,10))
          button('Inscribirme en '+a.title,()=>act('inscribir',{actividad:a.id}));
        if (a.certificate) {
          const proof=full('p','Certificado de participación · '+p.profile.nombre+' '+p.profile.apellidos+' · '+a.title+' · '+a.hours+' h · '+a.certificate);
          const link=full('a','Descargar certificado');
          link.download='certificado-'+a.certificate+'.txt';
          link.href='data:text/plain;charset=utf-8,'+encodeURIComponent(brands[program]+'\n'+proof.textContent+'\n'+a.day);
        }
      }
      share('Oportunidades de voluntariado en '+brands[program]);
      for (const award of p.awards) share(award.kind+': '+award.title);
      if (p.manage) {
        full('h4','Administración · '+p.scope);
        const title=input('titulo','Título'), date=input('fecha','Fecha','date');
        const category=input('categoria','Categoría','select',['Actividad','Formación','Aporte','Coordinación']);
        const zone=input('zona','Ámbito territorial', 'text',[],false);
        zone.value=p.scope;
        button('Crear jornada',()=>act('crear',{titulo:title.value,fecha:date.value,categoria:category.value,zona:zone.value}));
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
      const {items}=await api('comunidad');
      window.renderCommunity({items,full,button,input,el,act,p,version});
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
    try { version=(await api('estado')).version; ready=!!version; }
    finally { start(); }
  });
})();
