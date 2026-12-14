import {allowedDemo} from './subscription-preview-host.js';
import {orders,balances,payoutMethods,split,quote} from './seller-balance-model.js';
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
const el=(tag,css,text)=>{const a=document.createElement(tag);if(css)a.className=css;if(text!=null)a.textContent=text;return a};
const key='ig-finance-preview-v1';
const initial=()=>({name:'',payer:'seller',ready:[],payouts:[]});
function load(){try{return JSON.parse(localStorage.getItem(key))||initial()}catch{return initial()}}
let state=load(),method='paypal',draft=null;
function save(){
 try{localStorage.setItem(key,JSON.stringify(state));return true}
 catch{notify('Le navigateur ne permet pas de garder cette simulation après fermeture.',true);return false}
}
function notify(text,bad=false){$('finStatus').textContent=text;$('finStatus').dataset.error=String(bad)}
const readAmount=()=>Math.round($('finAmount').valueAsNumber*100);
function updateQuote(){
 const m=payoutMethods[method];
 $('finFee').textContent=money(m.fee);$('finDelay').textContent=m.delay;
 const cents=readAmount();
 $('finNet').textContent=Number.isSafeInteger(cents)&&cents>=500&&cents<=balances(state).available?money(cents-m.fee):'—';
}
function render(){
 const b=balances(state);
 for(const [id,n] of [['finAvailable',b.available],['finPending',b.pending],['finReserved',b.reserved],['finPaid',b.paid]])$(id).textContent=money(n);
 $('finProfileState').textContent=state.name?'Profil fictif actif : '+state.name+'. Aucun compte réel n’a été créé.':'Pour simuler un retrait, crée un profil ou utilise le profil démo.';
 $('finMethodName').textContent=payoutMethods[method].label;
 const ready=state.ready.includes(method);
 $('finConnect').disabled=!state.name||ready;
 $('finConnect').textContent=ready?'Destination test prête':'Ajouter une destination test';
 $('finDestinationState').textContent=ready?(method==='paypal'?'Solde PayPal fictif':'Compte bancaire fictif'):state.name?'Aucune destination de test pour cette méthode.':'Crée un profil test pour continuer.';
 $('finReview').disabled=!ready||b.available<500;
 $('finPayer').value=state.payer;$('finPayer').disabled=state.payouts.length>0;
 $('finCommission').textContent=state.payer==='seller'?'Exemple : sur une vente à 20,00 €, la plateforme garde 2,00 € et le vendeur reçoit 18,00 €, avant frais éventuels de retrait.':'Exemple : pour un prix vendeur de 20,00 €, l’acheteur paie 22,00 € et la plateforme garde 2,00 €, avant autres frais éventuels.';
 $('finOrders').replaceChildren(...orders.map(o=>{
   const n=split(o.gross,state.payer),row=el('div','finLine'),left=el('div'),right=el('div','finLineAmount');
   left.append(el('strong','',o.name),el('small','',o.id+' · '+(o.status==='pending'?'En attente':'Disponible')));
   const who=state.payer==='buyer'?' côté acheteur':'';
   right.append(el('strong','',money(n.net)+' net'),el('small','',money(n.buyer)+' payé · '+money(n.commission)+' de commission'+who));row.append(left,right);return row;
 }));
 const hist=$('finHistory');hist.replaceChildren();
 if(!state.payouts.length)hist.append(el('p','finSoft','Aucun retrait simulé pour le moment.'));
 for(const p of [...state.payouts].reverse()){
   const row=el('div','finLine finHistoryRow'),left=el('div'),right=el('div','finLineAmount');
   left.append(el('strong','',payoutMethods[p.method].label),el('small','',p.status==='paid'?'Reçu (simulation)':'En cours (simulation)'));
   right.append(el('strong','',money(p.received)+' net'),el('small','',money(p.fee)+' de frais'));
   row.append(left,right);
   if(p.status==='pending'){
     const done=el('button','finSecondary','Simuler la réception');done.type='button';
     done.onclick=()=>{state=load();const current=state.payouts.find(x=>x.id===p.id);if(!current||current.status!=='pending')return;current.status='paid';save();render();notify('Retrait marqué reçu dans la démo. Aucun fonds réel envoyé.')};
     row.append(done);
   }
   hist.append(row);
 }
 for(const btn of document.querySelectorAll('.finMethod'))btn.setAttribute('aria-pressed',String(btn.dataset.method===method));
 updateQuote();
}
if(!allowedDemo())$('finClosed').hidden=false;
else{
 $('finStudio').hidden=false;render();
 function profile(name){state=load();state.name=name;save();render()}
 $('finProfile').onsubmit=e=>{e.preventDefault();const n=$('finName').value.trim();if(n.length>=3)profile(n)};
 $('finAuto').onclick=()=>profile('Studio Opale');
 $('finPayer').onchange=()=>{state=load();if(!state.payouts.length){state.payer=$('finPayer').value;save()}render()};
 for(const b of document.querySelectorAll('.finMethod'))b.onclick=()=>{method=b.dataset.method;notify('');render()};
 $('finConnect').onclick=()=>{state=load();if(!state.name)return;state.ready=[...new Set([...state.ready,method])];save();render();notify('Destination fictive ajoutée. Aucune coordonnée n’a été enregistrée.')};
 $('finAmount').oninput=()=>{notify('');updateQuote()};
 $('finWithdrawal').onsubmit=e=>{e.preventDefault();state=load();try{draft=quote(state,method,readAmount());$('finDialogSummary').textContent=money(draft.amount)+' de solde → '+money(draft.received)+' reçus via '+payoutMethods[method].label+' après '+money(draft.fee)+' de frais simulés.';$('finDialog').showModal()}catch(err){notify(err.message,true)}};
 $('finCancel').onclick=()=>$('finDialog').close();
 $('finConfirm').onclick=()=>{
  if(!draft)return;
  state=load();
  try{const p=quote(state,draft.method,draft.amount);state.payouts.push({...p,id:crypto.randomUUID()});draft=null;save();$('finDialog').close();$('finAmount').value='';render();notify('Retrait simulé ajouté à l’historique. Aucun fonds réel envoyé.')}
  catch(err){$('finDialog').close();notify(err.message,true)}
 };
}
