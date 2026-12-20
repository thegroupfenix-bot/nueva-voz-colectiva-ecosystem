// Centros municipales DIVIPOLA, DANE. https://www.datos.gov.co/d/gdxc-w37w
window.valleMap=({p,view,el,catalog,api,openView})=>{
  const host=view('Valle del Cauca');
  const cities=catalog['76'].municipios;
  const pick=el('select','',el('label','Explora los 42 municipios',host));
  pick.className='select';
  for(const [code,name] of Object.entries(cities).sort((a,b)=>a[1].localeCompare(b[1],'es')))pick.add(new Option(name,code));
  const requested=new URLSearchParams(location.search).get('municipio');
  if(cities[requested])pick.value=requested;
  else if(cities[p.profile.municipio])pick.value=p.profile.municipio;
  const result=el('div','Cargando jornadas públicas…',host);
  result.setAttribute('aria-live','polite');
  const wrap=el('div','',host);wrap.className='valle-scroll';
  const map=el('div','',wrap);map.className='valle-mapa';
  const source=el('a','Fuente geográfica · DIVIPOLA',host);
  source.href='https://www.datos.gov.co/d/gdxc-w37w';
  let activities;
  function show(){
    result.replaceChildren();
    el('h4',cities[pick.value],result);
    const events=activities.filter(a=>a.code===pick.value);
    el('p',events.length?'Jornadas públicas: '+events.length:'Sin jornadas públicas programadas. Consulta el calendario de tu comunidad.',result);
    for(const event of events)el('p',event.day+' · '+event.title+' · '+event.kind,result);
    for(const b of map.children)b.setAttribute('aria-pressed',String(b.value===pick.value));
  }
  const link=el('button','Consultar calendario',host);
  link.type='button';link.className='btn btn-primary';link.onclick=()=>openView('Calendario');
  async function load(){
    try{
      const [points,data]=await Promise.all([fetch('valle.json').then(r=>r.json()),api('mapa')]);
      activities=data.activities;
      for(const [code,[x,y]] of Object.entries(points)){
        const dot=el('button','',map);
        dot.value=code;dot.title=cities[code];dot.type='button';
        dot.setAttribute('aria-label',cities[code]);
        dot.style.left=(5+(x+77.011)*70)+'%';dot.style.top=(5+(4.907-y)*54)+'%';
        dot.onclick=()=>{pick.value=code;show();};
      }
      pick.onchange=show;show();
    }catch{result.textContent='No pudimos cargar el mapa. Vuelve a abrir esta vista.';loaded=false;}
  }
  let loaded=false;
  new MutationObserver(()=>{if(!host.hidden&&!loaded){loaded=true;load();}}).observe(host,{attributes:true,attributeFilter:['hidden']});
};
