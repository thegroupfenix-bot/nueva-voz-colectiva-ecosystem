window.volunteerUI = (() => {
  const paths={
    Inicio:'M3 10 12 3l9 7v11H3ZM9 21v-8h6v8',
    'Mi carné':'M2 5h20v14H2ZM6 9h3v3H6ZM14 10h5m-5 4h4M5 16h5',
    'Mi perfil':'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 8 0 0 1 16 0',
    Calendario:'M3 5h18v16H3ZM3 10h18M8 3v4m8-4v4M7 15h4',
    Actividades:'M2 12h5l3-8 4 16 3-8h5',
    Academia:'M2 9 12 4l10 5-10 5ZM6 12v5q6 5 12 0v-5',
    Notificaciones:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 21h4',
    Misiones:'M5 22V3l14 5-14 5',
    Reconocimientos:'M8 3h8v8a4 4 0 0 1-8 0ZM8 5H3q0 7 5 7m8-7h5q0 7-5 7m-4 3v5m-5 1h10',
    'Mi comunidad':'M3 4h18v13H9l-6 4ZM8 9h8m-8 4h4',
    Encuestas:'M4 19V9m8 10V4m8 15v-7',
    'Configuración y privacidad':'M4 4l8-2 8 2v7q0 6-8 11-8-5-8-11ZM9 11l2 2 4-5'
  };
  function icon(button,key){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',paths[key]||'M4 3h16v18H4ZM8 8h8m-8 4h8m-8 4h4');
    svg.append(path);button.prepend(svg);
  }

  function profile({p,full,input,button,act,openView,el}){
    const editor=full('details');
    el('summary','Fotografía opcional · cambiar o recortar',editor);
    if(p.photo) {
      const img=el('img','',editor);
      img.src='data:image/jpeg;base64,'+p.photo;
      img.alt='Mi fotografía';img.width=110;
      editor.append(button('Eliminar foto',()=>confirm('¿Quitar tu fotografía?')&&act('quitarFoto',{})));
    }
    const canvas=el('canvas','',editor);
    canvas.width=canvas.height=480;
    canvas.hidden=true;
    const ctx=canvas.getContext('2d');
    const options=el('div','',editor);
    options.hidden=true;
    let photo;
    const sliders=['Zoom','Horizontal','Vertical'].map((name,i)=>{
      const range=el('input','',el('label',name,options));
      Object.assign(range,{type:'range',min:i?-100:100,max:i?100:300,value:i?0:100,oninput:draw});
      return range;
    });
    function draw(){
      const [z,x,y]=sliders.map(s=>Number(s.value)/100);
      const scale=480*z/Math.min(photo.width,photo.height);
      const w=photo.width*scale,h=photo.height*scale;
      ctx.fillStyle='white';ctx.fillRect(0,0,480,480);
      ctx.drawImage(photo,(480-w)*(1+x)/2,(480-h)*(1+y)/2,w,h);
    }
    const notice=el('p','JPEG o PNG de hasta 5 MB. Solo se guarda el recorte.',editor);
    notice.setAttribute('role','status');
    for(const camera of [false,true]){
      const label=el('label',camera?'Tomar foto':'Elegir foto',editor);
      const file=el('input','',label);
      file.type='file';file.accept='image/jpeg,image/png';
      if(camera) file.setAttribute('capture','user');
      file.onchange=async()=>{
        const f=file.files[0];
        if(!f)return;
        options.hidden=canvas.hidden=true;
        try{
          if(f.size>5242880 || !['image/jpeg','image/png'].includes(f.type))throw Error();
          photo?.close();
          photo=await createImageBitmap(f);
          draw();options.hidden=canvas.hidden=false;
          notice.textContent='Ajusta el encuadre antes de guardar.';
        }catch{notice.textContent='Elige otra foto JPEG o PNG de hasta 5 MB.';}
      };
    }
    const agree=input('usoFoto','Autorizo el uso de esta foto en mi perfil y carné.','checkbox',[],false);
    options.append(agree.parentElement,button('Guardar foto',()=>{
      if(!agree.checked) throw Error('Confirma el uso de la fotografía.');
      return act('foto',{jpeg:canvas.toDataURL('image/jpeg',.88).split(',')[1],acepto:'si'});
    }));
    const interests=input('misIntereses','Áreas de interés');
    interests.value=p.profile.intereses;
    const list=full('datalist');list.id='temas';
    for(const choice of ['Cultura','Educación','Ambiente','Voluntariado social','Liderazgo']) list.append(new Option(choice,choice));
    interests.setAttribute('list','temas');
    const time=input('miTiempo','Disponibilidad');time.value=p.profile.disponibilidad;
    button('Guardar perfil',()=>act('perfil',{intereses:interests.value,disponibilidad:time.value}));
    if(p.member) for(const name of ['Calendario','Reconocimientos','Certificados']) button(name,()=>openView(name));
    button('Configuración y privacidad',()=>openView('Configuración y privacidad'));
  }

  // Two physical-size pages. Only JPEG bytes enter the PDF, never raw profile strings.
  function cardPDF(sides){
    const chunks=[], offsets=[0];
    let length=0;
    function add(data){
      const bytes=typeof data==='string'?new TextEncoder().encode(data):data;
      chunks.push(bytes);length+=bytes.length;
    }
    function object(body,stream){
      offsets.push(length);
      add(offsets.length-1+' 0 obj\n<< '+body);
      if(stream){
        add(' /Length '+stream.length+' >>\nstream\n');
        add(stream);add('\nendstream');
      } else add(' >>');
      add('\nendobj\n');
    }
    add('%PDF-1.4\n');
    object('/Type /Catalog /Pages 2 0 R');
    object('/Type /Pages /Count 2 /Kids [3 0 R 6 0 R]');
    const w=85.6*72/25.4,h=53.98*72/25.4;
    for(const [index,c] of sides.entries()){
      const ref=4+3*index;
      object('/Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Card '+ref+' 0 R >> >> /Contents '+(ref+1)+' 0 R');
      const data=atob(c.toDataURL('image/jpeg',.98).split(',')[1]);
      object('/Type /XObject /Subtype /Image /Width 1284 /Height 810 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',Uint8Array.from(data,x=>x.charCodeAt(0)));
      object('','q '+w+' 0 0 '+h+' 0 0 cm /Card Do Q');
    }
    const xref=length;
    add('xref\n0 9\n0000000000 65535 f \n');
    for(const offset of offsets.slice(1)) add(String(offset).padStart(10,'0')+' 00000 n \n');
    add('trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
    return new Blob(chunks,{type:'application/pdf'});
  }

  function pass({p,program,city,region,full,el,button,api,credential}){
    const is42=program==='42';
    credential(p.pass,'Mostrar QR de mi carné');
    const qr=document.querySelector('[data-view="Mi carné"] details img');
    const wrap=full('div');wrap.className='credencial';
    const sides=['Anverso','Reverso'].map((name,i)=>{
      const c=el('canvas','',wrap);
      c.width=1284;c.height=810;c.hidden=!!i;c.setAttribute('aria-label',name+' del carné');
      return c;
    });
    async function paint(){
      const logo=new Image();
      logo.src='assets/logo/'+(is42?'SOY42_ARTE_OFICIAL.png':'nvc-logo-oficial.png');
      await Promise.all([logo.decode(),qr.decode(),document.fonts.ready]);
      const photo=new Image();
      if(p.photo){photo.src='data:image/jpeg;base64,'+p.photo;await photo.decode();}
      for(const [i,c] of sides.entries()){
        const ctx=c.getContext('2d'),blue=is42?'#005F9E':'#16293F';
        const line=(text,x,y,size,width=1100,color=blue)=>{
          ctx.fillStyle=color;ctx.font='700 '+size+'px Archivo, sans-serif';
          ctx.fillText(text,x,y,width);
        };
        ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
        if(is42){
          // El arte original contiene 689 px útiles de 780. 700 px dan 41,2 mm impresos.
          ctx.drawImage(logo,72,45,700,700*logo.height/logo.width);
          ctx.fillStyle=blue;ctx.fillRect(0,620,1284,190);
          if(i){
            ctx.drawImage(qr,828,94,400,400);
            line('Verifica la vigencia',830,544,34,394);
            line('Carné de participación · SOY 42',56,695,44,1150,'white');
            line('42 municipios. Un mismo corazón.',56,766,33,1120,'white');
          } else {
            if(p.photo)ctx.drawImage(photo,895,48,252,252);
            line('SOY 42',842,366,42,380);
            line(p.role,842,414,30,390);
            line(p.id,842,463,30,390);
            line(p.issued?'Exp. '+new Date(p.issued.replace(' ','T')+'Z').toLocaleDateString('es-CO',{timeZone:'America/Bogota'}):'Sin fecha registrada',842,510,26,390);
            line('Vigente al emitir',842,551,26,390,'#2A7550');
            line(p.profile.nombre+' '+p.profile.apellidos,52,698,53,1170,'white');
            line(city+' · '+region,52,763,35,1170,'white');
          }
          continue;
        }
        ctx.fillStyle=blue;ctx.fillRect(0,245,1284,565);
        ctx.fillStyle=is42?'#2A7550':'#45695C';ctx.fillRect(0,706,1284,104);
        const scale=Math.min(460/logo.width,200/logo.height);
        ctx.drawImage(logo,65,22,logo.width*scale,logo.height*scale);
        line(i?'VALIDACIÓN':'CARNÉ DE PARTICIPACIÓN',595,133,39,625);
        if(i){
          ctx.imageSmoothingEnabled=false;
          ctx.drawImage(qr,62,274,410,410);
          line('Escanea para comprobar',530,410,45,680,'white');
          line('la vigencia del carné.',530,474,45,680,'white');
          line('corporacionnuevavozcolectiva.org',530,608,32,680,'white');
        }else{
          if(p.photo)ctx.drawImage(photo,64,316,310,310);
          const x=p.photo?430:65,w=1210-x;
          line(p.profile.nombre+' '+p.profile.apellidos,x,370,60,w,'white');
          line(city+' · '+region,x,449,40,w,'white');
          line(p.role+'   /   '+p.id,x,534,37,w,'white');
          line(p.issued?'Expedición: '+new Date(p.issued.replace(' ','T')+'Z').toLocaleDateString('es-CO',{timeZone:'America/Bogota'}):'Sin fecha registrada',x,622,32,w,'white');
        }
        line(is42?'42 municipios. Un mismo corazón.':'Nueva Voz Colectiva',65,774,37,865,'white');
        line('Vigente al emitir',913,774,30,320,'white');
      }
    }
    const done=paint().catch(()=>false);
    button('Girar carné',()=>{for(const c of sides)c.hidden=!c.hidden;});
    button('Consultar vigencia',async()=>{
      const result=await api('consultar',{folio:p.pass});
      const message=wrap.querySelector('p')||el('p','',wrap);
      message.textContent=result.tipo+' · '+result.programa;
    });
    async function ready(){if(await done===false)throw Error('No se pudo dibujar el carné. Recarga la página.');}
    button('Descargar PNG',async()=>{
      await ready();
      const out=document.createElement('canvas');out.width=1284;out.height=1620;
      sides.forEach((s,i)=>out.getContext('2d').drawImage(s,0,i*810));
      const a=document.createElement('a');a.href=out.toDataURL();a.download='carne-'+program+'.png';a.click();
    });
    button('Descargar PDF',async()=>{
      await ready();
      const url=URL.createObjectURL(cardPDF(sides));
      const link=document.createElement('a');
      link.download='carne-'+program+'.pdf';link.href=url;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    button('Imprimir',async()=>{await ready();window.print();});
    full('p','En el diálogo de impresión elige Guardar como PDF o imprime al 100 % sin ajustar la escala.');

  }
  return {icon,profile,pass};
})();
