'use strict';
const {respond}=require('./assistant');
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const ROOT=__dirname, PUBLIC=path.join(ROOT,'public'), DB=process.env.DB_FILE||path.join(ROOT,'data','store.json');
const PORT=Number(process.env.PORT||3000), HOST=process.env.HOST||'127.0.0.1';
const ADMIN_USER=process.env.ADMIN_USER||'admin', ADMIN_PASSWORD=process.env.ADMIN_PASSWORD||'MikeDemo2026!';
if(!['127.0.0.1','localhost','::1'].includes(HOST)) throw Error('Esta versión de pruebas solo admite ejecución local.');
const seed=JSON.parse(fs.readFileSync(path.join(ROOT,'data','seed.json'),'utf8'));
const sessions=new Map(), loginAttempts=new Map(), ttl=30*60*1000;
const categories=['Herramientas','Construcción','Plomería','Electricidad','Pinturas','Tornillería','Jardinería'];
const defaults={whatsapp:'',businessHours:'',pickupAddress:''};
const catalogVersion=2;
let db=fs.existsSync(DB)?JSON.parse(fs.readFileSync(DB,'utf8')):{products:seed.map(p=>({...p,active:true})),orders:[],sequence:1000,settings:{...defaults},catalogVersion};
function save(next){fs.mkdirSync(path.dirname(DB),{recursive:true});fs.writeFileSync(DB+'.tmp',JSON.stringify(next,null,2),{mode:0o600});fs.renameSync(DB+'.tmp',DB);db=next;}
if(!fs.existsSync(DB))save(db);
else if(db.catalogVersion!==catalogVersion||!db.settings){
 // Añade nuevas referencias de muestra una sola vez, conservando las existentes y los pedidos.
 const next=structuredClone(db);
 const ids=new Set(next.products.map(p=>p.id)),skus=new Set(next.products.map(p=>p.sku));
 if(next.catalogVersion!==catalogVersion)for(const p of seed)if(!ids.has(p.id)&&!skus.has(p.sku))next.products.push({...p,active:true});
 next.settings={...defaults,...next.settings};next.catalogVersion=catalogVersion;save(next);
}
function config(){return {categories,paymentMode:'demo',shipping:8000,freeShipping:200000,currency:'COP',...defaults,...db.settings};}
function tx(fn){const copy=structuredClone(db), result=fn(copy);save(copy);return result;}
function fail(status,message){throw Object.assign(new Error(message),{status});}
function json(res,status,value){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
function token(){return crypto.randomBytes(24).toString('hex');}
function str(v,max=120){return typeof v==='string'?v.trim().slice(0,max):'';}
function hash(v){return crypto.createHash('sha256').update(v).digest();}
function same(a,b){return crypto.timingSafeEqual(hash(String(a)),hash(String(b)));}
function parseCookie(req){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('mike_session='))?.split('=')[1];}
function admin(req){let k=parseCookie(req),s=sessions.get(k);if(!s||s.expires<Date.now()){sessions.delete(k);fail(401,'Inicia sesión para continuar.');}return s;}
async function body(req){if(!String(req.headers['content-type']).startsWith('application/json'))fail(415,'Se requiere JSON.');let chunks=[],size=0;for await(const c of req){size+=c.length;if(size>200000)fail(413,'Solicitud demasiado grande.');chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{fail(400,'JSON inválido.');}}
function release(copy,o){if(o.reserved){for(const item of o.items){let p=copy.products.find(p=>p.id===item.id);if(p)p.stock+=item.qty;}o.reserved=false;}}
function expire(){if(db.orders.some(o=>o.payment==='pendiente'&&o.expiresAt<Date.now()))tx(copy=>{for(const o of copy.orders)if(o.payment==='pendiente'&&o.expiresAt<Date.now()){release(copy,o);o.payment='expirado';o.status='cancelado';o.updatedAt=new Date().toISOString();}});}
function publicOrder(o){return {id:o.id,createdAt:o.createdAt,items:o.items,subtotal:o.subtotal,shipping:o.shipping,total:o.total,payment:o.payment,status:o.status,delivery:o.delivery,expiresAt:o.expiresAt};}
function validateProduct(v, existing){const p={id:existing?.id||'p_'+token().slice(0,12),sku:str(v.sku,40).toUpperCase(),name:str(v.name,100),category:str(v.category,50),brand:str(v.brand,60),price:Number(v.price),stock:Number(v.stock),unit:str(v.unit,30),description:str(v.description,1200),image:Number(v.image),active:v.active!==false};if(!p.sku||!p.name||!categories.includes(p.category)||!p.unit||!Number.isSafeInteger(p.price)||p.price<1||p.price>100000000||!Number.isSafeInteger(p.stock)||p.stock<0||p.stock>1000000||!Number.isInteger(p.image)||p.image<0||p.image>59)fail(400,'Revisa referencia, nombre, categoría, precio, stock, unidad e imagen.');return p;}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'");
try{
const url=new URL(req.url,'http://localhost'), p=url.pathname, m=req.method;
if(p.startsWith('/api/')){
if(m!=='GET'){const origin=req.headers.origin;if(origin&&origin!=='http://'+req.headers.host)fail(403,'Origen no autorizado.');}
expire();
if(p==='/api/config'&&m==='GET')return json(res,200,config());
if(p==='/api/assistant'&&m==='POST'){const v=await body(req);if(!v||typeof v.question!=='string'||!v.question.trim()||v.question.length>400)fail(400,'Escribe una pregunta de hasta 400 caracteres.');return json(res,200,respond(v.question,db.products,config()));}
if(p==='/api/products'&&m==='GET')return json(res,200,db.products.filter(p=>p.active));
if(p==='/api/orders'&&m==='POST'){
 const v=await body(req),c=v.customer||{},name=str(c.name,100),phone=str(c.phone,25).replace(/[\s-]/g,''),email=str(c.email,100),city=str(c.city,70),address=str(c.address,150),notes=str(c.notes,350),delivery=v.delivery;
 if(name.length<3||!/^\+?\d{7,15}$/.test(phone)||!/^\S+@\S+\.\S+$/.test(email)||c.consent!==true||!['pickup','delivery'].includes(delivery)||(delivery==='delivery'&&(!city||!address)))fail(400,'Completa los datos de contacto, entrega y autorización.');
 if(!Array.isArray(v.items)||!v.items.length||v.items.length>50)fail(400,'El carrito está vacío o excede el límite.');
 const quantities=new Map();for(const i of v.items){if(!i||typeof i.id!=='string'||!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>999)fail(400,'Cantidad inválida.');quantities.set(i.id,(quantities.get(i.id)||0)+i.qty);}
 const result=tx(copy=>{const items=[];for(const [id,qty] of quantities){const pr=copy.products.find(x=>x.id===id&&x.active);if(!pr||qty>pr.stock||qty>999)fail(409,'Stock insuficiente para '+(pr?.name||'un producto')+'. Actualiza el carrito.');pr.stock-=qty;items.push({id,sku:pr.sku,name:pr.name,unit:pr.unit,price:pr.price,qty});}
 const subtotal=items.reduce((a,i)=>a+i.price*i.qty,0),shipping=delivery==='pickup'||subtotal>=200000?0:8000;const accessToken=token();const o={id:'PED-'+(++copy.sequence),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),customer:{name,phone,email,city:delivery==='delivery'?city:'',address:delivery==='delivery'?address:'',notes,consent:true},items,subtotal,shipping,total:subtotal+shipping,delivery,payment:'pendiente',status:'pendiente',accessToken,reserved:true,expiresAt:Date.now()+ttl};copy.orders.unshift(o);return {...publicOrder(o),accessToken};});return json(res,201,result);
}
if(p==='/api/payment/demo'&&m==='POST'){const v=await body(req);if(!['approved','declined','cancelled'].includes(v.result))fail(400,'Resultado no válido.');const order=tx(copy=>{const o=copy.orders.find(o=>o.id===v.id&&same(o.accessToken,v.accessToken));if(!o)fail(404,'Pedido no encontrado.');if(o.payment!=='pendiente')fail(409,'El pedido ya fue procesado.');if(o.expiresAt<Date.now())fail(409,'Reserva vencida.');if(v.result==='approved'){o.payment='aprobado';o.status='confirmado';o.reserved=false;}else{release(copy,o);o.payment=v.result==='declined'?'rechazado':'cancelado';o.status='cancelado';}o.updatedAt=new Date().toISOString();return publicOrder(o);});return json(res,200,order);}
if(p==='/api/orders/track'&&m==='POST'){const v=await body(req),o=db.orders.find(o=>o.id===str(v.id,30).toUpperCase()&&same(o.accessToken,v.accessToken));if(!o)fail(404,'Pedido no encontrado.');return json(res,200,publicOrder(o));}
if(p==='/api/admin/login'&&m==='POST'){const v=await body(req),ip=req.socket.remoteAddress||'local',a=loginAttempts.get(ip)||{count:0,until:Date.now()+60000};if(a.until<Date.now()){a.count=0;a.until=Date.now()+60000;}if(a.count>=8)fail(429,'Demasiados intentos. Espera un minuto.');a.count++;loginAttempts.set(ip,a);if(!same(v.username,ADMIN_USER)||!same(v.password,ADMIN_PASSWORD))fail(401,'Credenciales incorrectas.');loginAttempts.delete(ip);const k=token();sessions.set(k,{expires:Date.now()+8*3600000});res.setHeader('Set-Cookie','mike_session='+k+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');return json(res,200,{ok:true});}
if(p.startsWith('/api/admin/')){admin(req);
 if(p==='/api/admin/logout'&&m==='POST'){sessions.delete(parseCookie(req));res.setHeader('Set-Cookie','mike_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return json(res,200,{ok:true});}
 if(p==='/api/admin/data'&&m==='GET')return json(res,200,{products:db.products,orders:db.orders.map(({accessToken,...o})=>o),settings:config()});
 if(p==='/api/admin/settings'&&m==='PUT'){const v=await body(req);if(!v||typeof v!=='object')fail(400,'Datos inválidos.');const whatsapp=str(v.whatsapp,30).replace(/[\s+()-]/g,'');if(whatsapp&&!/^[1-9]\d{10,14}$/.test(whatsapp))fail(400,'Escribe el número completo con código de país, por ejemplo 57 seguido de 10 dígitos en Colombia.');if(whatsapp.startsWith('57')&&whatsapp.length!==12)fail(400,'Para Colombia usa 57 seguido de los 10 dígitos del celular.');const settings={whatsapp,businessHours:str(v.businessHours,160),pickupAddress:str(v.pickupAddress,180)};tx(copy=>{copy.settings=settings;});return json(res,200,config());}
 if(p==='/api/admin/products'&&m==='POST'){const v=await body(req);const saved=tx(copy=>{const pr=validateProduct(v);if(copy.products.some(p=>p.sku===pr.sku))fail(409,'La referencia ya existe.');copy.products.push(pr);return pr;});return json(res,201,saved);}
 if(/^\/api\/admin\/products\/[^/]+$/.test(p)&&m==='PUT'){const id=p.split('/').pop(),v=await body(req);const saved=tx(copy=>{const i=copy.products.findIndex(x=>x.id===id);if(i<0)fail(404,'Producto no encontrado.');const pr=validateProduct(v,copy.products[i]);if(copy.products.some(x=>x.id!==id&&x.sku===pr.sku))fail(409,'La referencia ya existe.');copy.products[i]=pr;return pr;});return json(res,200,saved);}
 if(/^\/api\/admin\/orders\/[^/]+$/.test(p)&&m==='PUT'){const id=p.split('/').pop(),v=await body(req);return json(res,200,tx(copy=>{const o=copy.orders.find(x=>x.id===id);if(!o)fail(404,'Pedido no encontrado.');const allowed={pendiente:['cancelado'],confirmado:['preparando'],preparando:['despachado','listo'],despachado:['entregado'],listo:['entregado'],entregado:[],cancelado:[]};if(!(allowed[o.status]||[]).includes(v.status)||(v.status==='listo'&&o.delivery!=='pickup')||(v.status==='despachado'&&o.delivery!=='delivery'))fail(409,'Transición de estado no permitida.');if(v.status==='cancelado'){release(copy,o);o.payment='cancelado';}o.status=v.status;o.updatedAt=new Date().toISOString();return publicOrder(o);}));}
}
return json(res,404,{error:'Ruta no encontrada.'});
}
if(!['GET','HEAD'].includes(m))fail(405,'Método no permitido.');
const relative=p==='/'?'index.html':p==='/admin'?'admin.html':decodeURIComponent(p).slice(1), f=path.resolve(PUBLIC,relative);if(!f.startsWith(PUBLIC+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())fail(404,'No encontrado.');
res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});if(m==='HEAD')return res.end();fs.createReadStream(f).pipe(res);
}catch(err){if(!err.status)console.error(err);if(!res.headersSent)json(res,err.status||500,{error:err.status?err.message:'Error interno. Intenta de nuevo.'});else res.end();}
});
server.listen(PORT,HOST,()=>console.log('Tienda: http://'+HOST+':'+PORT+' | Admin: /admin | PAGOS SIMULADOS'));
