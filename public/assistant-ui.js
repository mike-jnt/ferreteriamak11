'use strict';
(function(){
 const panel=document.querySelector('#assistantPanel'),toggle=document.querySelector('#assistantToggle'),feed=document.querySelector('#assistantFeed'),form=document.querySelector('#assistantForm'),question=document.querySelector('#assistantQuestion'),send=form.querySelector('button[type=submit]');
 const {esc,money,photo,api}=Mike;
 let busy=false;
 function show(focus=false){panel.hidden=false;toggle.setAttribute('aria-expanded','true');if(focus)question.focus({preventScroll:true});feed.scrollTop=feed.scrollHeight;}
 function hide(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
 function scroll(){feed.scrollTop=feed.scrollHeight;}
 function append(text,who='bot'){const r=document.createElement('div');r.className='chat-row '+who;const bubble=document.createElement('div');bubble.className='chat-bubble';bubble.textContent=text;r.append(bubble);feed.append(r);scroll();return r;}
 function renderReply(reply){append(reply.message||'No encontré una respuesta disponible.');if(Array.isArray(reply.products)&&reply.products.length){
  const box=document.createElement('div');box.className='chat-products';
  box.innerHTML=reply.products.map(p=>'<article class="chat-product">'+photo(p.image)+'<div class="chat-product-info"><strong>'+esc(p.name)+'</strong><span>'+money(p.price)+' / '+esc(p.unit)+'</span><small class="'+(p.stock?'':'out')+'">'+(p.stock?p.stock+' disponibles':'Agotado')+'</small></div><button data-assistant-product="'+esc(p.id)+'" aria-label="Ver '+esc(p.name)+'">Ver →</button></article>').join('');feed.append(box);
 }
 if(Array.isArray(reply.actions)&&reply.actions.length){const box=document.createElement('div');box.className='assistant-chips reply-actions';box.innerHTML=reply.actions.filter(a=>['catalog','track','cart','whatsapp'].includes(a.type)).map(a=>'<button data-assistant-action="'+esc(a.type)+'" data-query="'+esc(a.query||'')+'">'+esc(a.label)+'</button>').join('');feed.append(box);}scroll();}
 async function ask(text){text=String(text||'').trim();if(!text||busy)return;show();append(text,'user');question.value='';busy=true;send.disabled=true;const typing=append('Consultando…');typing.classList.add('typing');try{const r=await api('/api/assistant',{method:'POST',body:JSON.stringify({question:text})});typing.remove();renderReply(r);}catch(e){typing.remove();append('No pude consultar el sistema en este momento. Inténtalo de nuevo o contacta al asesor si el canal está habilitado.');}finally{busy=false;send.disabled=false;scroll();}}
 function whatsapp(productId){const num=String(config.whatsapp||'');const p=productId?products.find(p=>p.id===productId):null;
  if(/^\d{11,15}$/.test(num)){
    const message=p?'Hola, quisiera consultar sobre '+p.name+' (referencia '+p.sku+').':'Hola, necesito información de FerroNexo. ¿Podrían ayudarme?';
    const link=document.createElement('a');link.href='https://wa.me/'+num+'?text='+encodeURIComponent(message);link.target='_blank';link.rel='noopener noreferrer';document.body.append(link);link.click();link.remove();
  }else{
    if(document.querySelector('#productDialog').open)close('productDialog');
    show();append('El WhatsApp comercial todavía no está configurado. En esta demo puedes consultar productos, precios, existencias y pedidos desde el asistente. Cuando el administrador registre el número, podrás comunicarte con un asesor.');
  }
 }
 toggle.addEventListener('click',()=>panel.hidden?show(true):hide());
 document.querySelector('#assistantClose').addEventListener('click',()=>{hide();toggle.focus();});
 form.addEventListener('submit',e=>{e.preventDefault();ask(question.value);});
 document.addEventListener('click',async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-whatsapp'))whatsapp();
   if(b.dataset.whatsappProduct)whatsapp(b.dataset.whatsappProduct);
   if(b.dataset.question)ask(b.dataset.question);
   if(b.dataset.assistantProduct){
      const id=b.dataset.assistantProduct;
      try{await refresh();if(products.some(p=>p.id===id)){hide();detail(id);}else append('Este producto ya no está publicado. Busca otra referencia.');}
      catch{append('No pude actualizar el catálogo. Intenta nuevamente.');}
   }
   switch(b.dataset.assistantAction){
     case 'whatsapp':whatsapp();break;
     case 'track':hide();document.querySelector('#trackBtn').click();break;
     case 'cart':hide();document.querySelector('#cartBtn').click();break;
     case 'catalog':hide();document.querySelector('#search').value=b.dataset.query||'';document.querySelector('#searchForm').requestSubmit();break;
   }
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&!document.querySelector('dialog[open]'))hide();});
 // Si el usuario regresa del panel de administración, carga los últimos datos comerciales.
 window.addEventListener('focus',async()=>{try{config=await api('/api/config');}catch{}});
})();
