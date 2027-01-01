(()=>{
  try{if(sessionStorage.getItem('pasalo42-cerrado')==='1')return;}catch{}
  const box=document.createElement('aside');box.className='p42-float';box.setAttribute('aria-label','PÁSALO 42');
  const close=document.createElement('button');close.className='p42-float-close';close.type='button';close.setAttribute('aria-label','Cerrar invitación PÁSALO 42');close.textContent='×';
  const badge=document.createElement('span');badge.textContent='NUEVO EN SOMOS 42';
  const title=document.createElement('strong');title.textContent='PÁSALO 42 ❤️';
  const copy=document.createElement('p');copy.textContent='Un valluno ayuda a otro. Ofrece una mano, pide apoyo o comparte un gesto. Haz el bien. Pásalo.';
  const link=document.createElement('a');link.href='somos42/pasalo42.html';link.textContent='Conoce la cadena del bien';
  close.onclick=()=>{box.remove();try{sessionStorage.setItem('pasalo42-cerrado','1');}catch{}};
  box.append(close,badge,title,copy,link);document.body.append(box);
})();
