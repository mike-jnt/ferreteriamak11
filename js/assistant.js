(function(){
'use strict';
// Asistente local por reglas: consulta catálogo y configuración, no llama a servicios externos.
const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const pesos=v=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(v);
const action=(type,label,extra={})=>({type,label,...extra});
const human=()=>action('whatsapp','Hablar con un asesor');
const track=()=>action('track','Consultar mi pedido');
const catalog=(query='')=>action('catalog',query?'Ver resultados del catálogo':'Explorar catálogo',{query});
const answer=(message,actions=[],products=[])=>({message,actions,products});
const excluded=new Set('hola buenas buen dias tardes noches por favor gracias tienen tiene hay venden vender busca busco quiero necesito saber precio precios valor cuesta cuestan cuanto cuantos cuantas cual cuales de del la el las los en para un una unos unas que es son y con a al me mi disponible disponibles disponibilidad stock productos producto catalogo comprar compra comprarlo comprarla marca marcas referencia referencias tienen tienes venden ofrece ofrecen quiero ver muestran muestra dime decir digame compro comprarla comprarlo puedes puede ofrecen tienen muestran muestra muestrame mostrarme buscar buscarme pueden puedes mostrar mostrarme encontrar cotizar cotizacion cotizaciones donde cuando como cual algun alguna algo informacion detalles opciones opcion puede podria interes interesado interesada porfa presupuesto'.split(' '));
const singular=t=>t.length>4&&/(ores|ones|ales|iles|nes|ces)$/.test(t)?(t.endsWith('ces')?t.slice(0,-3)+'z':t.slice(0,-2)):t.length>3&&t.endsWith('s')?t.slice(0,-1):t;
const aliases={taladros:'taladro',atornillador:'destornillador',atornilladores:'destornillador',amoladora:'pulidora',esmeril:'pulidora',bombilla:'bombillo',foco:'bombillo',focos:'bombillo',tomas:'tomacorriente',enchufe:'tomacorriente',tuberia:'tubo',grifo:'griferia',llavegrifo:'griferia',alicates:'alicate',pinzas:'alicate',clavo:'puntilla',clavos:'puntilla',taquete:'chazo',taquetes:'chazo',pintura:'pintura'};
const canon=t=>singular(aliases[t]||t);
const tokens=x=>normalize(x).split(' ').filter(Boolean);
function searchProducts(q,products){
 const words=tokens(q).filter(t=>!excluded.has(t)&&t.length>=2&&(!/^\d+$/.test(t)||t.length>1)).map(canon);
 if(!words.length)return [];
 const norm=normalize(q), available=products.filter(p=>p.active);
 const explicit=available.filter(p=>norm.includes(normalize(p.sku)));
 if(explicit.length)return explicit;
 const scored=available.map(p=>{
  const names=new Set(tokens(p.name).map(canon)),refs=new Set(tokens(p.sku).map(canon)),cats=new Set(tokens(p.category).map(canon)),brands=new Set(tokens(p.brand).map(canon));
  let hits=0,score=0,strong=0;
  for(const word of new Set(words)){
    if(names.has(word)||refs.has(word)){score+=5;hits++;if(!/^\d+$/.test(word))strong++;}
    else if(cats.has(word)){score+=2;hits++;}
    else if(brands.has(word)){score+=1;hits++;}
  }
  const exact=words.length===1&&cats.has(words[0]);
  const numbers=words.filter(w=>/^\d+$/.test(w));
  const numericMismatch=numbers.some(w=>!names.has(w)&&!refs.has(w));
  if(numericMismatch)score-=4;
  return {p,score,hits,strong,exact,numericMismatch};
 }).filter(x=>x.score>0&&(x.strong>0||x.exact)&&x.hits>=1&&!x.numericMismatch);
 scored.sort((a,b)=>b.score-a.score||Number(b.p.stock>0)-Number(a.p.stock>0)||a.p.price-b.p.price);
 return scored.filter(x=>x.score>=(scored[0]?.score||0)-2).slice(0,5).map(x=>x.p);
}
function respond(question,products,config){
 const q=normalize(question);
 const has=(re)=>re.test(q);
 if(!q)return answer('Escribe una pregunta sobre productos, compras, entregas o pedidos.');
 if(has(/\b(tarjeta|clave|contrasena|codigo de seguridad|cvv|numero de tarjeta)\b/)&&has(/\b(mi|mis|enviar|compartir|dar|ingresar|numero|clave|contrasena|cvv)\b/))return answer('Por seguridad, no compartas contraseñas, códigos de consulta privados ni datos bancarios en el chat. El pago de esta versión es simulado.',[human()]);
 if(has(/\b(asesor|persona|humano|whatsapp|contacto|telefono|llamar|reclamo|queja|garantia|devolucion|reembolso|cambio|defectuoso|roto|dano|danado|equivocado|factura|facturacion|cotizacion|mayorista|por mayor|descuento especial)\b/)) {
   return answer(config.whatsapp?'Para cotizaciones especiales, garantías, novedades y atención personalizada, te comunico con un asesor. Puedes abrir WhatsApp y enviar tu consulta.':'Esta consulta necesita atención personalizada. El WhatsApp comercial aún no está configurado en esta demostración.',[human()]);
 }
 if(has(/\b(cancelar pedido|cancelar mi pedido|cancelar la compra|anular pedido|anular mi pedido|anular compra)\b/))return answer('Si aún tienes un pago pendiente, abre Mis pedidos y continúa el pago para cancelarlo y liberar la reserva. Si el pedido ya está confirmado o necesitas modificarlo, solicita atención de un asesor.',[track(),human()]);
 if(has(/\b(mi pedido|mis pedidos|mi compra|mis compras|numero de pedido|rastrear|seguimiento|estado del pedido|pedido ped|pedido confirmado|cuando llega mi|donde esta mi pedido|perdi el codigo|no tengo el codigo)\b/))return answer('Consulta el estado con el número de pedido y tu código privado de consulta. Si compraste en este navegador, también puedes verlo en tus pedidos recientes. No compartas ese código en el chat.',[track()]);
 if(has(/\b(pago rechazado|pago pendiente|pago fallido|problema de pago|pague|cobro|cobraron|no puedo pagar|pago duplicado)\b/))return answer('Esta tienda funciona con pagos de demostración, sin cobros reales. Si el pago se rechaza o cancela, se libera el stock reservado. Consulta el estado de tu pedido o solicita ayuda si necesitas validar una novedad.',[track(),human()]);
 if(has(/\b(horario|horarios|abren|cierran|apertura|atienden|atencion)\b/))return answer(config.businessHours?'Horario informado por la ferretería: '+config.businessHours+'.':'El horario de atención todavía no está registrado. Un asesor podrá confirmarlo cuando esté habilitado el contacto.',[human()]);
 if(has(/\b(direccion|ubicacion|ubicados|donde queda|donde estan|sucursal|punto fisico)\b/))return answer(config.pickupAddress?'Dirección registrada para recoger pedidos: '+config.pickupAddress+'.':'La dirección del punto de recogida todavía no está configurada.',[human()]);
 if(has(/\b(domicilio|domicilios|envio|envios|transporte|enviar|entrega|entregas|recoger|recogida|cobertura|despacho|despachan|retirar|retiro|flete|cuanto tarda|cuanto demora|cuanto se demora)\b/)){
   const pickup=config.pickupAddress?' Punto de recogida: '+config.pickupAddress+'.':' El punto de recogida aún no tiene dirección registrada.';
   return answer('Puedes elegir domicilio o recogida en tienda al finalizar la compra. En esta demo el domicilio cuesta '+pesos(config.shipping)+' y es gratuito desde '+pesos(config.freeShipping)+'; recoger no tiene costo.'+pickup+' Los plazos y cobertura reales deben ser confirmados por la ferretería.',[action('cart','Ver carrito'),human()]);
 }
 if(has(/\b(pagar|pago|pagos|como se paga|como pago|formas de pago|forma de pago|medio de pago|medios de pago|pasarela|efectivo|transferencia|pse|nequi|tarjetas|debito|credito)\b/))return answer('En este prototipo puedes simular un pago aprobado, rechazado o cancelado. No se realizan cobros y no se solicitan datos bancarios. En producción se habilitará la pasarela de pago del comercio.',[action('cart','Ir al carrito')]);
 if(has(/\b(como comprar|como compro|como hacer una compra|como hago una compra|como hago un pedido|hacer un pedido|proceso de compra|finalizar compra|registrarme|crear cuenta|carrito)\b/))return answer('Selecciona los productos, agrégalos al carrito, verifica cantidades y continúa al checkout. Recuerda completar nombre, celular, correo y método de entrega. No necesitas crear una cuenta.',[catalog(),action('cart','Abrir carrito')]);
 const matches=searchProducts(question,products);
 if(matches.length){
   return answer('Encontré estas referencias que pueden coincidir con tu búsqueda. El precio y las existencias se consultan al momento de responder. Confirma medidas y compatibilidad antes de comprar.',[catalog(matches.length===1?matches[0].sku:matches[0].category)],matches.map(p=>({id:p.id,sku:p.sku,name:p.name,price:p.price,stock:p.stock,unit:p.unit,image:p.image})));
 }
 if(has(/\b(ofertas|promociones|promocion|descuentos)\b/))return answer('Consulta los precios vigentes de cada referencia en el catálogo. En esta demo el domicilio es gratuito desde '+pesos(config.freeShipping)+'. Los descuentos comerciales adicionales todavía no están configurados.',[catalog(),human()]);
 if(has(/\b(categorias|catalogo|productos|stock|disponibilidad|precio|precios|ofertas)\b/)&&tokens(q).filter(t=>!excluded.has(t)).length===0)
   return answer('Puedes ver precios y existencias en el catálogo, buscar por nombre, marca o referencia y filtrar por categoría. ¿Qué producto o medida necesitas?',[catalog()]);
 if(/^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|gracias|muchas gracias)( |$)/.test(q)&&tokens(q).length<=4)return answer('¡Hola! Soy el asistente de FerroNexo. Puedo ayudarte con productos, precios, existencias, compra en línea, entregas y seguimiento de pedidos. ¿Qué necesitas?',[catalog(),track()]);
 if(has(/\b(tienen|busco|necesito|precio|cuesta|venden|disponibilidad|stock|referencia|comprar)\b/))
   return answer('No encontré una coincidencia exacta para esa consulta. Escribe el nombre del producto, la medida o el SKU. Si se trata de una referencia especial, un asesor puede ayudarte.',[catalog(),human()]);
 return answer('No tengo una respuesta confirmada para esa consulta. Puedo ayudarte a buscar productos, consultar precios y stock, métodos de entrega, realizar una compra o revisar un pedido. Para una consulta técnica o personalizada, habla con un asesor.',[catalog(),track(),human()]);
}
window.FerroAssistant={respond,searchProducts};
})();
