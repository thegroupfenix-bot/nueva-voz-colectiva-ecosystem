(() => {
  const form = document.querySelector('#solicitudes');
  const fallback=document.getElementById('canal-publico');
  const soy42 = form.hasAttribute('data-soy42');
  const adminEntry = form.hasAttribute('data-admin');
  const contact = form.dataset.kind === 'contacto';
  const status = form.querySelector('[role=status]');
  status.style.gridColumn = '1/-1';
  status.textContent = 'Consultando disponibilidad…';
  let container = form, currentView = "Inicio";
  const el = (tag, text = '', parent = container) => {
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
    finally {
      busy = false;
      if(navigate) form.prepend(status);
      else form.append(status);
      if(status.textContent && status.getBoundingClientRect().top>innerHeight-100)
        status.scrollIntoView({block:'center'});
    }
  }
  function button(label, fn) {
    const b = full('button',label);
    b.className = 'btn btn-primary btn-lg';
    b.type = fn ? 'button' : 'submit';
    if (fn) b.onclick = () => run(fn);
    return b;
  }
  function clear() {
    container = form;
    form.replaceChildren(status);
    delete form.dataset.space;
    navigate=null;
    if (!contact) form.closest('#voluntariado').dataset.mode = 'entrada';
    status.textContent = '';
    step = null;
  }
  function talentForm(options,record){
    const box=full('details');
    el('summary','Formación, oficios y experiencia (opcional)',box);
    el('p','Saberes autodeclarados, sin acreditación. Puedes agregar varios. No incluyas datos sensibles, documentos ni datos de contacto.',box);
    function field(label,type='input'){
      const group=el('label',label,box);
      const node=el(type,'',group);
      node.className=type;
      node.setAttribute('aria-label',label);
      if(type==='button')node.type='button';
      return node;
    }
    const kind=field('Tipo de perfil','select');
    for(const key of Object.keys(options))kind.add(new Option(key,key));
    const search=field('Buscar en el catálogo');
    const skill=field('Profesión, carrera, tecnología u oficio','select');
    const other=field('Especifica otro saber');
    function refresh(){
      skill.replaceChildren();
      for(const item of options[kind.value])if(item.toLowerCase().includes(search.value.toLowerCase()))skill.add(new Option(item,item));
      skill.add(new Option('Otro',''));
      skill.onchange();
    }
    skill.onchange=()=>other.parentNode.hidden=!!skill.value;
    kind.onchange=()=>{search.value='';other.value='';refresh();};
    search.oninput=refresh;
    refresh();
    other.maxLength=90;
    const list=record?JSON.parse(record.skills):[];
    const add=el('button','Agregar saber',box);add.type='button';add.className='btn btn-secondary';
    const results=el('ul','',box);
    const experience=field('Experiencia opcional');
    experience.maxLength=120;
    experience.value=record?.experience||'';
    function paint(){
      results.replaceChildren();

      list.forEach(({kind,label},i)=>{
        const row=el('li',kind+' · '+label+' ',results);
        const remove=el('button','Quitar',row);remove.type='button';remove.className='btn btn-secondary';
        remove.onclick=()=>{list.splice(i,1);paint();};
      });
    }
    add.onclick=()=>{
      const label=skill.value||other.value.trim();
      if(!label){other.focus();return;}
      if(list.length>=15){status.textContent='Puedes agregar hasta 15 saberes.';return;}
      if(!list.some(x=>x.kind===kind.value&&x.label===label))list.push({kind:kind.value,label,other:!skill.value});
      other.value='';paint();
    };
    paint();
    return ()=>({saberes:JSON.stringify(list),experiencia:experience.value});
  }
  let annex,skillCatalog;
  function commercial(panelData){
    full('h3','Beneficios de la comunidad · Opcional');
    full('p','Elige si quieres recibir ofertas de la Corporación y sus aliados durante 12 meses. Solo la Corporación podrá contactarte. No se comparten tus datos. Puedes retirar el permiso en Configuración y privacidad.');
    const link=full('a','Abrir y leer la política de comunicaciones comerciales');
    link.href='permisos-comerciales.html?v='+annex;
    link.target='_blank';
    link.rel='noopener';
    const options={email:'correo electrónico',sms:'SMS',whatsapp:'WhatsApp',llamadas:'llamadas telefónicas'};
    const fields=Object.entries(options).map(([key,label])=>{
      const box=input('ofertas_'+key,'Acepto recibir ofertas por '+label,'checkbox',[],false);
      box.checked=panelData?.channels?.includes(key)??false;
      if(key==='whatsapp' && panelData && !panelData.profile.whatsapp){
        box.disabled=true;
        box.nextElementSibling.textContent+=' (sin número registrado)';
      }
      return [key,box];
    });
    const selection=()=>({anexo:annex,canales:fields.filter(([,box])=>box.checked).map(([key])=>key).join(',')});
    if(panelData){
      const feedback=full('p');
      feedback.setAttribute('role','status');
      const save=async revoke=>{
        feedback.textContent='';
        const values=selection();
        if(revoke) values.canales='';
        const result=await api('permisosComerciales',values);
        if(!result.ok) throw new Error('No se pudo confirmar tu elección.');
        for(const [key,box] of fields) box.checked=result.channels.includes(key);
        feedback.textContent=result.channels.length?'Preferencias comerciales guardadas.':'No tienes canales comerciales autorizados.';
      };
      button('Acepto y guardo los canales seleccionados',()=>save(false));
      button('Retirar todos los permisos de esta campaña',()=>save(true));
    }
    return selection;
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
  function stage(index){
    if(contact) return;
    const steps=full('ol');
    steps.className='etapas';
    ['Correo','Código','Perfil'].forEach((text,i)=>{
      const li=el('li',(i+1)+' · '+text,steps);
      if(i===index) li.setAttribute('aria-current','step');
    });
  }
  const sessionChanged=active=>window.dispatchEvent(new CustomEvent('nvc-session',{detail:active}));
  function start(login=!contact && location.hash==='#ingreso',saved='') {
    if(adminEntry) login=true;
    clear();
    if (contact) input('nombre','Nombre');
    else {
      currentView='Inicio';program=soy42?'42':'nvc';
      const modes=adminEntry?null:full('div');if(modes) modes.className='modos';
      for(const mode of adminEntry?[]:[true,false]){
        const tab=button(mode?'Iniciar sesión':'Registrarme',()=>{
          history.replaceState(null,'',location.pathname+location.search+(mode?'#ingreso':'#voluntariado'));
          start(mode,form.elements.correo.value);
          form.elements.correo.focus();
        });
        tab.setAttribute('aria-pressed',String(mode===login));
        modes.append(tab);
      }
      if(!login)stage(0);
      full('h2',login?'Entra a tu cuenta':'Únete a la comunidad');
      full('p',login?'Escribe el correo con el que te registraste. Te enviaremos un código de acceso.':'El registro es gratuito. Te enviaremos un código para verificar tu correo.');
    }
    const address=input('correo','Correo electrónico','email');
    address.autocomplete='email';address.value=saved;
    if(contact){
      input('asunto','Asunto','select',['Consulta general','Prensa','Cooperación','Programas']);
      const message=input('mensaje','Mensaje','textarea');
      const params=new URLSearchParams(location.search);
      const topic=params.get('tema'), town=params.get('municipio')||'';
      if(topic==='diseno'||topic==='historia'){
        const label=topic==='diseno'?'Viste tu Valle · Diseño municipal':'SOMOS 42 · Historia local';
        message.placeholder=label;
        const context=full('p',label+(/^[\p{L} .-]{1,60}$/u.test(town)?' · '+town:''));
        message.parentNode.before(context);
        message.dataset.context=context.textContent;
        message.maxLength=1999-context.textContent.length;
      }
    }
    if(!login) consent();
    button(contact?'Enviar mensaje':login?'Recibir código de acceso':soy42?'Quiero ser SOY 42':'Quiero ser voluntario').disabled=!ready;
    if (!ready) status.textContent = 'Servicio pendiente de habilitación. No se enviarán datos.';
    step = async values => {
      if (!ready) return;
      if (contact) {
        const prefix=form.elements.mensaje.dataset.context;
        if(prefix) values.mensaje=prefix+'\n'+values.mensaje;
        return receipt(await api('contacto',values));
      }
      const answer=await api('codigo',login?{...values,modo:'ingreso'}:values);
      if (!(login?answer.requested:answer.sent)) throw new Error('Envío sin confirmar.');
      email = values.correo;
      clear();
      if(!login) stage(1);
      full('h2','Revisa tu correo');
      full('p',adminEntry?'Si la cuenta existe, recibirás un código. Revisa también el correo no deseado.':login?'Si hay una cuenta con ese correo, recibirás el código. Revisa la carpeta de spam o selecciona Registrarme si eres nuevo.':'Enviamos un código a '+email+'. Si no lo ves, revisa la carpeta de spam.');
      const codeField=input('codigo','Código de ocho cifras','text');
      Object.assign(codeField,{autocomplete:'one-time-code',inputMode:'numeric',pattern:'[0-9]{8}',maxLength:8});
      codeField.focus();
      button('Verificar correo');
      button('Volver o solicitar otro código',()=>start(login,email));
      if(login && !adminEntry) button('Registrarme',()=>start(false,email));
      step = async code => {
        const result = await api('verificar',{...code,correo:email});
        if (!result.verified) throw new Error('Correo sin verificar.');
        if(result.renew){
          clear();full('h2','Actualiza tu autorización');
          consent();button('Aceptar y continuar');
          step=async data=>{if((await api('actualizarPolitica',data)).ok) await panel();};
          return;
        }
        if (result.exists) return panel(route().space,route().name);
        if(login) return start(false,email);
        await loadRegistration();
      };
    };
  }
  function receipt(data) {
    if (!data.received) throw new Error('Recepción sin confirmar.');
    clear();
    if(!contact) {
      form.closest('#voluntariado').dataset.mode='bienvenida';
      const welcome=full('h2','¡Ya eres parte de la comunidad!');
      welcome.tabIndex=-1; welcome.focus();
    }
    full('p','Solicitud registrada con referencia '+data.received+(data.notified ? '.' : '. Aviso institucional pendiente.'));
    if (!contact) button('Mi cuenta',()=>panel());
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
    form.closest('#voluntariado').dataset.mode='perfil';
    stage(2);
    full('h2','Completa tu perfil');
    full('h3','01 · Sobre ti');
    input('nombre','Nombres').focus();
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
    full('h3','02 · Tu territorio');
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
    full('h3','03 · Cómo quieres aportar');
    input('forma','Forma de participación','select',['Voluntariado','Liderazgo','Alianza institucional']);
    input('intereses','Áreas de interés');
    input('disponibilidad','Disponibilidad');
    input('mensaje','Motivación personal opcional','textarea',[],false);
    consent();
    if(soy42) input('soy42','Autorizo vincular mi perfil a SOMOS 42 para actividades comunitarias. No implica afiliarme a otros programas ni aceptar publicidad.','checkbox');
    if(!soy42) input('comunicaciones','Autorizo recibir novedades institucionales por correo (opcional)','checkbox',[],false);
    const readTalents=talentForm(skillCatalog);
    const offers=soy42?()=>({}):commercial();
    if(!soy42) full('p','Al completar el registro aceptas únicamente los canales que marques. Puedes continuar sin elegir ninguno.');
    button('Completar registro');
    button('Salir',logout);
    const submitRegistration=async values=>{
      if(!areas.some(n=>n.value.trim())){
        areas[0].focus();
        throw new Error('Indica un barrio, corregimiento o vereda.');
      }
      const abroad=values.residencia==='Exterior';
      try {
        receipt(await api('alta',{...values,...offers(),...readTalents(),correo:email,pais:abroad?values.pais:'Colombia',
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
    sessionChanged(false);
    email = null; navigate=null;
    history.replaceState(null,'',location.pathname+'#voluntariado');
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
    const url=new URL('verificar.html',document.baseURI);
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
  let navigate;
  function decodeURIComponentSafe(value){try{return decodeURIComponent(value||'Inicio');}catch{return 'Inicio';}}
  function route(){
    const [,space,name]=location.hash.split('/');
    return {space:space==='42'||(soy42&&!space)?'42':'nvc',name:decodeURIComponentSafe(name)};
  }
  window.addEventListener('hashchange',()=>{
    if(!contact && ready && !busy && !navigate && location.hash==='#ingreso') start(true);
    if(!contact && ready && !busy && !navigate && location.hash.startsWith('#voluntariado/')) {
      const {space,name}=route();run(()=>panel(space,name));
    }
  });
  window.addEventListener('popstate',()=>{
    if (!navigate || busy) return;
    const {space,name}=route();
    if(program===space) navigate(name,false);
    else run(()=>panel(space,name,false));
  });
  async function panel(space=program,target=currentView,push=false) {
    const old=program;
    program=space;
    let p, feed, management;
    try {
      p=await api('panel');
      if(adminEntry){
        if(!p.manage || !p.member){
          clear();
          full('h2','Acceso restringido');
          full('p','Tu cuenta no tiene permisos administrativos en este programa.');
          full('a','Ir a mi portal').href='participa.html#ingreso';
          button('Cerrar sesión',logout);
          return;
        }
        if(!location.hash.startsWith('#voluntariado/')) target=p.global?'Dirección':'Gestión';
      }
      if(!catalog) catalog=(await api('territorios')).catalog;
      if(p.member) feed=await api('comunidad');
      if(p.member && p.role==='Superadministrador') management=await api('gestion');
    } catch(e) {program=old; throw e;}
    email=p.email;sessionChanged(true);

    clear();
    form.closest('#voluntariado').dataset.mode='panel';
    form.dataset.space=program;
    const is42=program==='42';
    const header=full('div');
    header.className='saludo';
    const logo=el('img','',header);
    logo.src='assets/logo/'+(is42?'SOMOS42_ARTE_OFICIAL.png':'nvc-logo-oficial.png');
    logo.alt=brands[program];
    el('small',is42?'42 municipios. Un mismo corazón.':'Nueva Voz Colectiva · Voluntariado',header);
    if(p.photo) {
      const photo=el('img','',header);
      photo.src='data:image/jpeg;base64,'+p.photo;
      photo.className='retrato';
    }
    el('h2','Hola, '+p.profile.nombre,header);
    const city=catalog[p.profile.departamento]?.municipios[p.profile.municipio] || p.profile.municipio;
    const region=catalog[p.profile.departamento]?.nombre || p.profile.region || p.profile.pais;
    el('p',city+' · '+region,header);
    header.append(button('Salir',logout));
    const programs=full('div');
    programs.className='programas';
    for (const [key,label] of Object.entries(brands)) {
      const destination=adminEntry && p.global?'Dirección':'Inicio';
      const switcher=button(key==='42'?'SOMOS 42':label,()=>key===program?openView(destination):panel(key,destination,true));
      switcher.setAttribute('aria-pressed',String(program===key));
      programs.append(switcher);
    }
    const menu=full('nav');
    menu.setAttribute('aria-label','Mi voluntariado');
    const views=new Map();
    let updateAgenda=()=>{};
    function openView(name,record=true) {
      if (!views.has(name)) name='Inicio';
      const hash='#voluntariado/'+program+'/'+encodeURIComponent(name);
      if (location.hash!==hash) history[record?'pushState':'replaceState'](null,'',location.pathname+location.search+hash);
      menu.classList.remove('expandido');
      more.setAttribute('aria-expanded','false');
      currentView=name;
      for(const [key,{page,tab}] of views) {
        page.hidden=key!==name;
        tab.setAttribute('aria-pressed',String(key===name));
      }
      updateAgenda();
      const visible=views.get(name).page;
      visible.focus({preventScroll:true});
      if(name==='Inicio') window.scrollTo({top:0,behavior:'instant'});
      else if(visible.getBoundingClientRect().top<65 || visible.getBoundingClientRect().top>innerHeight*0.65) {
        visible.scrollIntoView({block:'start'});
      }
    }
    function view(name) {
      container=form;
      const tab=button(is42 && name==='Misiones'?'RUTA 42':name,()=>openView(name));
      tab.dataset.key=name;
      window.volunteerUI.icon(tab,name);
      menu.append(tab);
      const page=full('div');
      page.className='vista';
      page.tabIndex=-1;
      page.setAttribute('aria-label',name);
      page.hidden=true;
      page.dataset.view=name;
      el('h3',name,page);
      views.set(name,{tab,page});
      container=page;
      return page;
    }
    const home=view('Inicio');
    navigate=openView;
    if(is42) {
      const gesture=el('img','',home);
      gesture.src='assets/logo/GESTO42_ARTE_OFICIAL.png';
      gesture.alt='Gesto 42';gesture.className='gesto';
    }
    full('h3',p.member?'Tu impacto':'Da el primer paso');
    const card=view('Mi carné');
    full('h4','Carné digital');
    if(!p.member) full('p','Confirma tu participación en Inicio para activar el carné.');
    view('Mi perfil');
    full('h3',p.profile.nombre+' '+p.profile.apellidos);
    full('p',p.id+' · '+p.role+' · '+email);
    full('p',[city,p.profile.intereses,p.profile.disponibilidad].join(' · '));
    const act = async (action,values) => {
      const result = await api(action,values);
      if (!result.ok && !result.received) throw new Error('Sin confirmación.');
      await panel();
      status.textContent='Operación registrada.';
    };
    const tools={catalog,p,program,city,region,el,full,input,button,act,api,openView,credential};
    window.volunteerUI.profile(tools);
    if(p.member){
      const talent=talentForm(p.skillOptions,p.talent);
      button('Actualizar mi información',()=>act('guardarTalentos',talent()));
    }
    container=home;
    if (!p.member) {
      const consentBox = input('programConsent','Autorizo usar mi perfil para participar en '+brands[program],'checkbox');
      button('Confirmar participación',()=>{
        if (!consentBox.reportValidity()) { status.textContent='Se requiere autorización.'; return; }
        return act('autorizar',{acepto:'si'});
      });
    }
    else {
      const metrics=full('div');
      metrics.className='impacto';
      const metric=(value,label)=>{
        const tile=el('div','',metrics);
        el('strong',String(value),tile);
        el('span',label,tile);
      };
      metric(p.events.reduce((sum,a)=>sum+Number(a.hours||0),0),'Horas verificadas');
      metric(p.events.filter(a=>a.joined).length,'Inscripciones');
      metric(p.awards.length,'Reconocimientos');
      const today=new Date(Date.now()-18000000).toISOString().slice(0,10);
      const next=p.events.filter(a=>a.day>=today && a.joined).sort((a,b)=>a.day.localeCompare(b.day))[0];
      full('h4',next?'Tu próxima actividad':'Explora tu agenda');
      full('p',next?next.day+' · '+next.title:'Consulta las jornadas y oportunidades de formación de tu comunidad.');
      full('h4','Hay un lugar para ti');
      full('p','¿Es tu primera vez? Elige una actividad, conoce a otras personas y sigue en contacto por invitación. También puedes proponer una mejora para tu comunidad.');
      const jump=full('div');
      jump.className='atajos';
      const quick=(name,title)=>{
        const b=button(title,()=>openView(name));
        window.volunteerUI.icon(b,name);
        jump.append(b);
      };
      quick('Calendario','Calendario');
      quick('Mi red comunitaria','Conocer personas');
      jump.append(button('Proponer una idea',()=>{
        openView('Mi comunidad');
        const type=form.querySelector('#aporte');
        type.value='Propuesta';
        form.querySelector('#tema').focus();
      }));
      quick('Mi carné','Mi carné');
      const pending=Object.keys(p.notifications).length;
      quick('Notificaciones',pending===1?'1 aviso':pending+' avisos');
      quick('Reconocimientos','Mis logros');
      const level=p.awards.filter(a=>a.kind==='Nivel').at(-1);
      full('h4',level?'Nivel · '+level.title:'Tu camino');
      const journey=full('progress');
      journey.max=p.awards.length+p.progress.length||1;
      journey.value=p.awards.length;
      journey.setAttribute('aria-label','Metas alcanzadas');
      full('p',journey.max===1&&!p.progress.length&&!p.awards.length?'Aún no hay metas publicadas.':p.awards.length+' de '+journey.max+' metas alcanzadas');
      const mission=feed.items.find(i=>i.kind==='Reto'&&i.active);
      quick('Misiones',mission?mission.title:is42?'RUTA 42':'Misiones');
      const news=feed.items.find(i=>i.kind==='Publicación' && i.state==='visible');
      quick('Mi comunidad',news?news.title:is42?'Noticias del territorio':'Mi comunidad');
      view('Notificaciones');
      if(!Object.keys(p.notifications).length) full('p','Estás al día.');
      for(const [aviso,text] of Object.entries(p.notifications)){
        full('p',text);
        button('Marcar como leído',()=>act('leido',{aviso}));
      }
      container=card;
      window.volunteerUI.pass(tools);
      container=home;
      if(p.progress.length) full('h4','Tus próximas metas');
      for(const goal of p.progress){
        full('p',goal.title+' · '+goal.current+' de '+goal.minimum+' · '+goal.metric);
        const bar=full('progress');
        bar.max=goal.minimum;bar.value=goal.current;
        bar.setAttribute('aria-label',goal.title);
      }
      const filters=['Actividades','Academia','Certificados','Calendario'];
      for(const name of filters) view(name);
      const calendar=container;
      full('h4','Calendario e historial · '+p.events.reduce((n,a)=>n+(a.hours||0),0)+' horas verificadas');
      const filterDay=input('diaAgenda','Filtrar por fecha','date',[],false);
      const filterKind=input('tipoAgenda','Mostrar','select',['Todo','Formación','Mis inscripciones','Certificados']);
      const month=full('div');month.className='mes';
      const syncMonth=window.nvcCalendar(month,filterDay,p.events,el);
      const matches=full('p');
      matches.setAttribute('role','status');
      const rows=[];
      for (const a of p.events) {
        container=calendar;
        const entry=full('article');
        container=entry;
        entry.className='actividad';
        if(a.picture){
          const pic=full('img');pic.className='portada';pic.alt='Imagen ilustrativa';
          pic.src='assets/images/projects/'+a.picture;
          full('small','Imagen ilustrativa');
        }
        if(a.kind==='Formación'){
          full('h4',(a.course||'Formación')+' · Módulo '+a.title);
          const progress=full('progress');
          progress.setAttribute('aria-label','Progreso del módulo '+a.title);
          progress.max=1+Number(!!a.material)+Number(!!a.question);
          progress.value=Number(!!a.read)+Number(!!a.passed)+Number(!!a.hours);
        }
        if(a.starts) full('p','Hora de Colombia · '+a.starts);
        if(a.lead) full('p','Equipo responsable · '+a.lead);
        if(a.place)full('p',a.place);
        if(a.description)full('p',a.description);
        if(a.video){
          const video=full('a','Ver video en '+new URL(a.video).hostname);
          video.href=a.video;video.rel='noreferrer';video.target='_blank';
        }
        if(a.question){
          if(a.passed)full('p','Evaluación aprobada');
          else {
            const answer=input('eval'+a.id,a.question,'select');
            answer.add(new Option('Selecciona una respuesta',''));
            a.options.split('|').forEach((v,i)=>answer.add(new Option(v,i+1)));
            button('Evaluar respuesta',()=>answer.reportValidity()&&act('evaluar',{actividad:a.id,respuesta:answer.value}));
          }
        }
        if(a.joined && !a.hours && a.day>=today)
          button('Cancelar inscripción',()=>confirm('¿Cancelar tu inscripción en '+a.title+'?')&&act('cancelar',{actividad:a.id}));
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
        rows.push({a,entry});
      }
      container=calendar;
      function filterCalendar(){
        if(!filters.includes(currentView)) return;
        const destination=views.get(currentView).page;
        let count=0;
        const ordered=currentView==='Academia'?[...rows].sort((x,y)=>(x.a.course||'').localeCompare(y.a.course||'')):rows;
        for(const {a,entry} of ordered){
          const visible=currentView==='Academia'?a.kind==='Formación':currentView==='Certificados'?!!a.certificate:currentView==='Actividades'?true:(!filterDay.value || a.day===filterDay.value) &&
            [true,a.kind==='Formación',!!a.joined,!!a.certificate][filterKind.selectedIndex];
          destination.append(entry); entry.hidden=!visible;
          if(visible) count++;
        }
        destination.append(matches);
        matches.textContent=count?'Jornadas encontradas: '+count:'Sin jornadas para esta selección.';
      }
      filterDay.onchange=()=>{syncMonth();filterCalendar();};
      filterKind.onchange=filterCalendar;
      updateAgenda=filterCalendar;
      share('Oportunidades de voluntariado en '+brands[program]);
      view('Reconocimientos');
      if(!p.awards.length) full('p','Aquí verás los reconocimientos que obtengas.');
      if(p.awards.length) full('h4','Tus reconocimientos');
      for (const award of p.awards) {
        full('p',award.kind+' · '+award.title).className='premio';
        share(award.kind+': '+award.title);
      }
      if(p.manage || p.role==='Superadministrador') view('Gestión');
      if (p.manage) {
        full('h4','Administración · '+p.scope);
        const title=input('titulo','Título'), date=input('fecha','Fecha','date');
        const category=input('categoria','Categoría','select',['Actividad','Formación','Aporte','Coordinación']);
        const zone=input('zona','Ámbito territorial', 'text',[],false);
        zone.value=p.scope;
        let publish, publicAgenda;
        if(is42){
          const place=input('mapTown','Municipio de la jornada','select',[],false);
          place.add(new Option('Usar ámbito indicado',''));
          for(const [code,name] of Object.entries(catalog['76'].municipios)) place.add(new Option(name,code));
          place.onchange=()=>{zone.value=place.value?'Colombia/76/'+place.value:p.scope;};
          publicAgenda=input('agendaAbierta','Publicar título, fecha, hora y municipio en la web abierta de SOMOS 42. No incluyas datos personales.','checkbox',[],false);
          publish=input('publicarMapa','Mostrar título y fecha en el mapa de SOMOS 42','checkbox',[],false);
        }
        const mode=input('modalidad','Modalidad','select',['Presencial','Virtual','Mixta']);
        const capacity=input('cupo','Cupos disponibles','number');
        capacity.min=1;
        const lesson=input('material','Contenido de formación o instrucciones del encuentro','textarea',[],false);
        lesson.maxLength=1800;
        const extra={
          hora:input('hora','Hora de Colombia','time',[],false),
          responsable:input('responsable','Equipo responsable','text',[],false),
          publicacion:input('publicacion','Publicar desde','date',[],false),
          semanas:input('semanas','Número de jornadas semanales','number')
        };
        Object.assign(extra.semanas,{min:1,max:52,value:1});
        for(const [name,label] of Object.entries({lugar:'Lugar público',descripcion:'Descripción breve',ruta:'Ruta de aprendizaje',video:'Video de YouTube o Vimeo',pregunta:'Pregunta de evaluación',opciones:'Opciones separadas por |',correcta:'Número de la opción correcta'}))
          extra[name]=input(name,label,'text',[],false);
        extra.imagen=input('imagen','Ilustración de referencia','select',[],false);
        extra.imagen.add(new Option('Sin imagen',''));
        for(const key of ['educativo','territorial','cooperacion','investigacion'])
          extra.imagen.add(new Option(key,'proyecto-'+key+'-v2.webp'));
        full('p','Cada formación es un módulo. Usa el mismo nombre de ruta para agrupar módulos. Si agregas una lectura o evaluación, se exigirá completarla antes de validar horas.');
        button('Crear jornada',()=>{if(capacity.reportValidity()) return act('crear',{agenda:publicAgenda?.checked?'si':'no',mapa:publish?.checked?'si':'no',...Object.fromEntries(Object.entries(extra).map(([k,v])=>[k,v.value])),modalidad:mode.value,cupo:capacity.value,material:lesson.value,titulo:title.value,fecha:date.value,categoria:category.value,zona:zone.value});});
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
        const overview=management;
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
      const {items,networks}=feed;
      const missions=view('Misiones');
      if(is42) full('h4','RUTA 42');
      if(!items.some(i=>i.kind==='Reto')) full('p','No hay misiones publicadas.');
      const surveys=view('Encuestas');
      if(!items.some(i=>i.kind==='Encuesta')) full('p','No hay encuestas publicadas.');
      const wall=view('Mi comunidad');
      full('p',is42?'Comunidad municipal · '+city:'Voluntariado social · '+city);
      const go=kind=>{container=kind==='Reto'?missions:kind==='Encuesta'?surveys:wall;};
      window.renderCommunity({items,networks,full,button,input,el,act,p,version,go,api,pending:feed.pending,openView});
      window.centro({...tools,view});
      window.red({...tools,view});
      if(is42){
        window.guia42?.(home);
        window.conecta?.({...tools,view});
      }
      window.concursos?.({...tools,view});
      window.renderMetas({...tools,view,home,missions});
      if(p.global){
        if(is42) {
          const desk=view('Patrocinios');
          full('h3','Eventos y patrocinios');
          full('p','Crea jornadas municipales en Gestión. Aquí puedes publicarlas o retirarlas de la web. Los datos de las empresas son internos.');
          const board=full('div');
          const town=code=>catalog['76'].municipios[code]||'Todo el Valle';
          async function loadDesk(){
            const {dates,requests}=await api('alianzas42');
            board.replaceChildren();
            const eventName=e=>[e.day,town(e.town),e.title].join(' · ');
            el('h4','Agenda municipal',board);
            if(!dates.length)el('p','Sin jornadas municipales.',board);
            for(const e of dates){
              const row=el('div','',board);
              el('p',eventName(e)+(e.release?' · Publicación desde '+e.release:''),row);
              const toggle=button(e.visible?'Retirar de la agenda':'Publicar en la agenda',async()=>{
                if(!e.visible && !confirm('¿Mostrar título, fecha, hora y municipio en la web pública?'))return;
                await api('visibilidad42',{evento:e.id,visible:e.visible?'no':'si'});
                await loadDesk();
              });
              row.append(toggle);
            }
            el('h4','Propuestas recibidas · '+requests.length,board);
            for(const r of requests){
              const item=el('details','',board);
              el('summary',[r.name,r.format,town(r.town),r.state].join(' · '),item);
              el('p',r.email+' · '+r.created+' UTC · '+r.ref,item);
              el('p',r.message,item);
              const field=(name,tag='select')=>{
                const label=el('label',name,item);
                label.style.display='block';
                const control=el(tag,'',label);
                control.style.cssText='display:block;width:100%;min-width:0;padding:10px;font:inherit';
                return control;
              };
              const stage=field('Estado');
              for(const s of ['Recibida','En conversación','Propuesta enviada','Acuerdo confirmado','Cerrada'])stage.add(new Option(s,s));
              stage.value=r.state;
              const event=field('Evento');
              event.add(new Option('Por definir',''));
              for(const e of dates)event.add(new Option(eventName(e),e.id));
              event.value=r.event||'';
              const note=field('Seguimiento interno','textarea');
              note.maxLength=600;note.value=r.note;
              item.append(button('Guardar seguimiento',async()=>{
                await api('revisar42',{ref:r.ref,revision:r.revision,estado:stage.value,evento:event.value,detalle:note.value});
                await loadDesk();
                status.textContent='Seguimiento guardado.';
              }));
            }
          }
          desk.insertBefore(button('Consultar eventos y propuestas',loadDesk),board);
        }
        const root=view('Dirección');
        const actions=full('div');actions.className='atajos';
        for(const name of ['Contenidos','Gestión','Patrocinios','Gestionar metas','Concursos','Premios','Calendario']){
          if(views.has(name))actions.append(button(name,()=>openView(name)));
        }
        full('p','Rol · '+p.role+' · Programa activo · '+brands[program]+'. Cambia de programa en el encabezado. Los activos son participantes con horas verificadas. El período filtra la fecha de jornada y la fecha de vinculación.');
        const from=input('desdeInforme','Desde','date',[],false);
        const to=input('hastaInforme','Hasta','date',[],false);
        const town=input('municipioInforme','Municipio de la jornada','select',[],false);
        town.add(new Option('Todos',''));
        for(const [code,dep] of Object.entries(catalog)){
          if(is42 && code!=='76')continue;
          for(const [key,name] of Object.entries(dep.municipios))town.add(new Option(name+' · '+dep.nombre,key));
        }
        const show=full('div');show.className='impacto';
        const download=full('a','Descargar informe CSV');download.hidden=true;
        for(const control of [from,to,town])control.onchange=()=>{download.hidden=true;show.replaceChildren();};
        const report=button('Consultar indicadores',async()=>{
          const filters={desde:from.value,hasta:to.value,ciudad:town.value};
          download.hidden=true;show.replaceChildren();
          const result=await api('direccion',filters);
          if(result.restricted){status.textContent='Muestra insuficiente para publicar agregados municipales.';return;}
          const rows=['programa,municipio,desde,hasta,indicador,valor'];
          for(const [key,value] of Object.entries(result.metrics)){
            const tile=el('div','',show);el('strong',String(value),tile);el('span',key,tile);
            rows.push([program,filters.ciudad,filters.desde,filters.hasta,key,value].join(','));
          }
          download.href='data:text/csv;charset=utf-8,'+encodeURIComponent(rows.join('\r\n'));
          download.download='direccion-'+program+'.csv';download.hidden=false;
        });
        root.insertBefore(report,show);
        full('h3','Opciones de formación y oficios');
        const typeSkill=input('tipoSaber','Ampliar catálogo','select',Object.keys(p.skillOptions),false);
        const labelSkill=input('nuevoSaber','Nueva opción del programa','text',[],false);
        button('Agregar al catálogo',()=>act('agregarSaber',{categoria:typeSkill.value,saber:labelSkill.value}));
        const enter=button('Centro administrativo',()=>openView('Dirección'));
        home.prepend(enter);
      }
      if(is42) window.valleMap({...tools,view,catalog});
    }
    view('Centro de ayuda');
    full('p','Para cambiar de comunidad, elige el programa en la parte superior. Cada uno requiere su propia autorización. Si tu sesión caduca, vuelve a verificar tu correo.');
    full('a','Escribir a voluntarios').href='mailto:voluntarios@corporacionnuevavozcolectiva.org';
    view('Configuración y privacidad');
    if(p.member) button('Invalidar mi QR y generar otro',()=>confirm('El QR anterior dejará de funcionar. ¿Continuar?')&&act('renovar',{}));
    full('h4','Privacidad y solicitudes');
    const policyLink = full('a','Política de tratamiento de datos');
    policyLink.href='politica-datos.html';
    policyLink.target='_blank';
    commercial(p);
    full('h4','Otras preferencias');
    function preference(label,enabled,save){
      const toggle=button(label,save);
      toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-checked',String(enabled));
    }
    for(const [purpose,label] of Object.entries({promociones:'Comunicaciones institucionales por correo',encuestas:'Invitaciones a encuestas'})){
      const enabled = p.preferences[purpose]===1;
      preference(label,enabled,()=>act('preferencia',{finalidad:purpose,acepto:enabled?'no':'si'}));
    }
    preference('Avisos de jornadas',p.privacy!=='privado',()=>act('privacidad',{visibilidad:p.privacy==='privado'?'avisos de jornadas':'privado'}));
    const type=input('tipo','Solicitud','select',['Rectificación','Supresión','Consulta','Revocación']);
    const detail=input('detalle','Detalle','textarea');
    button('Registrar solicitud',()=>act('solicitud',{tipo:type.value,detalle:detail.value}));
    const more=button('Más',()=>{
      const shown=menu.classList.toggle('expandido');
      more.setAttribute('aria-expanded',String(shown));
    });
    more.className='mas';
    menu.append(more);
    openView(target,push);
    p.requests.forEach(r=>full('p',r.kind+' #'+r.id+' · '+r.status));
  }
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if (step) run(()=>step(Object.fromEntries(new FormData(form))));
  });
  window.addEventListener('pagehide',()=>{form.reset();clear();});
  window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
  run(async ()=>{
    const state=await api('estado');
    version=state.version;
    annex=state.anexo;
    skillCatalog=state.skills;
    if(!/^[a-f0-9]{64}$/.test(version)) throw new Error('Servicio temporalmente no disponible.');
    ready=true;
    if(!contact && (await api('sesion').catch(()=>({active:false}))).active){
      const {space,name}=route();
      try { await panel(space,name); }
      catch(e){ start(); status.textContent=e.status===401?'Verifica tu correo para volver a entrar.':e.message; }
    } else start(!contact && (location.hash==='#ingreso' || location.hash.startsWith('#voluntariado/')));
    form.hidden=false;
    form.style.removeProperty('display');
    if(fallback) fallback.style.display='none';
  });
})();
