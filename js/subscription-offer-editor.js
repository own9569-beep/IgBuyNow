import {plans,seed,allowedDemo,readDemo,saveDemo,money} from './sample-subscription-offers.js';
const $=id=>document.getElementById(id);
const sellers=new Map(seed.map(o=>[o.sellerId,o]));
const seller=$('subEditSeller'), plan=$('subEditPlan'), dur=$('subEditMonths'), price=$('subEditPrice'), status=$('subEditStatus');
const q=new URLSearchParams(location.search);
const option=(label,value)=>new Option(label,value);
function refresh(){
 const all=readDemo().filter(o=>o.sellerId===seller.value&&o.plan===plan.value).sort((a,b)=>a.months-b.months);
 const selected=all.find(o=>o.months===dur.valueAsNumber);
 price.value=selected?selected.cents/100:'';
 const nodes=all.map(o=>{const box=document.createElement('div');const time=document.createElement('span');time.textContent=o.months+' mois';const amount=document.createElement('strong');amount.textContent=money(o.cents);box.append(time,amount);return box;});
 $('subEditRange').replaceChildren(...nodes);
 $('subEditVisit').href='./netflix-apercu.html?'+new URLSearchParams({plan:plan.value,duree:dur.value,vendeur:seller.value,tri:'cheapest',zone:sellers.get(seller.value).region});
}
if(!allowedDemo())$('subEditUnavailable').hidden=false;
else{
 for(const [id,s] of sellers)seller.append(option(s.seller,id));
 for(const p of plans)plan.append(option(p.name,p.id));
 if(sellers.has(q.get('vendeur')))seller.value=q.get('vendeur');
 if(plans.some(p=>p.id===q.get('plan')))plan.value=q.get('plan');
 for(const e of [seller,plan,dur])e.addEventListener('change',()=>{status.textContent='';refresh()});
 $('subEditForm').addEventListener('submit',e=>{
  e.preventDefault();
  const base=sellers.get(seller.value), months=dur.valueAsNumber,cents=Math.round(price.valueAsNumber*100);
  if(!base||!Number.isInteger(months)||months<1||months>24||!Number.isInteger(cents)||cents<1||cents>999900)return;
  try{
   saveDemo({...base,id:[base.sellerId,plan.value,months].join(':'),plan:plan.value,months,cents});
   refresh();status.textContent='Tarif enregistré dans ce navigateur pour le test.';
  }catch{status.textContent='Ce navigateur ne permet pas l’enregistrement local.';}
 });
 $('subEditApp').hidden=false;refresh();
}
