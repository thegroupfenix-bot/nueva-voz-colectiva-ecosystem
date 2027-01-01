(()=>{
  const form=document.getElementById('p42-form'),status=document.getElementById('p42-status');
  const availability=document.getElementById('p42-availability'),town=form.elements.town;
  const filter=document.getElementById('p42-filter'),markers=document.getElementById('p42-markers');
  const selected=document.getElementById('p42-selected'),total=document.getElementById('p42-total');
  let version='',names={},counts={},coords={};
  const label={ayudar:'Quiero ayudar',necesito:'Necesito una mano',pase:'Ya lo pasé'};
  const api=async values=>{
    const res=await fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams(values),cache:'no-store'});
    const data=await res.json();if(!res.ok||data.error)throw new Error(data.error||'No se pudo procesar.');return data;
  };
  function choose(code){
    filter.value=code;
    for(const dot of markers.querySelectorAll('circle'))dot.dataset.active=String(dot.dataset.code===code);
    selected.textContent=code?`${names[code]}: ${counts[code]||0} acciones confirmadas.`:'Elige un territorio del mapa.';
  }
  function map(){
    for(const [code,name] of Object.entries(names).sort((a,b)=>a[1].localeCompare(b[1],'es'))){
      town.add(new Option(name,code));filter.add(new Option(name,code));
      if(!coords[code])continue;
      const [lon,lat]=coords[code],x=55+(lon+77.1)*310,y=570-(lat-3.2)*300;
      const circle=document.createElementNS('http://www.w3.org/2000/svg','circle');
      circle.setAttribute('cx',x);circle.setAttribute('cy',y);circle.setAttribute('r','6');circle.setAttribute('tabindex','0');circle.setAttribute('role','button');circle.setAttribute('aria-label',`${name}: ${counts[code]||0} acciones confirmadas`);
      circle.dataset.code=code;
      const title=document.createElementNS('http://www.w3.org/2000/svg','title');title.textContent=name;circle.append(title);
      circle.addEventListener('click',()=>choose(code));circle.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(code);}});
      markers.append(circle);
    }
    filter.onchange=()=>choose(filter.value);
  }
  Promise.all([api({accion:'estado',programa:'42',website:''}),api({accion:'pasaloEstado',website:''}),fetch('divipola.json').then(r=>r.json()),fetch('valle.json').then(r=>r.json())])
    .then(([state,stats,geo,positions])=>{
      version=state.version;counts=stats.counts||{};total.textContent=String(stats.total||0);
      names=geo['76'].municipios;coords=positions;map();
      const params=new URLSearchParams(location.search),requested=params.get('territorio');
      if(requested && Object.hasOwn(names,requested)){town.value=requested;choose(requested);}
      const action=params.get('accion');
      if(requested && Object.hasOwn(names,requested) && ['ayudar','necesito','pase'].includes(action)){
        document.querySelector(`[data-role="${action}"]`).click();
      }
      availability.textContent='Canal activo. Elige una forma de participar.';
    }).catch(()=>{total.textContent='Sin datos';availability.textContent='El canal está temporalmente fuera de servicio. Vuelve a intentarlo más tarde.';});
  document.querySelectorAll('[data-role]').forEach(button=>button.addEventListener('click',()=>{
    if(!version){availability.scrollIntoView({block:'center'});return;}
    form.hidden=false;form.elements.role.value=button.dataset.role;
    document.getElementById('p42-form-title').textContent=label[button.dataset.role];
    document.getElementById('p42-parent-wrap').hidden=button.dataset.role!=='pase';
    status.textContent='';document.getElementById('participar').scrollIntoView({behavior:'smooth',block:'start'});
    form.elements.nombre.focus({preventScroll:true});
  }));
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!form.reportValidity()||!version)return;
    const button=form.querySelector('.p42-send');button.disabled=true;status.textContent='Enviando para revisión…';
    try{
      const values=Object.fromEntries(new FormData(form));
      values.accion='pasaloRegistrar';values.version=version;
      values.adulto=form.elements.adulto.checked?'si':'no';values.consentimiento=form.elements.consentimiento.checked?'si':'no';
      const data=await api(values);
      status.textContent=`Recibimos tu solicitud ${data.received}. El equipo la revisará antes de coordinar un contacto. Guarda esta referencia para consultar por el canal institucional.`;
      form.reset();
    }catch(error){status.textContent=error.message||'Sin confirmación del servidor. Revisa la conexión antes de reintentar.';}
    finally{button.disabled=false;}
  });
})();
