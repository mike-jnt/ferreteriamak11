'use strict';
window.Mike={
 money:v=>new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(v),
 esc:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 imageLabels:['Taladro','Pulidora','Flexómetro','Martillo','Llave','Tornillería','PVC','Extensión','Manguera','Caja','Pintura: rodillo','Protección','Destornilladores','Alicates','Llaves combinadas','Copas y carraca','Sierra circular','Sierra caladora','Lijadora','Brocas','Llana','Nivel','Cincel','Carretilla','Pala','Cortadora cerámica','Malla drywall','Cemento','Válvula','Grifería','Flexible','PTFE','Tubo PVC','Cortatubos','Ducha','Sifón','Tomacorriente','Interruptor','Bombillo','Cable','Caja eléctrica','Termomagnético','Probador tensión','Cinta aislante','Pintura: envase','Brocha','Cinta enmascarar','Lijas','Sellante','Espátula','Chazos','Tornillos madera','Arandelas','Puntillas','Bisagras','Candado','Tijeras poda','Rastrillo','Pistola riego','Guantes'],
 photoStyle:n=>{n=Math.max(0,Math.min(59,Math.floor(Number(n)||0)));const asset=file=>new URL('./assets/'+file,document.baseURI).href;if(n===36)return "--img:url('"+asset('outlet.png')+"');--size:100% 100%;--px:50%;--py:50%";let rows=3,idx=n,file='products.png';if(n>=12){rows=4;const group=Math.floor((n-12)/16);idx=(n-12)%16;file=['products-a.png','products-b.png','products-c.png'][group];}return "--img:url('"+asset(file)+"');--size:400% "+(rows*100)+"%;--px:"+(idx%4*100/3)+"%;--py:"+(Math.floor(idx/4)*100/(rows-1))+"%";},
 photo:(n,extra='')=>'<div class="product-photo '+extra+'" style="'+Mike.photoStyle(n)+'" aria-hidden="true"></div>',
 api:(url,opt={})=>window.FerroDemo.call(url,opt),
 status:s=>({pendiente:'Pendiente',confirmado:'Confirmado',preparando:'Preparando',despachado:'Despachado',listo:'Listo para recoger',entregado:'Entregado',cancelado:'Cancelado',aprobado:'Aprobado',rechazado:'Rechazado',expirado:'Expirado'}[s]||s),
 date:d=>new Date(d).toLocaleString('es-CO',{dateStyle:'medium',timeStyle:'short'})
};
