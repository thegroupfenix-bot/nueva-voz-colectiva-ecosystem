(()=>{
  const count=document.getElementById('p42-local-count');if(!count)return;
  const code=count.dataset.code;
  fetch('solicitudes.php',{method:'POST',headers:{'X-NVC':'1'},body:new URLSearchParams({accion:'pasaloEstado',website:''}),cache:'no-store'})
    .then(r=>r.json()).then(data=>{if(data.error)throw Error();count.textContent=String(data.counts?.[code]||0);})
    .catch(()=>{count.textContent='Sin datos disponibles';});
})();
