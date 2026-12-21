(() => {
  // Clave departamental o código DIVIPOLA. Añadir solo páginas comprobadas.
  const facebook = {
    valle: {id:'61597986745168', url:'https://www.facebook.com/61597986745168', label:'Facebook departamental · SOMOS 42 Valle del Cauca'},
    '76001': {id:'61597671098912', url:'https://www.facebook.com/61597671098912', label:'Facebook de Cali'},
    '76520': {id:'61597982335362', url:'https://www.facebook.com/61597982335362', label:'Facebook de Palmira'}
  };
  for(const slot of document.querySelectorAll('[data-red]')){
    const page=facebook[slot.dataset.red];
    if(!page)continue;
    const link=document.createElement('a');
    link.href=page.url;
    link.dataset.facebookId=page.id;
    link.textContent=page.label+' ↗';
    link.target='_blank';
    link.rel='noopener noreferrer';
    (slot.querySelector('div')||slot).append(link);
  }
})();
