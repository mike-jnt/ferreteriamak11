(function(){
'use strict';
// Simulador para GitHub Pages. No usa red, servidor ni una pasarela real.
const base=new URL('.',document.baseURI);
const namespace='ferronexo-demo-v1.2:'+base.origin+base.pathname+':';
const storageKey=key=>namespace+key;
const categories=['Herramientas','Construcción','Plomería','Electricidad','Pinturas','Tornillería','Jardinería'];
const defaults={whatsapp:'',businessHours:'',pickupAddress:'',...(window.FerroSettings||{})};
const initial=()=>({version:1,products:window.FerroSeed.map(p=>({...p,active:true})),orders:[],sequence:1000,settings:{}});
const clone=value=>JSON.parse(JSON.stringify(value));
let fallback=null,loginFallback=0;
function fail(status,message){throw Object.assign(new Error(message),{status});}
function load(){
  let raw;
  try{raw=localStorage.getItem(storageKey('db'));}
  catch{return fallback?clone(fallback):initial();}
  if(!raw)return initial();
  try{const data=JSON.parse(raw);if(data.version===1&&Array.isArray(data.products)&&Array.isArray(data.orders)&&Number.isSafeInteger(data.sequence))return data;}catch{}
  return initial();
}
function save(db){try{localStorage.setItem(storageKey('db'),JSON.stringify(db));}
catch{fail(507,'No se pudo guardar la demostración en este navegador. Habilita el almacenamiento local o libera espacio.');}fallback=clone(db);}
function transact(db,operation){const next=clone(db);const value=operation(next);save(next);return clone(value);}
function settings(db){return {categories,paymentMode:'demo',shipping:8000,freeShipping:200000,currency:'COP',...defaults,...db.settings};}
function str(v,max=120){return typeof v==='string'?v.trim().slice(0,max):'';}
function token(){const bytes=new Uint8Array(24);crypto.getRandomValues(bytes);return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');}
function session(){try{return Number(sessionStorage.getItem(storageKey('adminSession'))||0);}catch{return loginFallback;}}
function setSession(v){loginFallback=v;try{if(v)sessionStorage.setItem(storageKey('adminSession'),String(v));else sessionStorage.removeItem(storageKey('adminSession'));}catch{}}
function requireAdmin(){if(session()<Date.now())fail(401,'Inicia sesión en el panel de demostración.');}
function publicOrder(o){return {id:o.id,createdAt:o.createdAt,items:o.items,subtotal:o.subtotal,shipping:o.shipping,total:o.total,payment:o.payment,status:o.status,delivery:o.delivery,expiresAt:o.expiresAt};}
function release(db,o){if(o.reserved){for(const item of o.items){const p=db.products.find(x=>x.id===item.id);if(p)p.stock+=item.qty;}o.reserved=false;}}
function expire(db){let changed=false;for(const o of db.orders){if(o.payment==='pendiente'&&o.expiresAt<Date.now()){release(db,o);o.payment='expirado';o.status='cancelado';o.updatedAt=new Date().toISOString();changed=true;}}if(changed)save(db);}
function getBody(opt){if(!opt.body)return {};try{const data=JSON.parse(opt.body);if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'Datos inválidos.');return data;}catch(e){fail(400,'Solicitud inválida.');}}
function validateProduct(v,existing){
 const p={id:existing?.id||'p_'+token().slice(0,12),sku:str(v.sku,40).toUpperCase(),name:str(v.name,100),category:str(v.category,50),brand:str(v.brand,60),price:Number(v.price),stock:Number(v.stock),unit:str(v.unit,30),description:str(v.description,1200),image:Number(v.image),active:v.active!==false};
 if(!p.sku||!p.name||!categories.includes(p.category)||!p.unit||!Number.isSafeInteger(p.price)||p.price<1||p.price>100000000||!Number.isSafeInteger(p.stock)||p.stock<0||p.stock>1000000||!Number.isInteger(p.image)||p.image<0||p.image>59)fail(400,'Revisa referencia, nombre, categoría, precio, stock, unidad e imagen.');
 return p;
}
function route(p,opt){
 const m=(opt.method||'GET').toUpperCase(),v=getBody(opt),db=load();expire(db);
 if(p==='/api/config'&&m==='GET')return clone(settings(db));
 if(p==='/api/products'&&m==='GET')return clone(db.products.filter(x=>x.active));
 if(p==='/api/assistant'&&m==='POST'){
   if(typeof v.question!=='string'||!v.question.trim()||v.question.length>400)fail(400,'Escribe una pregunta de hasta 400 caracteres.');
   return clone(FerroAssistant.respond(v.question,db.products,settings(db)));
 }
 if(p==='/api/orders'&&m==='POST'){
   const c=v.customer||{},name=str(c.name,100),phone=str(c.phone,25).replace(/[\s-]/g,''),email=str(c.email,100),city=str(c.city,70),address=str(c.address,150),notes=str(c.notes,350),delivery=v.delivery;
   if(name.length<3||!/^\+?\d{7,15}$/.test(phone)||!/^\S+@\S+\.\S+$/.test(email)||c.consent!==true||!['pickup','delivery'].includes(delivery)||(delivery==='delivery'&&(!city||!address)))fail(400,'Completa todos los datos ficticios de contacto, entrega y autorización.');
   if(!Array.isArray(v.items)||!v.items.length||v.items.length>50)fail(400,'El carrito está vacío o excede el límite.');
   const qtys=new Map();
   for(const i of v.items){if(!i||typeof i.id!=='string'||!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>999)fail(400,'Cantidad inválida.');qtys.set(i.id,(qtys.get(i.id)||0)+i.qty);}
   return transact(db,next=>{
     const items=[];
     for(const [id,qty] of qtys){const pr=next.products.find(x=>x.id===id&&x.active);if(!pr||qty>pr.stock||qty>999)fail(409,'Stock insuficiente para '+(pr?.name||'un producto')+'. Actualiza el carrito.');pr.stock-=qty;items.push({id,sku:pr.sku,name:pr.name,unit:pr.unit,price:pr.price,qty});}
     const subtotal=items.reduce((a,i)=>a+i.price*i.qty,0),shipping=delivery==='pickup'||subtotal>=200000?0:8000,accessToken=token(),now=new Date().toISOString();
     const o={id:'PED-'+(++next.sequence),createdAt:now,updatedAt:now,customer:{name,phone,email,city:delivery==='delivery'?city:'',address:delivery==='delivery'?address:'',notes,consent:true},items,subtotal,shipping,total:subtotal+shipping,delivery,payment:'pendiente',status:'pendiente',accessToken,reserved:true,expiresAt:Date.now()+1800000};
     next.orders.unshift(o);return {...publicOrder(o),accessToken};
   });
 }
 if(p==='/api/payment/demo'&&m==='POST'){
   if(!['approved','declined','cancelled'].includes(v.result))fail(400,'Resultado no válido.');
   return transact(db,next=>{
     const o=next.orders.find(x=>x.id===v.id&&x.accessToken===v.accessToken);if(!o)fail(404,'Pedido no encontrado en este navegador.');
     if(o.payment!=='pendiente'||o.expiresAt<Date.now())fail(409,'El pedido de prueba ya fue procesado o expiró.');
     if(v.result==='approved'){o.payment='aprobado';o.status='confirmado';o.reserved=false;}
     else{release(next,o);o.payment=v.result==='declined'?'rechazado':'cancelado';o.status='cancelado';}
     o.updatedAt=new Date().toISOString();return publicOrder(o);
   });
 }
 if(p==='/api/orders/track'&&m==='POST'){
   const o=db.orders.find(x=>x.id===str(v.id,30).toUpperCase()&&x.accessToken===v.accessToken);
   if(!o)fail(404,'Pedido no encontrado en este navegador. Revisa el número y el código de prueba.');
   return clone(publicOrder(o));
 }
 if(p==='/api/admin/login'&&m==='POST'){
   // Credenciales intencionalmente públicas; no constituyen seguridad.
   if(v.username!=='admin'||v.password!=='MikeDemo2026!')fail(401,'Credenciales de demostración incorrectas.');
   setSession(Date.now()+8*3600000);return {ok:true};
 }
 if(p.startsWith('/api/admin/')){
   requireAdmin();
   if(p==='/api/admin/logout'&&m==='POST'){setSession(0);return {ok:true};}
   if(p==='/api/admin/data'&&m==='GET')return clone({products:db.products,orders:db.orders.map(({accessToken,...o})=>o),settings:settings(db)});
   if(p==='/api/admin/settings'&&m==='PUT'){
     const whatsapp=str(v.whatsapp,30).replace(/[\s+()-]/g,'');
     if(whatsapp&&!/^[1-9]\d{10,14}$/.test(whatsapp))fail(400,'Usa el número completo con código de país.');
     if(whatsapp.startsWith('57')&&whatsapp.length!==12)fail(400,'Para Colombia usa 57 seguido de los 10 dígitos del celular.');
     return transact(db,next=>{next.settings={whatsapp,businessHours:str(v.businessHours,160),pickupAddress:str(v.pickupAddress,180)};return settings(next);});
   }
   if(p==='/api/admin/products'&&m==='POST')return transact(db,next=>{const pr=validateProduct(v);if(next.products.some(x=>x.sku===pr.sku))fail(409,'La referencia ya existe.');next.products.push(pr);return pr;});
   if(/^\/api\/admin\/products\/[^/]+$/.test(p)&&m==='PUT')return transact(db,next=>{
     const id=decodeURIComponent(p.split('/').pop()),i=next.products.findIndex(x=>x.id===id);if(i<0)fail(404,'Producto no encontrado.');
     const pr=validateProduct(v,next.products[i]);if(next.products.some(x=>x.id!==id&&x.sku===pr.sku))fail(409,'La referencia ya existe.');next.products[i]=pr;return pr;
   });
   if(/^\/api\/admin\/orders\/[^/]+$/.test(p)&&m==='PUT')return transact(db,next=>{
     const id=decodeURIComponent(p.split('/').pop()),o=next.orders.find(x=>x.id===id);if(!o)fail(404,'Pedido no encontrado.');
     const allowed={pendiente:['cancelado'],confirmado:['preparando'],preparando:['despachado','listo'],despachado:['entregado'],listo:['entregado'],entregado:[],cancelado:[]};
     if(!(allowed[o.status]||[]).includes(v.status)||(v.status==='listo'&&o.delivery!=='pickup')||(v.status==='despachado'&&o.delivery!=='delivery'))fail(409,'Transición de estado no permitida.');
     if(v.status==='cancelado'){release(next,o);o.payment='cancelado';}o.status=v.status;o.updatedAt=new Date().toISOString();return publicOrder(o);
   });
 }
 fail(404,'Función de demostración no encontrada.');
}
async function call(path,opt={}){
 // Serializa operaciones entre pestañas cuando Web Locks está disponible.
 if(window.navigator?.locks?.request)return navigator.locks.request(storageKey('lock'),()=>route(path,opt));
 return route(path,opt);
}
window.FerroDemo={call,storageKey};
})();
