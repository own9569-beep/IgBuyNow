import {estimate,products,evidence,activeRequest,registerInterest} from './seller-preparation.mjs';
import {allowedDemo as financePreview} from './subscription-preview-host.js';
import {db} from './client.js';
const $=id=>document.getElementById(id), root=$('marketApp');
const page=document.body.dataset.marketPage, params=new URLSearchParams(location.search);
let user=null, profile=null, membership=null, chatTimer=null;
const fields='id,seller_id,game,category,title,description,price,price_min,price_max,image_urls,status,moderation_note,created_at,updated_at,seller_profiles(id,nickname,verified,xp,completed_sales)';
const states={draft:'Brouillon',pending:'En modération',published:'Publiée',rejected:'À corriger',archived:'Archivée',sold:'Vendue'};
export const levelFor=xp=>1+Math.floor(Math.sqrt(Math.max(0,xp)*3/100));
const money=n=>Number(n).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
const price=a=>a.price!=null?money(a.price):a.price_min!=null?`De ${money(a.price_min)} à ${money(a.price_max)}`:'Sur devis';
const active=()=>Boolean(membership&&!membership.suspended);
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function append(parent,...children){parent.append(...children);return parent}
function link(text,href,cls='marketButton secondary'){const a=node('a',text,cls);a.href=href;return a}
function notice(text,error=false){$('marketNotice').hidden=false;$('marketNotice').textContent=text;$('marketNotice').classList.toggle('marketError',error)}
async function result(p){const r=await p;if(r.error)throw Error(r.error.message);return r.data}
function action(text,fn,secondary=false){const b=node('button',text,'marketButton'+(secondary?' secondary':''));b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){notice(e.message,true)}finally{b.disabled=false}};return b}
function panel(title){const n=node('section',null,'marketPanel');if(title)n.append(node('h2',title));return n}
function input(form,label,{type='text',value='',required=false,max=200,name}={}){const l=node('label',label),i=node(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;i.value=value??'';i.required=required;if(type!=='number')i.maxLength=max;if(name)i.name=name;l.append(i);form.append(l);return i}
function select(form,label,options,value){const l=node('label',label),s=node('select');for(const [v,t] of options){const o=node('option',t);o.value=v;s.append(o)}s.value=value;l.append(s);form.append(l);return s}
function date(v){return new Date(v).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'})}
function login(){const p=panel('Connectez-vous pour continuer');if(page==='seller'){p.id='seller-start';p.tabIndex=-1;p.classList.add('sellerJoin')}p.append(node('p','Utilisez votre compte IG Buy Now habituel. Les visiteurs peuvent consulter librement le marché.'),action('Se connecter / créer un compte',()=>$('account').click()));root.append(p)}
function badge(p){return node('span',p.verified?'✓ Profil vérifié par le site':'Profil non vérifié','marketPill')}
function progress(p){const level=levelFor(p.xp),start=(level-1)**2*100/3,end=level**2*100/3;const box=panel('Votre progression');box.append(node('p',`Niveau ${level} · ${p.xp} XP · ${p.completed_sales} vente(s) validée(s)`));const bar=node('div',null,'marketProgress');bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Progression vers le prochain niveau');const percent=Math.min(100,Math.max(0,(p.xp-start)/(end-start)*100));bar.setAttribute('aria-valuenow',String(Math.round(percent)));bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');const fill=node('div');fill.style.width=percent+'%';bar.append(fill);box.append(bar,node('p',`${Math.max(0,Math.ceil(end-p.xp))} XP avant le niveau ${level+1}. +300 XP par vente validée. Les paliers deviennent progressivement plus longs.`,'marketMuted'));return box}
function card(a){const p=a.seller_profiles,c=node('article',null,'marketCard'),aLink=link('',`./offre.html?id=${a.id}`,'');if(a.image_urls?.[0]){const img=node('img');img.src=a.image_urls[0];img.alt=a.title;img.loading='lazy';aLink.append(img)}else aLink.append(node('div','◇','marketEmpty'));const body=node('div',null,'marketCardBody');body.append(node('small',a.game,'marketMuted'),node('h3',a.title),node('p',a.status==='sold'?'Vendu':price(a),'listingPrice'));if(p)body.append(node('div',`${p.verified?'✓ ':''}${p.nickname} · Niv. ${levelFor(p.xp)}`,'sellerLine'));aLink.append(body);c.append(aLink);return c}
async function own(){profile=await result(db.from('seller_profiles').select('*').eq('id',user.id).maybeSingle());membership=profile?await result(db.from('seller_memberships').select('*').eq('seller_id',user.id).single()):null}
function addFinancePreview(){
 if(!financePreview()||document.getElementById('igFinancePreview'))return;
 const demo=panel('Solde et retraits');demo.id='igFinancePreview';
 demo.append(node('p','Découvre le parcours vendeur avec des montants fictifs. Aucun compte de paiement n’est connecté.','marketMuted'),link('Tester les retraits PayPal et virement bancaire','./retraits-vendeur-apercu.html','marketButton secondary'));root.append(demo);
}
function sellerEstimate(){
 const box=panel('Combien vais-je recevoir ?');
 box.classList.add('sellerEstimate');
 const fields=node('div',null,'marketForm sellerEstimateGrid');
 const price=input(fields,'Prix de vente (€)',{value:'100,00',max:9});
 const fee=input(fields,'Frais de paiement estimés (€)',{value:'2,00',max:9});
 const net=node('output'),explain=node('p',null,'marketMuted');
 net.setAttribute('aria-live','polite');
 const calc=()=>{
  const result=estimate(price.value,fee.value);
  if(!result||result.net<=0){
   net.textContent='Calcul en attente';
   explain.textContent=result?'Les frais et la commission atteignent ou dépassent le prix de vente.':'Indiquez un prix de 1 € minimum et des frais positifs ou nuls, avec deux décimales au maximum.';
   return;
  }
  net.textContent=money(result.net/100)+' après frais';
  explain.textContent='Commission de 6,5 % ('+money(result.commission/100)+') et frais estimés ('+money(result.fee/100)+') déduits. Les frais réels dépendront du paiement.';
 };
 for(const el of [price,fee]){el.inputMode='decimal';el.autocomplete='off';el.oninput=calc}
 fields.append(net);box.append(fields,explain);calc();
 return box;
}

async function prepareSeller(host,uid){
 const section=panel('Préparer ma boutique');
 section.classList.add('sellerPrep');
 const tools=append(node('div',null,'sellerHeroActions'),link('Rédiger mon annonce','./creer-annonce.html'),link('Conditions de publication','./informations.html#distribution'));
 const slot=node('div');
 const message=node('p','Recherche de votre demande…','marketMuted');
 message.setAttribute('role','status');
 section.append(node('p','Aucun document à envoyer ici. La vérification de votre identité et de votre IBAN restera obligatoire avant l’ouverture.'),tools,slot,message,link('Suivre mes demandes','./mes-demandes.html','sellerFollow'));
 host.replaceChildren(section,sellerEstimate());
 const active=()=>section.isConnected&&user?.id===uid;
 const done=()=>{slot.replaceChildren();message.textContent='Votre demande est enregistrée. Consultez la réponse de l’équipe dans Mes demandes.'};
 const fail=()=>{message.textContent='Enregistrement non confirmé. Consultez Mes demandes avant de réessayer ou contactez igbuynow@gmail.com.'};
 try{
  const open=await activeRequest(db,uid);
  if(!active())return;
  if(open){done();return}
 }catch{if(active())fail();return}
 const form=node('form',null,'marketForm sellerInterest');
 const field=(title,choices)=>{
  const l=node('label',title),s=node('select');
  const first=node('option','Choisir…');first.value='';s.append(first);s.required=true;
  for(const item of choices)s.append(node('option',item));
  l.append(s);form.append(l);return s;
 };
 const kind=field('Type de projet',products),proof=field('Droits de distribution',evidence);
 const send=node('button','Envoyer ma préinscription gratuite','marketButton');send.type='submit';
 form.append(send);slot.append(form);
 message.textContent='Seuls ces deux choix et votre compte sont associés à la demande privée. La préinscription ne crée aucune annonce et ne vaut pas autorisation de vente.';
 form.onsubmit=async e=>{
  e.preventDefault();if(send.disabled||!active())return;
  send.disabled=kind.disabled=proof.disabled=true;
  message.textContent='Enregistrement…';
  try{await registerInterest(db,uid,kind.value,proof.value);if(active())done()}
  catch{if(active()){send.disabled=kind.disabled=proof.disabled=false;fail()}}
 };
}

function pitch(){
 const hero=node('section',null,'sellerLanding');
 const copy=node('div');
 copy.append(node('span','IG BUY NOW  /  POUR LES VENDEURS','sellerKicker'),
  node('h1','Préparez votre boutique gaming.'),
  node('p','Estimez vos revenus et rédigez votre première annonce. Si la vérification est indisponible, connectez-vous pour vous préinscrire.'));
 const jump=link('Ouvrir mon espace vendeur','./vendeurs.html#seller-start','marketButton');
 jump.onclick=e=>{e.preventDefault();const start=$('seller-start');start?.scrollIntoView({block:'start'});start?.focus();if(!user)$('account').click()};
 copy.append(append(node('div',null,'sellerHeroActions'),jump,link('Préparer mon annonce','./creer-annonce.html')),
  node('p','0 € pour commencer · Sans abonnement · Sans carte bancaire','sellerFootnote'));
 const mock=node('div',null,'sellerHeroCard');
 mock.append(node('span','LE PARCOURS VENDEUR','sellerKicker'));
 for(const [n,title,desc] of [['01','Préparez votre offre','Précisez le produit, son origine et vos droits de distribution.'],['02','Faites vérifier votre identité','Pièce d’identité et IBAN uniquement sur la page sécurisée du prestataire.'],['03','Demandez la publication','Chaque offre est examinée avant sa mise en ligne.']]){
  mock.append(append(node('div',null,'sellerStep'),node('span',n),append(node('div'),node('strong',title),node('p',desc))));
 }
 hero.append(copy,mock);root.append(hero);
 root.append(node('p','Au lancement, ouvrir sa boutique et publier des annonces est gratuit, sans date d’expiration. Les annonces passent en modération. Sur chaque vente payée en ligne, 6,5 % et les frais Stripe sont déduits.','sellerLandingTerms'),sellerEstimate());
}

const sellerTabs=[['overview','Vue d’ensemble','◫'],['offers','Annonces','◇'],['requests','Demandes','↗'],['profile','Profil','◎'],['finance','Solde','¤']];
const sellerJump=(target)=>{const a=link(target[1], '#'+target[0], 'sellerTab');a.prepend(node('span',target[2]));a.firstChild.setAttribute('aria-hidden','true');return a};
const normalizeSellerText=s=>String(s??'').toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu,'');
const sellerTabValue=()=>sellerTabs.some(([id])=>'#'+id===location.hash)?location.hash.slice(1):'overview';
const sellerCounters=(listings,sales,threads)=>[
 [listings.filter(a=>a.status==='published').length,'En ligne'],
 [listings.filter(a=>a.status==='pending').length,'En modération'],
 [threads??'—','Demandes reçues'],
 [sales,'Ventes validées']
];
function offerManager(listings,newOffer){
 const box=panel('Mes annonces');box.classList.add('sellerSection');
 const toolbar=node('div',null,'sellerToolbar');
 const search=input(toolbar,'Rechercher',{type:'search',max:100});search.placeholder='Titre, jeu ou catégorie';
 const filter=select(toolbar,'Statut',[['','Tous les statuts'],...Object.entries(states)],'');
 const resultCount=node('p',null,'marketMuted');resultCount.setAttribute('role','status');
 const list=node('div',null,'sellerList');const pageControls=node('div',null,'marketActions');
 let visible=12;
 function draw(){
  const q=normalizeSellerText(search.value.trim());
  const filtered=listings.filter(a=>(!filter.value||a.status===filter.value)&&(!q||normalizeSellerText([a.title,a.game,a.category].join(' ')).includes(q)));
  resultCount.textContent=filtered.length+' annonce'+(filtered.length!==1?'s':'');list.replaceChildren();pageControls.replaceChildren();
  if(!filtered.length){const empty=append(node('div',null,'sellerEmpty'),node('strong',listings.length?'Aucune annonce ne correspond':'Pas encore d’annonce'),node('p',listings.length?'Essayez un autre filtre.':'Choisissez un jeu, ajoutez des photos, puis soumettez votre offre.'));empty.append(listings.length?action('Effacer les filtres',()=>{search.value=filter.value='';visible=12;draw();search.focus()},true):newOffer('Créer ma première annonce'));list.append(empty);return}
  for(const a of filtered.slice(0,visible)){
   const r=node('article',null,'sellerOffer');const pic=node('div','◇','sellerOfferPic');pic.setAttribute('aria-hidden','true');
   if(a.image_urls?.[0]){const img=node('img');img.src=a.image_urls[0];img.alt='';img.loading='lazy';pic.replaceChildren(img)}
   const copy=append(node('div',null,'sellerOfferCopy'),node('h3',a.title),node('p',a.game+' · '+a.category+' · '+price(a),'marketMuted'));
   if(a.status==='rejected'&&a.moderation_note)copy.append(node('p','À corriger : '+a.moderation_note,'sellerReviewNote'));
   const state=node('span',states[a.status]??a.status,'sellerState');state.dataset.state=a.status;
   const buttons=node('div',null,'sellerOfferActions');buttons.append(link('Voir', './offre.html?id='+encodeURIComponent(a.id)));
   if(a.status!=='sold'&&active()){
    buttons.append(action(a.status==='rejected'?'Corriger':'Modifier',()=>editor(a),true));
    if(a.status!=='archived')buttons.append(action('Archiver',async()=>{if(!window.confirm('Retirer cette annonce de votre vitrine ? Vous pourrez la remettre en modération.'))return;await result(db.from('market_listings').update({status:'archived'}).eq('id',a.id).eq('seller_id',user.id).select('id').single());await seller();notice('Annonce archivée.')},true));
   }
   r.append(pic,copy,state,buttons);list.append(r);
  }
  if(filtered.length>visible)pageControls.append(action('Afficher 12 annonces de plus',()=>{visible+=12;draw()},true));
 }
 search.oninput=filter.onchange=()=>{visible=12;draw()};draw();box.append(toolbar,resultCount,list,pageControls);return box;
}

async function stripeCheck(start=false){
 const token=(await db.auth.getSession()).data.session?.access_token;
 const r=await fetch('/api/seller-connect',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({start})});
 if(r.status===503){
   const {code}=await r.json().catch(()=>({}));
   if(code==='identity_access'||code==='connect_access'){
     const service=code==='identity_access'?'Stripe Identity':'Stripe Connect';
     throw Object.assign(Error('La connexion du site à '+service+' est indisponible. Votre dossier n’a pas été refusé.'),{configuration:true});
   }
 }
 if(!r.ok)throw Error('La vérification Stripe est indisponible. Réessayez plus tard ou contactez le support.');
 return r.json();
}
async function stripeGate(target){
 const gate=panel();
 gate.id='seller-start';gate.tabIndex=-1;gate.classList.add('sellerJoin');
 const label=node('span','Ouverture de boutique','sellerKicker');
 const title=node('h2','Chargement de votre dossier…');
 const message=node('p');
 message.setAttribute('role','status');
 const button=node('button','Continuer','marketButton');
 button.disabled=true;
 const details=node('details');
 details.append(node('summary','Comment sont utilisées mes données ?'),
   node('p','Stripe vérifie votre pièce d’identité et recueille votre IBAN. IG Buy Now utilise votre nom vérifié pour préremplir votre dossier et conserve les références Stripe et la date de validation.'),
   link('Confidentialité chez Stripe','https://stripe.com/fr/privacy'));
 gate.append(label,title,message,button,node('p','Vous pouvez reprendre ici avec le même compte. Activez ensuite les ventes dans l’onglet Solde.','marketMuted'),details);
 const prep=node('div',null,'sellerWait');
 target.append(gate,prep);
 if(params.has('stripe'))gate.focus();
 const steps={
   identity:['1','Vérifiez votre identité','Particuliers en France · Prenez votre carte d’identité ou votre passeport. Gardez votre IBAN pour la suite.','Vérifier mon identité sur Stripe'],
   bank:['2','Ajoutez votre IBAN','Identité validée. Confirmez vos informations sur Stripe et indiquez votre compte bancaire en euros.','Continuer sur Stripe'],
   review:['','Vérification en cours','Stripe examine votre dossier. Vous pouvez fermer cette page et revenir plus tard.','Vérifier le statut'],
   canceled:['','Vérification annulée','Revenez demain pour démarrer une nouvelle vérification.','Actualiser'],
   support:['','Besoin d’aide ?','Contactez le support du site pour débloquer votre dossier.','Actualiser'],
   ready:['','Dossier validé','Votre compte Stripe est prêt.','Actualiser']
 };
 let timer,attempts=0;
 async function check(start){
  clearTimeout(timer);
  button.disabled=true;
  button.textContent=start?'Ouverture de Stripe…':'Vérification…';
  try{
   const state=await stripeCheck(start);
   if(!gate.isConnected)return false;
   if(state.url){location.assign(state.url);return false}
   prep.replaceChildren();
   if(state.step==='ready'&&!profile){gate.remove();prep.remove();return true}
   const [number,heading,info,cta]=steps[state.step];
   label.textContent=number?'Étape '+number+' sur '+(profile?2:3):'Stripe';
   title.textContent=heading;message.textContent=info;button.textContent=cta;
   if(state.step==='review'&&attempts++<6)timer=setTimeout(async()=>{
     if(gate.isConnected&&!document.hidden&&await check(false))await seller()
   },10000);
   button.onclick=async()=>{if(await check(['identity','bank'].includes(state.step)))await seller()};
  }catch(e){
   if(!gate.isConnected)return false;
   if(e.configuration&&!profile&&!prep.childElementCount)void prepareSeller(prep,user.id);
   title.textContent=e.configuration?'Vérification temporairement indisponible':'Vérification interrompue';
   message.textContent=e.message;
   button.textContent=e.configuration?'Vérifier à nouveau':'Réessayer';
   button.onclick=async()=>{if(await check(false))await seller()};
  }
  finally{button.disabled=false}
  return false;
 }
 return check(false);
}
async function seller(){
 root.replaceChildren();await own();
 if(!profile){
  if(!await stripeGate(root))return;const p=panel('Choisissez votre pseudo'),f=node('form',null,'marketForm');p.id='seller-start';p.tabIndex=-1;p.classList.add('sellerJoin');
  const name=input(f,'Pseudo public',{required:true,max:40,name:'nickname'});name.minLength=3;
  p.prepend(node('span','Étape 3 sur 3','sellerKicker'));
  name.autocomplete='nickname';name.placeholder='3 à 40 caractères';
  p.append(node('p','Ce nom sera visible sur le marché. Vous pourrez ajouter une présentation plus tard.'));
  const consent=node('label',null,'checkLabel'),check=node('input');check.type='checkbox';check.required=true;
  consent.append(check,node('span','Je dispose des droits nécessaires sur mes offres et j’accepte la modération. Je ne publie aucun identifiant, mot de passe ni donnée privée.'));
  const submit=node('button','Ouvrir ma boutique gratuitement','marketButton');submit.type='submit';f.append(consent,submit);
  f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{if((await stripeCheck()).step!=='ready')return seller();await result(db.from('seller_profiles').insert({id:user.id,nickname:name.value.trim(),bio:''}));history.replaceState(null,'','#overview');await seller();notice('Votre boutique gratuite est prête. Vous pouvez créer votre première annonce.')}catch(e){notice(e.message,true)}finally{submit.disabled=false}};
  p.append(f);root.append(p);p.focus();return;
 }
 const [listings,threadResult]=await Promise.all([
  result(db.from('market_listings').select(fields).eq('seller_id',user.id).order('created_at',{ascending:false})),
  db.from('market_threads').select('id,created_at,market_listings(title)',{count:'exact'}).eq('seller_id',user.id).order('created_at',{ascending:false}).limit(12)
 ]);
 let current=params.has('stripe')&&location.hash==='#seller-start'?'finance':sellerTabValue();
 const shell=node('div',null,'sellerShell');
 const rail=node('aside',null,'sellerRail');rail.append(node('span','IG SELLER STUDIO','sellerKicker'));
 const nav=node('nav',null,'sellerNav');nav.setAttribute('aria-label','Menu vendeur');
 const content=node('div',null,'sellerContent');
 const create=(label='+ Créer une annonce')=>{const b=action(label,()=>editor());b.disabled=!active();return b};
 const mast=node('section',null,'sellerMast');
 const title=append(node('div'),node('span','ESPACE VENDEUR','sellerKicker'),node('h1',profile.nickname),node('p','Pilotez vos annonces et vos échanges depuis votre boutique.','marketMuted'));
 const mastActions=append(node('div',null,'sellerMastActions'),create(),shareButton('Partager ma boutique',profile.nickname,'./vendeur.html?id='+encodeURIComponent(profile.id)),link('Voir mon profil public','./vendeur.html?id='+encodeURIComponent(profile.id)));
 mast.append(title,mastActions);
 const canSell=active(), msg=membership?.suspended?'Votre accès vendeur est suspendu.':canSell?'Accès vendeur gratuit et actif.':'Votre accès vendeur n’est pas encore disponible.';
 const status=append(node('div',null,'sellerAccess'),node('span',canSell?'●':'○'),append(node('div'),node('strong',msg),node('p',membership?.suspended?'Contactez le support.':canSell?'Pas d’abonnement ni de date d’expiration. Les annonces restent soumises à modération.':'La création d’annonce est indisponible.')));
 status.dataset.active=String(Boolean(canSell));
 const view=node('div',null,'sellerView');
 for(const tab of sellerTabs){
  const a=sellerJump(tab);a.onclick=e=>{e.preventDefault();history.replaceState(null,'','#'+tab[0]);selectTab(tab[0],true)};nav.append(a);
 }
 rail.append(nav,link('← Retour au marché','./marche.html','sellerRailBack'));
 shell.append(rail,append(content,mast,status,view));root.append(shell);

 function selectTab(id,focus=false){
  current=id;for(const a of nav.children){if(a.hash==='#'+id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  view.replaceChildren();
  if(id==='overview'){
   const stats=node('div',null,'sellerStats');
   for(const [n,t] of sellerCounters(listings,profile.completed_sales,threadResult.error?null:threadResult.count))stats.append(append(node('div',null,'sellerMetric'),node('small',t),node('strong',String(n))));
   const next=panel('À faire ensuite');next.classList.add('sellerSection');
   const corrections=listings.filter(a=>a.status==='rejected').length;
   const drafts=listings.filter(a=>a.status==='draft').length;
   next.append(node('p',corrections?corrections+' annonce(s) à corriger avant publication.':drafts?drafts+' brouillon(s) à terminer.':listings.length?'Suivez la modération et répondez aux demandes.':'Ajoutez votre première annonce pour démarrer.'));
   if(listings.length)next.append(action('Gérer mes annonces',()=>nav.children[1].click(),true));else next.append(create('Créer ma première annonce'));
   const shortcuts=panel('Vos échanges');shortcuts.classList.add('sellerSection');shortcuts.append(node('p','Retrouvez les acheteurs qui vous ont contacté pour une annonce. Consultez le détail des paiements dans Solde.'),
    action('Voir les demandes',()=>nav.children[2].click(),true));
   view.append(stats,append(node('div',null,'sellerSplit'),next,shortcuts));
  }else if(id==='offers'){view.append(offerManager(listings,create))}
  else if(id==='requests'){
   const section=panel('Demandes des acheteurs');section.classList.add('sellerSection');
   section.append(node('p','Les conversations liées à vos annonces apparaissent ici.','marketMuted'));
   if(threadResult.error)section.append(node('p','Les demandes n’ont pas pu être chargées. Vous pouvez essayer la messagerie.','sellerReviewNote'));
   else if(!threadResult.data?.length)section.append(append(node('div',null,'sellerEmpty'),node('strong','Aucune demande reçue'),node('p','Dès qu’un acheteur vous écrit depuis une annonce, son échange apparaît ici.')));
   else for(const t of threadResult.data)section.append(append(node('div',null,'sellerRequest'),append(node('div'),node('strong',t.market_listings?.title||'Annonce indisponible'),node('p','Ouverte le '+date(t.created_at),'marketMuted')),link('Ouvrir la conversation','./messages.html?thread='+encodeURIComponent(t.id))));
   section.append(link('Ouvrir toute la messagerie','./messages.html'));view.append(section);
  }else if(id==='finance'){
   void orderPanel(view,'seller');void stripeGate(view);
  }else{
   const edit=panel('Mon profil public');edit.classList.add('sellerSection');
   const f=node('form',null,'marketForm'),nickname=input(f,'Pseudo',{value:profile.nickname,required:true,max:40}),bio=input(f,'Présentation',{type:'textarea',value:profile.bio,max:1000});nickname.minLength=3;
   const save=node('button','Enregistrer mon profil','marketButton');save.type='submit';f.append(save);
   f.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await result(db.from('seller_profiles').update({nickname:nickname.value.trim(),bio:bio.value.trim()}).eq('id',user.id).select('id').single());await seller();notice('Profil enregistré.')}catch(e){notice(e.message,true)}finally{save.disabled=false}};
   edit.append(badge(profile),f,node('p','Le badge vérifie le profil, pas le contenu des annonces ni les transactions.','marketMuted'));
   if(membership&&!profile.verified){const verify=action(membership.verification_requested?'Vérification demandée':'Demander une vérification',async()=>{await result(db.from('seller_memberships').update({verification_requested:true}).eq('seller_id',user.id).select('seller_id').single());await seller();notice('Demande transmise à l’administration.')},true);verify.disabled=membership.verification_requested;edit.append(verify)}
   view.append(edit,progress(profile));
  }
  if(focus){const head=view.querySelector('h2')||view;head.tabIndex=-1;head.focus({preventScroll:true});view.scrollIntoView({block:'nearest'});}
 }
 selectTab(current);
 const admin=await db.from('admin_members').select('user_id').eq('user_id',user.id).maybeSingle();
 if(admin.data)rail.append(link('Modération des vendeurs','./moderation-vendeurs.html','sellerRailBack'));
}
async function editor(a=null){const existing=$('listingEditor');if(existing&&!window.confirm('Fermer le formulaire actuel ? Les modifications non enregistrées seront perdues.'))return;existing?.remove();const box=panel(a?'Modifier mon annonce':'Nouvelle annonce');box.id='listingEditor';box.tabIndex=-1;const f=node('form',null,'marketForm sellerOfferEditor');const basics=node('fieldset',null,'sellerFieldset');basics.append(node('legend','1 · Décrivez votre offre'));f.append(basics);const game=input(basics,'Jeu, plateforme ou produit',{value:a?.game,required:true,max:80}),category=select(basics,'Type d’annonce',[['Compte','Compte de jeu'],['Objet','Objet ou contenu numérique'],['Service','Service autorisé'],['Autre','Autre (ex. carte cadeau ou recharge autorisée)']],a?.category||'Compte'),title=input(basics,'Titre',{value:a?.title,required:true,max:100}),description=input(basics,'Description détaillée',{type:'textarea',value:a?.description,required:true,max:10000});game.minLength=2;title.minLength=5;description.minLength=20;
 const pricingPanel=node('fieldset',null,'sellerFieldset');pricingPanel.append(node('legend','2 · Fixez votre prix'));f.append(pricingPanel);const pricing=select(pricingPanel,'Affichage du prix',[['quote','Sans prix / sur devis'],['fixed','Prix fixe'],['range','Fourchette de prix']],a?.price!=null?'fixed':a?.price_min!=null?'range':'quote');const prices=node('div',null,'priceFields'),amount=input(prices,'Prix (€)',{type:'number',value:a?.price}),min=input(prices,'À partir de (€)',{type:'number',value:a?.price_min??0}),max=input(prices,'Jusqu’à (€)',{type:'number',value:a?.price_max});for(const i of [amount,min,max]){i.min=i===amount?'0.01':'0';i.max='99999999';i.step='0.01'}const priceChange=()=>{amount.parentElement.hidden=pricing.value!=='fixed';min.parentElement.hidden=max.parentElement.hidden=pricing.value!=='range';amount.required=pricing.value==='fixed';min.required=max.required=pricing.value==='range'};pricing.onchange=priceChange;priceChange();pricingPanel.append(prices);
 const photos=node('div',null,'marketThumbs');let urls=[...(a?.image_urls||[])];function thumbnails(){photos.replaceChildren();urls.forEach((u,i)=>{const holder=node('div'),img=node('img');img.src=u;img.alt='Photo '+(i+1);holder.append(img,action('Retirer',()=>{urls.splice(i,1);thumbnails()},true));photos.append(holder)})}thumbnails();const uploadLabel=node('label','Importer des photos et captures d’écran'),upload=node('input');upload.type='file';upload.accept='image/jpeg,image/png,image/webp,image/gif';upload.multiple=true;uploadLabel.append(upload);const media=node('fieldset',null,'sellerFieldset');media.append(node('legend','3 · Ajoutez des photos'),uploadLabel,node('small','Plusieurs photos, sans limite de nombre par annonce. JPG, PNG, WebP ou GIF, 10 Mo par fichier. La première photo sert de couverture.','marketMuted'),photos);f.append(media);let uploading=false;
 upload.onchange=async()=>{uploading=true;save.disabled=send.disabled=true;try{for(const file of upload.files){if(file.size>10485760)throw Error('Photo trop lourde : '+file.name);if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))throw Error('Format non accepté : '+file.name);const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[file.type],path=`${user.id}/${crypto.randomUUID()}.${ext}`;await result(db.storage.from('seller-photos').upload(path,file,{contentType:file.type,upsert:false}));urls.push(db.storage.from('seller-photos').getPublicUrl(path).data.publicUrl);thumbnails()}notice('Photos importées. Enregistrez votre annonce pour les conserver dans celle-ci.')}catch(e){notice(e.message,true)}finally{uploading=false;save.disabled=send.disabled=false;upload.value=''}};
 const rights=node('label',null,'checkLabel'),check=node('input');check.type='checkbox';check.required=true;rights.append(check,node('span','Je confirme que cette annonce respecte les droits des tiers et ne contient aucun accès privé. Toute modification repasse en modération.'));f.append(node('p','Avant publication, indiquez au support le titre de l’annonce et la référence de votre autorisation de vente (produit, pays, durée et canal). Ne publiez ni contrat, ni identifiant, ni pièce d’identité dans les photos ou la description.','marketMuted'),rights);const buttons=node('div',null,'marketActions'),save=node('button','Enregistrer le brouillon','marketButton secondary'),send=node('button','Envoyer en modération','marketButton');save.type=send.type='submit';save.value='draft';send.value='pending';buttons.append(save,send,action('Fermer',()=>box.remove(),true));f.append(buttons);
 f.onsubmit=async e=>{e.preventDefault();if(uploading)return;save.disabled=send.disabled=true;try{const status=e.submitter?.value||'draft';if(status==='pending'&&!urls.length)throw Error('Importez au moins une photo.');const payload={game:game.value.trim(),category:category.value,title:title.value.trim(),description:description.value.trim(),price:pricing.value==='fixed'?Number(amount.value):null,price_min:pricing.value==='range'?Number(min.value):null,price_max:pricing.value==='range'?Number(max.value):null,image_urls:urls,status};if(payload.price_max!=null&&payload.price_max<payload.price_min)throw Error('Le prix maximum doit être supérieur ou égal au minimum.');if(a)await result(db.from('market_listings').update(payload).eq('id',a.id).eq('seller_id',user.id).select('id').single());else await result(db.from('market_listings').insert({...payload,seller_id:user.id}));history.replaceState(null,'','#offers');await seller();notice(status==='pending'?'Annonce envoyée en modération.':'Brouillon enregistré.')}catch(e){notice(e.message,true)}finally{save.disabled=send.disabled=false}};
 box.append(f);const area=root.querySelector('.sellerView');if(area)area.before(box);else root.prepend(box);box.scrollIntoView({behavior:'smooth',block:'start'});box.focus();
}
async function market(){
 root.replaceChildren();
 const hero=node('section',null,'marketEditionHero');
 const copy=append(node('div'),node('p','IG BUY NOW  /  EXPLORER','igEyebrow'),node('h1','Marché multi-jeux'),node('p','Explore les annonces par jeu ou par type. Consulte le profil du vendeur et échange avec lui avant de choisir.','marketMuted'));
 const portal=link('Espace vendeur','./vendeurs.html');hero.append(copy,portal);root.append(hero);
 const types=[['','Tout le marché'],['Compte','Comptes'],['Objet','Objets'],['Service','Services'],['Autre','Autres offres']];
 const filters=node('form',null,'marketFilters marketEditionFilters'),search=node('input');search.type='search';search.placeholder='Recherche un jeu ou une annonce…';search.setAttribute('aria-label','Rechercher dans le marché');search.value=params.get('q')||'';search.maxLength=80;
 const type=node('select');type.setAttribute('aria-label','Type d’annonce');
 for(const [v,t] of types){const o=node('option',t);o.value=v;type.append(o)}
 const picked=params.get('type')||'';type.value=types.some(([id])=>id===picked)?picked:'';
 const order=node('select');order.setAttribute('aria-label','Trier les annonces');
 for(const [v,t] of [['recent','Plus récentes'],['price','Prix croissant']]){const o=node('option',t);o.value=v;order.append(o)}
 order.value=params.get('sort')==='price'?'price':'recent';
 const pills=node('nav',null,'marketEditionPills');pills.setAttribute('aria-label','Catégories du marché');
 const pillsByType=new Map();
 function syncFilters(){
  for(const [v,b] of pillsByType)b.setAttribute('aria-pressed',String(v===type.value));
  const q=new URLSearchParams(location.search);
  for(const [k,v] of [['q',search.value.trim()],['type',type.value],['sort',order.value==='price'?'price':'']]){if(v)q.set(k,v);else q.delete(k)}
  history.replaceState(null,'',location.pathname+(q.size?'?'+q.toString():'')+location.hash);
 }
 for(const [v,t] of types){const b=action(t,()=>{type.value=v;syncFilters();return load(true)},true);b.className='marketEditionPill';pillsByType.set(v,b);pills.append(b)}
 const submit=node('button','Rechercher','marketButton');submit.type='submit';filters.append(search,type,order,submit);root.append(pills,filters);
 const cards=node('div',null,'marketCards'),info=node('p',null,'marketMuted marketEditionCount');info.setAttribute('role','status');
 root.append(info,cards);let offset=0,version=0,total=0;
 const more=action('Afficher plus',()=>load(false),true);more.hidden=true;more.classList.add('marketEditionMore');root.append(more);
 async function load(reset){const current=++version;if(reset){offset=0;cards.replaceChildren(node('p','Chargement…','marketEmpty'))}more.disabled=true;try{let q=db.from('market_listings').select(fields,{count:'exact'}).eq('status','published');const term=search.value.trim().replace(/[^\p{L}\p{N}\s_-]/gu,' ').slice(0,80);if(term)q=q.or(`title.ilike.*${term}*,game.ilike.*${term}*,description.ilike.*${term}*`);if(type.value)q=q.eq('category',type.value);q=order.value==='price'?q.order('price',{ascending:true,nullsFirst:false}).order('id'):q.order('created_at',{ascending:false}).order('id');const r=await q.range(offset,offset+23);if(r.error)throw r.error;if(current!==version)return;if(reset)cards.replaceChildren();for(const a of r.data)cards.append(card(a));offset+=r.data.length;total=r.count;info.textContent=`${total} annonce(s)`;if(!offset){const e=node('div',null,'marketEmpty');e.append(node('strong',search.value||type.value?'Aucune annonce pour ces critères.':'Le marché se prépare.'),node('p',search.value||type.value?'Essaie un autre jeu ou élargis ta recherche.':'Chaque offre doit être validée avant sa mise en vente.'));if(search.value||type.value)e.append(action('Retirer les filtres',()=>{search.value=type.value='';syncFilters();return load(true)},true));else e.append(link('Préparer ma boutique','./vendeurs.html'),link('Voir les conditions','./informations.html#distribution'));cards.append(e);}more.hidden=offset>=total}catch(e){if(current===version){cards.replaceChildren(node('p','Le marché est momentanément indisponible. Réessayez.','marketEmpty'));notice(e.message,true)}}finally{more.disabled=false}}
 filters.onsubmit=e=>{e.preventDefault();syncFilters();load(true)};type.onchange=order.onchange=()=>{syncFilters();load(true)};syncFilters();await load(true);
}
function shareButton(label,title,path){
 const url=new URL(path,location.href).href;
 const button=action(label,async()=>{
  if(navigator.share){
   try{await navigator.share({title,text:title+' · IG Buy Now',url});return}
   catch(e){if(e.name==='AbortError')return}
  }
  try{
   await navigator.clipboard.writeText(url);
   button.textContent='Lien copié !';
   setTimeout(()=>button.textContent=label,2200);
  }catch{window.prompt('Copie ce lien pour le partager',url)}
 },true);
 return button;
}
async function publicProfile(){root.replaceChildren();const id=params.get('id');const p=await result(db.from('seller_profiles').select('*').eq('id',id).maybeSingle());if(!p)throw Error('Profil introuvable.');const box=panel(p.nickname);box.append(badge(p),shareButton("Partager la boutique",p.nickname,"./vendeur.html?id="+encodeURIComponent(p.id)),node('p',p.bio||'Ce vendeur n’a pas encore ajouté de présentation.','marketDescription'),node('p','Membre depuis le '+new Date(p.created_at).toLocaleDateString('fr-FR'),'marketMuted'));root.append(box,progress(p),node('p','La vérification concerne le profil examiné par le site. Elle ne garantit pas les annonces ni les transactions.','marketMuted'),node('h2','Annonces de ce vendeur'));const listings=await result(db.from('market_listings').select(fields).eq('seller_id',p.id).eq('status','published').order('created_at',{ascending:false}).limit(100));const grid=node('div',null,'marketCards');for(const a of listings)grid.append(card(a));if(!listings.length)grid.append(node('p','Aucune annonce publique pour le moment.','marketEmpty'));root.append(grid)}
async function marketPay(op,data={}){
 const token=(await db.auth.getSession()).data.session?.access_token;
 if(!token)throw Error('Reconnectez-vous pour continuer.');
 const r=await fetch('/api/market-payments',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({op,...data})});
 if(!r.ok)throw Error(op==='buy'?'Paiement indisponible. Vérifiez le prix, la disponibilité et l’activation du vendeur.':op==='accept'?'Terminez la vérification Stripe avant d’activer les ventes.':'Opération à vérifier. Actualisez le suivi avant de réessayer ou contactez le support avec la référence.');
 const out=await r.json();
 if(out.url)location.assign(out.url);
 return out;
}
const eur=c=>money(c/100);
function buyBox(info,a){
 if(a.status!=='published'||user?.id===a.seller_id||a.price==null||Number(a.price)<1)return;
 const total=Math.round(Number(a.price)*100);
 const box=panel('Paiement par carte');
 box.append(node('p','Le vendeur doit avoir activé Stripe. Le retrait nécessite 48 h après la livraison déclarée et votre confirmation ou une décision de modération. Un litige bloque le retrait.'),
 link('Conditions du marché','./informations.html'));
 const label=node('label',null,'checkLabel'),check=node('input');check.type='checkbox';
 label.append(check,node('span','Je confirme le prix et les conditions de livraison convenues. Je vérifierai ma commande dans Mes achats.'));
 const buy=action('Payer '+eur(total)+' avec Stripe',async()=>{
   if(!user){$('account').click();return}
   if(!check.checked){check.focus();throw Error('Confirmez les conditions avant de payer.')}
   await marketPay('buy',{id:a.id,expected:total});
 });
 box.append(label,buy,link('Mes achats','./messages.html'));info.append(box);
}
const orderLabels={checkout:'Paiement à terminer',paid:'Payé · livraison attendue',review:'Livraison déclarée',disputed:'Litige ouvert · retrait bloqué',blocked:'Contrôle bancaire · retrait bloqué',sending:'Transfert à vérifier',sent:'Transféré au compte Stripe',refunding:'Remboursement en cours',refunded:'Remboursé'};
async function orderPanel(target,view){
 const seller=view==='seller',admin=view==='admin';
 const box=panel(seller?'Solde et retraits':admin?'Paiements et litiges':'Mes achats');
 box.classList.add('sellerSection');target.append(box);
 const body=node('div');box.append(body);
 async function draw(){
  const {rows,rate,accepted}=await marketPay('list',{view});
  body.replaceChildren();
  if(seller){
   const sum=fn=>eur(rows.filter(fn).reduce((n,r)=>n+(r.net||0),0));
   const metrics=node('div','', 'marketActions');
   for(const [name,value] of [['En attente',sum(r=>['paid','review'].includes(r.state)&&!r.ready)],['Retirable',sum(r=>r.ready)],['Bloqué',sum(r=>['blocked','disputed'].includes(r.state))],['Transféré à Stripe',sum(r=>r.state==='sent')]]){
    metrics.append(append(node('div',null,'marketPanel'),node('small',name),node('h3',value)));
   }
   body.append(metrics,node('p','Commission de '+(rate/100).toLocaleString('fr-FR')+' % sur le prix de vente, plus les frais réels de paiement Stripe. Pour 100 € avec 2 € de frais, le net est de '+eur(9800-rate)+'.'),
    node('p','Retrait par vente après 48 h et validation de la réception. Le virement bancaire suit le calendrier Stripe.','marketMuted'));
   if(!accepted)body.append(action('Accepter ces frais et activer les ventes',async()=>{
    if(!confirm('Activer le paiement pour vos annonces à prix fixe avec '+(rate/100).toLocaleString('fr-FR')+' % de commission et les frais Stripe déduits ?'))return;
    if((await stripeCheck()).step!=='ready')throw Error('Terminez la vérification Stripe ci-dessous.');
    await marketPay('accept',{expected:rate});await draw()
   }));
   else body.append(node('p','Paiements activés pour les annonces éligibles.','marketPill'));
  }
  body.append(action('Actualiser',draw,true));
  if(!rows.length)body.append(node('p','Aucune commande pour le moment.','marketMuted'));
  for(const r of rows){
   const card=panel(r.title),controls=node('div',null,'marketActions');
   const when=dt=>new Date(dt).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'});
   card.append(node('small',when(r.created_at)+' · '+r.id),node('p',r.ready?'Retrait disponible':orderLabels[r.state],'marketPill'),node('strong',eur(r.total)));
   if((seller||admin)&&r.fee!==null)card.append(node('p','Commission '+eur(r.commission)+' · Stripe '+eur(r.fee)+' · Net '+eur(r.net)));
   if(r.release&&r.state==='review')card.append(node('p',(r.confirmed?'Réception validée. ':'Confirmation ou décision de modération requise. ')+'Retrait au plus tôt le '+when(r.release)+'.'));
   if(r.reason)card.append(node('p','Litige · '+r.reason));
   if(r.resolution)card.append(node('p','Modération · '+r.resolution));
   if(r.state==='sending'||r.state==='refunding'||r.state==='blocked')card.append(node('p','Si le statut persiste, contactez le support avec la référence de la commande.'));
   function command(label,op,question,ask=false){
    controls.append(action(label,async()=>{
     const note=ask?prompt('Précisez le motif (10 à 1 000 caractères). Ne communiquez aucune donnée confidentielle.')?.trim():null;
     if(ask&&!note)return;
     if(ask&&(note.length<10||note.length>1000))throw Error('Le motif doit faire entre 10 et 1 000 caractères.');
     if(question&&!confirm(question))return;
     try{const response=await marketPay(op,{id:r.id,note});if(response.url)return}
     finally{await draw()}
    },op==='dispute'||op==='cancel'));
   }
   if(seller){
    if(r.state==='paid')command('Déclarer la livraison','deliver','Le produit a-t-il bien été livré ? Le délai de 48 h commence maintenant.');
    if(r.ready||r.state==='sending')command(r.ready?'Retirer '+eur(r.net):'Vérifier le transfert','withdraw','Transférer '+eur(r.net)+' au compte Stripe associé à cette vente ?');
   }else if(admin){
    if(['disputed','paid','review','refunding'].includes(r.state))command(r.state==='refunding'?'Vérifier le remboursement':'Rembourser','refund','Confirmer le remboursement intégral de '+eur(r.total)+' ?',true);
    if(r.release&&(r.state==='disputed'||(r.state==='review'&&!r.confirmed&&Date.now()>=r.release)))command('Valider après examen','resolve','Confirmer la livraison après contrôle des justificatifs ?',true);
   }else{
    if(r.state==='checkout'){command('Reprendre le paiement','resume');command('Annuler','cancel','Annuler cette réservation ?')}
    if(r.state==='review'&&!r.confirmed)command('Confirmer la réception','confirm','Avez-vous reçu et vérifié le produit ? Après le délai de 48 h, cette confirmation autorise le retrait.');
    if(['paid','review'].includes(r.state))command('Ouvrir un litige','dispute','Bloquer le retrait et transmettre le motif au vendeur et à la modération ?',true);
   }
   card.append(controls);body.append(card);
  }
 }
 try{await draw()}catch(e){body.append(node('p',e.message),action('Réessayer',draw))}
}
async function detail(){root.replaceChildren();const a=await result(db.from('market_listings').select(fields).eq('id',params.get('id')).maybeSingle());if(!a)throw Error('Cette annonce est indisponible.');document.title=a.title+' · IG Buy Now';root.append(link('← Retour au marché','./marche.html'));const layout=node('div',null,'marketDetail'),gallery=panel(),info=panel();if(a.image_urls?.length){const cover=node('img',null,'marketCover');cover.src=a.image_urls[0];cover.alt=a.title;gallery.append(cover);const thumbs=node('div',null,'marketThumbs');for(const [i,u] of a.image_urls.entries()){const b=action('',()=>{cover.src=u},true),img=node('img');img.src=u;img.alt='Voir la photo '+(i+1);b.append(img);thumbs.append(b)}gallery.append(thumbs)}else gallery.append(node('p','Aucune photo disponible.'));info.append(node('span',a.game+' · '+a.category,'marketPill'),node('h1',a.title),node('p',a.status==='sold'?'Vendu':price(a),'listingPrice'));const p=a.seller_profiles;if(p)info.append(link(p.nickname+' · Niveau '+levelFor(p.xp),`./vendeur.html?id=${p.id}`),badge(p));info.append(node('p',states[a.status],'marketMuted'));const contact=action('Discuter avec le vendeur',async()=>{if(!user){$('account').click();return}if(user.id===a.seller_id){location.href='./messages.html';return}let t=await result(db.from('market_threads').select('id').eq('listing_id',a.id).eq('buyer_id',user.id).maybeSingle());if(!t){const r=await db.from('market_threads').insert({listing_id:a.id,buyer_id:user.id,seller_id:a.seller_id}).select('id').single();if(r.error?.code==='23505')t=await result(db.from('market_threads').select('id').eq('listing_id',a.id).eq('buyer_id',user.id).single());else{if(r.error)throw r.error;t=r.data}}location.href='./messages.html?thread='+t.id});contact.disabled=a.status!=='published';if(a.status==='published')info.append(shareButton('Partager l’annonce',a.title,'./offre.html?id='+encodeURIComponent(a.id)));buyBox(info,a);info.append(contact,node('p','Posez vos questions avant de décider. Ne partagez jamais de mot de passe dans la messagerie.','marketMuted'));layout.append(gallery,info);root.append(layout);const description=panel('Description');description.append(node('p',a.description,'marketDescription'));root.append(description);if(a.status==='published'){const report=panel('Signaler cette annonce'),f=node('form',null,'marketForm'),reason=input(f,'Motif du signalement',{type:'textarea',required:true,max:1000});reason.minLength=10;const b=node('button','Envoyer le signalement','marketButton secondary');b.type='submit';f.append(b);f.onsubmit=async e=>{e.preventDefault();if(!user){$('account').click();return}b.disabled=true;try{await result(db.from('market_reports').insert({listing_id:a.id,reporter_id:user.id,reason:reason.value.trim()}));notice('Signalement reçu par la modération.');reason.value=''}catch(e){notice(e.message,true)}finally{b.disabled=false}};report.append(f);root.append(report)}}
async function messages(){root.replaceChildren();void orderPanel(root,'buyer');root.append(node('h1','Mes messages'),node('p','Échangez avant l’achat. Les conversations sont privées entre l’acheteur et le vendeur.','marketMuted'));const layout=node('div',null,'marketConversation'),aside=node('aside'),conversation=panel('Sélectionnez une conversation');layout.append(aside,conversation);root.append(layout);const threads=await result(db.from('market_threads').select('id,listing_id,buyer_id,seller_id,created_at,market_listings(title),seller_profiles(nickname)').or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`).order('created_at',{ascending:false}).limit(100));if(!threads.length){aside.append(node('p','Aucune conversation. Ouvrez une annonce et cliquez sur « Discuter avec le vendeur ».'));return}let chosen=null,previous='',loading=false;const buttons=new Map();for(const t of threads){const b=action((t.market_listings?.title||'Annonce indisponible')+' · '+(t.seller_id===user.id?'Acheteur':t.seller_profiles?.nickname||'Vendeur'),()=>open(t),true);b.className='marketThread';buttons.set(t.id,b);aside.append(b)}
 async function open(t){clearInterval(chatTimer);chosen=t;previous='';conversation.replaceChildren(node('h2',t.market_listings?.title||'Conversation'));for(const [id,b] of buttons)b.setAttribute('aria-current',String(id===t.id));history.replaceState({},'',`./messages.html?thread=${t.id}`);const chat=node('div',null,'marketChat');chat.setAttribute('aria-live','polite');conversation.append(chat);const form=node('form',null,'marketForm'),body=input(form,'Votre message',{type:'textarea',required:true,max:3000}),send=node('button','Envoyer','marketButton');send.type='submit';form.append(send);conversation.append(form,node('p','Les 100 derniers messages sont affichés. Actualisation toutes les 8 secondes.','marketMuted'));async function refresh(){if(loading||document.hidden)return;loading=true;try{const data=await result(db.from('market_messages').select('id,body,sender_id,created_at').eq('thread_id',t.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100));if(chosen.id!==t.id)return;const signature=data.map(x=>x.id).join(',');if(signature===previous)return;previous=signature;chat.replaceChildren();for(const m of data.reverse()){const bubble=node('div',m.body,'marketMessage'+(m.sender_id===user.id?' mine':''));bubble.append(node('small',(m.sender_id===user.id?'Vous':'Votre interlocuteur')+' · '+date(m.created_at)));chat.append(bubble)}if(!data.length)chat.append(node('p','Commencez la conversation.','marketMuted'));chat.scrollTop=chat.scrollHeight}catch(e){notice('Messages indisponibles : '+e.message,true)}finally{loading=false}}form.onsubmit=async e=>{e.preventDefault();send.disabled=true;try{await result(db.from('market_messages').insert({thread_id:t.id,sender_id:user.id,body:body.value.trim()}));body.value='';await refresh()}catch(e){notice(e.message,true)}finally{send.disabled=false}};await refresh();chatTimer=setInterval(refresh,8000)}
 await open(threads.find(t=>t.id===params.get('thread'))||threads[0]);
}
async function moderation(){root.replaceChildren();const admin=await result(db.from('admin_members').select('user_id').eq('user_id',user.id).maybeSingle());if(!admin)throw Error('Cet espace est réservé à l’administration. Un accès VIP ne donne pas ces droits.');root.append(node('h1','Gestion des vendeurs'),node('p','Vérifiez les profils et les annonces avant publication. Les paiements apparaissent ci-dessous. La validation des points reste distincte.','marketMuted'));
 void orderPanel(root,'admin');
 async function moderate(action,target,value='',note=''){try{await result(db.rpc('market_moderate',{action,target,value,note}))}catch(e){if(e.message==='Abonnement vendeur actif et photo requis')throw Error('Un compte vendeur non suspendu et une photo sont nécessaires.');throw e}notice('Modification enregistrée.');await moderation()}
 const listings=await result(db.from('market_listings').select(fields).order('created_at',{ascending:false}).limit(200)),p=panel('Annonces à modérer · 200 dernières');for(const a of listings.filter(a=>['pending','published','rejected'].includes(a.status))){const r=node('div',null,'marketAdminRow');r.append(link(a.title,`./offre.html?id=${a.id}`),node('p',`${a.seller_profiles?.nickname} · ${a.game} · ${price(a)} · ${states[a.status]}`));const note=input(r,'Message de modération',{max:500});const b=node('div',null,'marketActions');if(a.status==='pending'){
 const ref=input(r,'Référence privée du justificatif vérifié (10 à 180 caractères)',{max:180});
 b.append(action('Valider les droits et publier',async()=>{
   if(ref.value.trim().length<10)throw Error('Indiquez la référence du justificatif de distribution, sans données personnelles.');
   if(!confirm('Avez-vous vérifié le titulaire, le produit, les pays, la durée, la vente par des tiers et les conditions du prestataire de paiement ?'))return;
   await result(db.rpc('ig_publish_reviewed',{source_kind:'market',item_id:a.id,proof_reference:ref.value.trim(),expected:{updated_at:a.updated_at}}));
   notice('Droits contrôlés et publication enregistrée.');await moderation();
 }));
}
b.append(action('À corriger',()=>moderate('listing',a.id,'rejected',note.value),true),action('Retirer',()=>moderate('listing',a.id,'archived',note.value),true));r.append(b);p.append(r)}if(p.children.length===1)p.append(node('p','Aucune annonce à modérer.'));root.append(p);
 const profiles=await result(db.from('seller_profiles').select('*,seller_memberships(*)').order('created_at',{ascending:false}).limit(200)),people=panel('Profils, VIP et vérification · 200 derniers');for(const s of profiles){const m=Array.isArray(s.seller_memberships)?s.seller_memberships[0]:s.seller_memberships;const r=node('div',null,'marketAdminRow');r.append(node('strong',s.nickname),node('p',`${m?.vip?'Ancien statut VIP':'Accès gratuit'} · ${s.verified?'Vérifié':'Non vérifié'} · ${m?.suspended?'Suspendu':'Non suspendu'} · ${m?.verification_requested?'Vérification demandée':''}`));const note=input(r,'Contrôle effectué (pour attribuer le badge)',{max:500});const b=node('div',null,'marketActions');b.append(action(m?.vip?'Retirer le VIP':'Accorder le VIP',()=>moderate('vip',s.id,String(!m?.vip)),true),action(s.verified?'Retirer le badge':'Vérifier le profil',()=>moderate('verify',s.id,String(!s.verified),note.value),true),action(m?.suspended?'Réactiver':'Suspendre',()=>moderate('suspend',s.id,String(!m?.suspended)),true));r.append(b);people.append(r)}root.append(people);
 const sales=panel('Valider une vente et attribuer 300 XP');sales.append(node('p','Réservé aux ventes réellement contrôlées. Ne validez pas une simple conversation. Une annonce ne peut rapporter de l’XP qu’une fois.','marketMuted'));const threads=await result(db.from('market_threads').select('id,listing_id,market_listings(title,status),seller_profiles(nickname)').order('created_at',{ascending:false}).limit(200));const available=threads.filter(t=>t.market_listings?.status==='published');if(available.length){const f=node('form',null,'marketForm'),choice=select(f,'Conversation de la vente',available.map(t=>[t.id,`${t.market_listings.title} · ${t.seller_profiles?.nickname} · ${t.id.slice(0,8)}`]),available[0].id),evidence=input(f,'Référence et contrôle effectué',{required:true,max:2000});evidence.minLength=10;const b=node('button','Confirmer la vente contrôlée','marketButton');b.type='submit';f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await moderate('sale',choice.value,'',evidence.value)}catch(e){notice(e.message,true);b.disabled=false}};sales.append(f)}else sales.append(node('p','Aucune conversation éligible.'));const confirmed=await result(db.from('market_sales').select('listing_id,state,confirmed_at,market_listings(title)').eq('state','confirmed').limit(100));for(const s of confirmed){const row=node('div',null,'marketAdminRow');row.append(node('p',s.market_listings?.title||s.listing_id),action('Annuler la validation et retirer les XP',()=>moderate('void_sale',s.listing_id),true));sales.append(row)}root.append(sales);
 const reports=await result(db.from('market_reports').select('id,listing_id,reason,created_at').order('created_at',{ascending:false}).limit(100)),rp=panel('Signalements');for(const r of reports)rp.append(append(node('div',null,'marketAdminRow'),link('Voir l’annonce',`./offre.html?id=${r.listing_id}`),node('p',r.reason),node('small',date(r.created_at))));if(!reports.length)rp.append(node('p','Aucun signalement.'));root.append(rp)
}
$('close').onclick=()=>$('modal').classList.remove('show');$('modal').onclick=e=>{if(e.target===$('modal'))$('modal').classList.remove('show')};document.addEventListener('keydown',e=>{if(e.key==='Escape')$('modal').classList.remove('show')});
async function render(){clearInterval(chatTimer);try{user=(await db.auth.getUser()).data.user;root.replaceChildren();if(page==='market')await market();else if(page==='profile')await publicProfile();else if(page==='detail')await detail();else if(!user){if(page==='seller'){pitch();addFinancePreview()}login()}else if(page==='seller'){await seller()}else if(page==='messages')await messages();else if(page==='moderation')await moderation()}catch(e){notice(e.message,true);if(!root.children.length)root.append(node('p','Impossible de charger cet espace. Réessayez ou revenez au marché.','marketEmpty'),link('Retour au marché','./marche.html'))}}
await render();db.auth.onAuthStateChange((event,session)=>{if((session?.user?.id||null)!==(user?.id||null)){user=session?.user||null;setTimeout(render,0)}});window.addEventListener('pagehide',()=>clearInterval(chatTimer));
