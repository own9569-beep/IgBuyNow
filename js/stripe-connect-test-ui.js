const $=id=>document.getElementById(id);
const state=$('stripeState'),pay=$('stripePay'),refresh=$('stripeRefresh'),onboard=$('stripeOnboard');
const money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
const q=new URLSearchParams(location.search);
$('close').addEventListener('click',()=>$('modal').classList.remove('show'));
$('modal').addEventListener('click',event=>{if(event.target===$('modal'))$('modal').classList.remove('show')});
document.addEventListener('keydown',event=>{if(event.key==='Escape')$('modal').classList.remove('show')});
const messages={
 login_required:'Connexion administrateur nécessaire.',
 admin_only:'Ce test est réservé aux administrateurs.',
 preview_only:'Le test n’est disponible que sur l’aperçu Vercel.',
 test_key_missing:'Clé Stripe de test non configurée sur cet aperçu.',
 test_account_missing:'Compte vendeur Stripe de test non configuré.',
 stripe_test_credentials:'Stripe refuse la clé de test ou les permissions associées.',
 stripe_test_account:'Le compte vendeur de test est inaccessible depuis cette clé.',
 seller_onboarding_required:'Termine l’inscription du vendeur test sur Stripe pour autoriser les transferts.',
 receipt_not_found:'Cette session de test n’est pas liée à ce compte administrateur.',
 receipt_mismatch:'Stripe n’a pas confirmé le détail prévu pour cette session.',
 stripe_busy:'Stripe est temporairement occupé. Réessaie dans un instant.'
};
async function request(action,more={}){
 const {db}=await import('./client.js');
 const {data:{session}}=await db.auth.getSession();
 if(!session?.access_token)throw Error('login_required');
 const response=await fetch('./api/stripe-connect-test',{
  method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
  body:JSON.stringify({action,...more}),cache:'no-store'
 });
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('preview_only');
 const result=await response.json();if(!response.ok)throw Error(result.error||'unexpected_error');
 return result;
}
function notice(e){state.textContent=messages[e.message]||'La connexion au mode test est indisponible. Réessaie.';$('stripeLogin').hidden=e.message!=='login_required';}
async function check(){
 refresh.disabled=true;pay.disabled=true;onboard.hidden=true;$('stripeLogin').hidden=true;
 try{
  const data=await request('status');
  state.textContent=data.transfers?(data.payouts?'Compte test prêt : transferts et versements de test disponibles.':'Compte test prêt pour les transferts. Versements bancaires de test non activés.'):'L’inscription du compte vendeur de test doit être terminée.';
  pay.disabled=!data.transfers;onboard.hidden=data.transfers&&data.payouts;
 }catch(e){notice(e)}finally{refresh.disabled=false;}
}
async function receipt(id){
 try{
  const data=await request('receipt',{sessionId:id});
  $('stripeReceipt').textContent=data.paid?
   'Paiement de test confirmé par Stripe : '+money(data.amount)+'. Commission : '+money(data.commission)+'. Montant prévu pour le vendeur : '+money(data.expectedSellerAmount)+'.'
   :'Stripe n’a pas encore confirmé le paiement de test.';
  if(data.balance){
   for(const [label,cents] of [['Solde vendeur de test disponible',data.balance.available],['Solde vendeur de test en attente',data.balance.pending]]){
    const row=document.createElement('p');row.textContent=label+' : '+money(cents);$('stripeBalances').append(row);
   }
  }
 }catch(e){$('stripeReceipt').textContent=messages[e.message]||'Impossible de vérifier ce paiement auprès de Stripe.';}
}
refresh.onclick=check;
onboard.onclick=async()=>{onboard.disabled=true;try{location.assign((await request('onboard')).url)}catch(e){notice(e)}finally{onboard.disabled=false}};
pay.onclick=async()=>{
 pay.disabled=true;
 try{
  let id=sessionStorage.getItem('ig-stripe-pending-id');
  if(!id){id=crypto.randomUUID();sessionStorage.setItem('ig-stripe-pending-id',id)}
  const data=await request('checkout',{requestId:id});
  location.assign(data.url);
 }catch(e){notice(e);pay.disabled=false}
};
if(q.has('session_id')||q.has('annule')){
 sessionStorage.removeItem('ig-stripe-pending-id');
 if(q.has('session_id'))receipt(q.get('session_id'));
 else $('stripeReceipt').textContent='Test annulé : aucun paiement confirmé.';
}
check();
