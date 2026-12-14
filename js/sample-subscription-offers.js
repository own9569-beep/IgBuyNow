export {allowedDemo} from './subscription-preview-host.js';
export const plans = [
 {id:'premium-complet', name:'Premium · Accès complet', short:'Premium complet'},
 {id:'premium-prive', name:'Premium · Profil privé', short:'Premium privé'},
 {id:'premium-partage', name:'Premium · Profil partagé', short:'Premium partagé'},
 {id:'standard-complet', name:'Standard · Accès complet', short:'Standard'},
 {id:'standard-pub', name:'Standard avec publicité', short:'Standard avec pub'}
];
const sellers=[
 ['lumi','Lumière Play','LP','#8759df','France',1,30,'Code d’activation',[699,1799,3299,5999]],
 ['cine','CinéCobalt','CC','#2e91b8','Europe',24,14,'Lien d’activation',[549,1899,null,6499]],
 ['stella','Stella Stream','SS','#d47e41','France',8,30,'Invitation',[749,1999,3599,null]],
 ['opal','Studio Opale','SO','#29a680','Europe',4,21,'Code d’activation',[629,1699,3149,5899]],
 ['pixels','Pixels & Popcorn','PP','#b85588','France',12,14,'Lien d’activation',[839,2699,null,7999]],
 ['nova','Nova Écran','NÉ','#a17739','France',6,30,'Code d’activation',[799,2199,4099,7599]],
 ['prisme','Prisme Digital','PD','#3973d8','Europe',2,14,'Invitation',[719,1899,3499,null]],
 ['verse','Versant Vidéo','VV','#437e93','Europe',12,14,'Code d’activation',[939,null,4499,8399]],
 ['atlas','Atelier Atlas','AA','#9166b9','France',4,30,'Lien d’activation',[649,1749,3299,null]],
 ['minuit','Écran Minuit','ÉM','#5562b4','International',24,7,'Invitation',[899,2599,4899,9199]],
 ['fable','Fable Numérique','FN','#ab5f62','Europe',6,21,'Code d’activation',[659,1949,3449,6149]],
 ['sillage','Sillage Studio','SS','#398477','France',3,30,'Code d’activation',[829,2249,null,7849]]
];
const durations=[1,3,6,12];
export const seed = sellers.flatMap(([sellerId,seller,initials,tone,region,hours,warranty,method,prices], i)=>{
 const extra=plans.filter((p,j)=>j>0&&(i+j)%3!==0);
 return [plans[0],...extra].flatMap((p,j)=>durations.flatMap((months,k)=>{
   const base=prices[k];if(base===null||(j>0&&k>0&&(i+j+k)%4===0))return [];
   return [{
     id:[sellerId,p.id,months].join(':'),sellerId,seller,initials,tone,region,hours,warranty,method,plan:p.id,months,
     cents:j===0?base:Math.max(249,base-(plans.indexOf(p)*55+(i%3)*15)*months),
     details:j%2===0?'Le vendeur précise les appareils compatibles et le délai d’activation avant validation.':'L’activation suit les conditions de la formule choisie. Vérifie la zone et le délai indiqués.'
   }];
 }));
});
export const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
export const money=cents=>euro.format(cents/100);
const key='ig-buy-now-offres-demo-v2';
export function readDemo(){
  try{
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    return seed.map(o=>{const x=rows.find(f=>f.id===o.id);return x?{...o,cents:x.cents}:o}).concat(rows.filter(x=>!seed.some(o=>o.id===x.id)));
  }catch{return seed.slice()}
}
export function saveDemo(offer){
 const rows=JSON.parse(localStorage.getItem(key)||'[]').filter(x=>x.id!==offer.id);
 localStorage.setItem(key,JSON.stringify([...rows,offer]));
}
export function choose(offers,{plan,months,region='all',sort='recommended'}){
 const out=offers.filter(o=>o.plan===plan&&o.months===months&&(region==='all'||o.region===region));
 const compare={cheapest:(a,b)=>a.cents-b.cents,fastest:(a,b)=>a.hours-b.hours||a.cents-b.cents,warranty:(a,b)=>b.warranty-a.warranty||a.cents-b.cents};
 return compare[sort]?out.sort(compare[sort]):out;
}
