window.nvcCalendar=(host,day,events,el)=>{
  let date=new Date(Date.now()-18000000);
  const draw=()=>{
    host.replaceChildren();
    const month=date.toISOString().slice(0,7);
    const bar=el('div','',host);
    const button=(text,fn,parent=bar)=>{
      const b=el('button',text,parent);
      b.type='button';b.onclick=fn;
      return b;
    };
    const move=step=>{date.setUTCMonth(date.getUTCMonth()+step,1);draw();};
    button('‹',()=>move(-1)).ariaLabel='Mes anterior';
    el('strong',date.toLocaleDateString('es-CO',{month:'long',year:'numeric',timeZone:'UTC'}),bar);
    button('›',()=>move(1)).ariaLabel='Mes siguiente';
    const grid=el('div','',host);
    grid.className='dias';
    for(const d of 'LMXJVSD')el('span',d,grid);
    const first=(new Date(month+'-01').getUTCDay()+6)%7;
    const count=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
    for(let i=1;i<=count;i++){
      const value=month+'-'+String(i).padStart(2,'0');
      const n=events.filter(a=>a.day===value).length;
      const b=button(i,()=>{day.value=value;day.onchange();},grid);
      b.setAttribute('aria-label',value+' · '+n+' jornadas');
      b.setAttribute('aria-pressed',String(day.value===value));
      if(n)b.className='jornada';
      if(i===1)b.style.gridColumnStart=first+1;
    }
    button('Mostrar todas las fechas',()=>{day.value='';day.onchange();},host);
  };
  draw();
  return ()=>{if(day.value)date=new Date(day.value);draw();};
};
