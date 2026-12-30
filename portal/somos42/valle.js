(()=>{
 const nav=document.querySelector('#rutas42');
 const trigger=document.createElement('button');
 trigger.type='button';
 trigger.className='menu42';
 trigger.setAttribute('aria-controls',nav.id);
 function toggle(on){
   trigger.textContent=on?'Cerrar ×':'Menú ☰';
   trigger.setAttribute('aria-expanded',String(on));
   nav.classList.toggle('open',on);
 }
 trigger.onclick=()=>toggle(!nav.classList.contains('open'));
 toggle(false);
 nav.before(trigger);
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&nav.classList.contains('open')){toggle(false);trigger.focus();}
 });
 for(const link of nav.links||nav.querySelectorAll('a')){
   if(link.pathname===location.pathname)link.setAttribute('aria-current','page');
 }
 const form=document.querySelector('#busca42');
 if(!form)return;
 const text=form.querySelector('input'),letter=form.querySelector('select'),output=form.querySelector('output');
 const cards=[...document.querySelectorAll('[data-city]')];
 const normalize=s=>s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 const initials=new Set(cards.map(c=>normalize(c.dataset.city)[0]));
 for(const char of [...initials].sort())letter.add(new Option(char,char));
 function update(){
   let count=0;
   for(const card of cards){
     const n=normalize(card.dataset.city);
     card.hidden=!n.includes(normalize(text.value))||!n.startsWith(letter.value);
     if(!card.hidden) count++;
   }
   output.value=!count?'Sin coincidencias. Prueba otro nombre o pulsa Limpiar.':count===1?'1 territorio':count+' territorios';
 }
 form.hidden=false;
 form.oninput=update;
 form.onsubmit=e=>{e.preventDefault();update();};
 form.onreset=()=>requestAnimationFrame(update);
 update();
})();
