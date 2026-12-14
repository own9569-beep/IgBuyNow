import {plans,readDemo,allowedDemo,choose,money} from './sample-subscription-offers.js';
const $=id=>document.getElementById(id);
const el=(tag,css,text)=>{const a=document.createElement(tag);if(css)a.className=css;if(text!=null)a.textContent=text;return a};
const button=(text,css,fn)=>{const a=el('button',css,text);a.type='button';a.addEventListener('click',fn);return a};
const state={plan:plans[0].id,months:1,region:'all',sort:'recommended',page:1,seller:null};
const size=5;
const input=new URLSearchParams(location.search);
const offers=allowedDemo()?readDemo():[];
const planName=id=>plans.find(p=>p.id===id)?.name||'';
const relevant=()=>choose(offers,state);
const selected=()=>relevant().find(x=>x.sellerId===state.seller)||null;
const pressed=(a,v)=>a.setAttribute('aria-pressed',String(v));
const spec=(name,value)=>{const item=el('div','');item.append(el('dt','',name),el('dd','',value));return item};
const studioLink=$('subStudioLink');
function updateUrl(){
 const q=new URLSearchParams({plan:state.plan,duree:String(state.months)});
 if(state.page>1)q.set('page',String(state.page));if(state.seller)q.set('vendeur',state.seller);
 if(state.region!=='all')q.set('zone',state.region);if(state.sort!=='recommended')q.set('tri',state.sort);
 history.replaceState(null,'','?'+q);
}
function pickPage(i){
 state.page=i;state.seller=null;render();
 $('subSellerTitle').focus({preventScroll:true});$('subSellerTitle').scrollIntoView({block:'start',behavior:'instant'});
}
function listSummary(o){
 const d=el('dl','subSpecs');
 d.append(spec('Vendeur',o.seller),spec('Formule',planName(o.plan)),spec('Durée',o.months+' mois'),spec('Zone',o.region));
 return d;
}
function renderSummary(){
 const o=selected(), box=$('subSummary');box.replaceChildren();$('subReview').disabled=!o;
 if(!o){box.append(el('p','subMuted','Aucune offre pour ces filtres.'));return;}
 const p=el('div','subTotal');p.append(el('strong','',money(o.cents)),el('small','',money(o.cents/o.months)+' / mois'));
 box.append(listSummary(o),p);
 studioLink.href='./offres-demo-vendeur.html?vendeur='+encodeURIComponent(o.sellerId)+'&plan='+encodeURIComponent(o.plan);
}
function drawOptions(){
 $('subPlans').replaceChildren(...plans.map(p=>{
  const a=button(p.name,'subPlan',()=>{
    state.plan=p.id;state.seller=null;state.page=1;
    const matches=offers.filter(o=>o.plan===p.id);
    if(!matches.some(o=>o.months===state.months))state.months=Math.min(...matches.map(o=>o.months));
    render();[...$('subPlans').children].find(x=>x.dataset.key===p.id)?.focus();
  });a.dataset.key=p.id;pressed(a,p.id===state.plan);return a;
 }));
 const durations=[...new Set(offers.filter(o=>o.plan===state.plan).map(o=>o.months))].sort((a,b)=>a-b);
 $('subDurations').replaceChildren(...durations.map(n=>{
  const cheapest=Math.min(...offers.filter(o=>o.plan===state.plan&&o.months===n).map(o=>o.cents));
  const a=button(null,'subDuration',()=>{state.months=n;state.seller=null;state.page=1;render();[...$('subDurations').children].find(x=>Number(x.dataset.months)===n)?.focus();});
  a.dataset.months=n;pressed(a,n===state.months);a.append(el('strong','',n+' mois'),el('span','','Dès '+money(cheapest)),el('small','',money(cheapest/n)+' / mois'));return a;
 }));
}
function sellerCard(o){
 const expanded=o.sellerId===state.seller;
 const card=el('article','subSeller'+(expanded?' isSelected':''));
 const toggle=button(null,'subSellerToggle',()=>{state.seller=o.sellerId;render();document.getElementById('seller-'+o.sellerId)?.focus({preventScroll:true})});
 toggle.id='seller-'+o.sellerId;toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-controls','seller-panel-'+o.sellerId);
 const logo=el('span','subSellerAvatar',o.initials);logo.style.setProperty('--tone',o.tone);logo.setAttribute('aria-hidden','true');
 const info=el('span','subSellerMeta');info.append(el('strong','',o.seller),el('small','',o.region+' · '+(o.hours===1?'Sous 1 h':'Sous '+o.hours+' h')));
 const price=el('span','subSellerPrice');price.append(el('strong','',money(o.cents)),el('small','',money(o.cents/o.months)+' / mois'));
 const arrow=el('span','subChevron',expanded?'⌃':'⌄');arrow.setAttribute('aria-hidden','true');toggle.append(logo,info,price,arrow);card.append(toggle);
 const details=el('div','subDetail');details.id='seller-panel-'+o.sellerId;details.hidden=!expanded;
 details.append(el('p','subMuted','Exemple de conditions vendeur'),el('h3','','Ce que cette offre inclut.'));
 const d=el('dl','subSpecs');d.append(spec('Mode d’activation',o.method),spec('Garantie simulée',o.warranty+' jours'),spec('Zone',o.region),spec('Durée',o.months+' mois'));
 details.append(d,el('p','subNote',o.details));card.append(details);return card;
}
function render(){
 const list=relevant(), max=Math.max(1,Math.ceil(list.length/size));state.page=Math.max(1,Math.min(state.page,max));
 const page=list.slice((state.page-1)*size,state.page*size);
 if(!page.some(o=>o.sellerId===state.seller))state.seller=page[0]?.sellerId||null;
 drawOptions();
 $('subCount').textContent=list.length?(list.length+' vendeur'+(list.length===1?'':'s')+' fictif'+(list.length===1?'':'s')+' · '+state.months+' mois'):'Aucun vendeur ne correspond à ces filtres.';
 $('subOffers').replaceChildren(...page.map(sellerCard));
 if(!list.length){const reset=button('Effacer le filtre de zone','subPageButton',()=>{state.region='all';$('subRegion').value='all';render()});$('subOffers').append(reset)}
 const nav=$('subPagination');nav.replaceChildren();nav.hidden=max<2;
 const p=(n,label,name)=>{const a=button(label,'subPageButton',()=>pickPage(n));a.setAttribute('aria-label',name);return a};
 const prev=p(state.page-1,'‹','Page précédente');prev.disabled=state.page===1;nav.append(prev);
 for(let i=1;i<=max;i++){const a=p(i,String(i),'Page '+i);if(i===state.page)a.setAttribute('aria-current','page');nav.append(a)}
 const next=p(state.page+1,'›','Page suivante');next.disabled=state.page===max;nav.append(next);
 renderSummary();updateUrl();
}
if(!allowedDemo()){
 $('subBanner').hidden=true;$('subUnavailable').hidden=false;
}else{
 const plan=input.get('plan');if(plans.some(p=>p.id===plan))state.plan=plan;
 const duration=Number(input.get('duree'));if(offers.some(o=>o.plan===state.plan&&o.months===duration))state.months=duration;
 state.page=Number.isInteger(Number(input.get('page')))&&Number(input.get('page'))>0?Number(input.get('page')):1;state.seller=input.get('vendeur');
 const requestedPage=input.get('page');
 if([...$('subRegion').options].some(o=>o.value===input.get('zone')))state.region=input.get('zone');
 if([...$('subSort').options].some(o=>o.value===input.get('tri')))state.sort=input.get('tri');
 if(!requestedPage&&state.seller){const at=relevant().findIndex(o=>o.sellerId===state.seller);if(at>=0)state.page=1+Math.floor(at/size)}
 $('subRegion').value=state.region;$('subSort').value=state.sort;
 for(const [id,key] of [['subRegion','region'],['subSort','sort']])$(id).addEventListener('change',()=>{state[key]=$(id).value;state.page=1;state.seller=null;render()});
 $('subReview').addEventListener('click',()=>{const o=selected();if(!o)return;$('subDialogDetails').replaceChildren(listSummary(o),el('p','subDialogTotal','Total simulé : '+money(o.cents)));$('subDialog').showModal();});
 $('subDialog').querySelector('.subClose').addEventListener('click',()=>$('subDialog').close());
 $('subApp').hidden=false;render();
}
