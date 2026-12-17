(() => {
  const section = document.getElementById('canal-publico');
  if (!section || section.hidden) return;
  const country = document.getElementById('origen');
  const department = document.getElementById('depto-publico');
  const city = document.getElementById('municipio-publico');
  const status = document.getElementById('territorio-estado');
  const retry = document.getElementById('reintentar-territorios');
  let data;
  const sorted = obj => Object.entries(obj).sort((a,b)=>a[1].localeCompare(b[1],'es'));
  function update() {
    const abroad = country.value === 'Exterior';
    department.parentElement.hidden = city.parentElement.hidden = abroad;
    department.disabled = abroad || !data;
    city.disabled = abroad || !department.value;
    retry.hidden = abroad || !!data;
    if (abroad) {
      status.textContent = 'También puedes participar desde el exterior. Consulta al equipo de voluntariado.';
      return;
    }
    if (!data) {
      status.textContent = 'No se pudo cargar el catálogo territorial. Vuelve a intentarlo.';
      return;
    }
    city.replaceChildren(new Option('Selecciona municipio',''));
    if (!department.value) {
      status.textContent = '32 departamentos y Bogotá D. C. · Fuente DIVIPOLA, DANE.';
      return;
    }
    const list = sorted(data[department.value].municipios);
    for (const [code,name] of list) city.add(new Option(name,code));
    status.textContent = list.length+' municipios disponibles.';
    if (list.length===1) {city.selectedIndex=1;city.onchange();}
  }
  city.onchange = () => {
    if (!city.value) return update();
    status.textContent = city.selectedOptions[0].text+' · Código DIVIPOLA '+city.value;
  };
  country.onchange = department.onchange = update;
  async function load() {
    retry.hidden=true;
    status.textContent='Cargando municipios…';
    try {
      const response=await fetch('divipola.json',{cache:'no-cache'});
      if (!response.ok) throw Error();
      const result=await response.json();
      const entries=Object.entries(result);
      if (entries.length!==33 || Object.keys(result['76'].municipios).length!==42 ||
          entries.some(([key,d])=>!d.nombre || !Object.keys(d.municipios).length ||
            Object.keys(d.municipios).some(code=>!code.startsWith(key)))) throw Error();
      data=result;
      for(const [code,name] of sorted(Object.fromEntries(entries.map(([k,v])=>[k,v.nombre]))))
        department.add(new Option(name,code));
    } catch {data=null;}
    update();
  }
  retry.onclick=load;
  load();
})();
