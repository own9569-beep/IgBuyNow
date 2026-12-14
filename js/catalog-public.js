import {allowedDemo} from './subscription-preview-host.js';
import {bySlug,catalogRows,merge,setImage,catalogPrice} from './catalog-universe.js';
const cards=[...document.querySelectorAll('a.gnUniverseCard,a.gnSubCard')].map(a=> {
  const slug=a.dataset.key||new URL(a.href,location.href).searchParams.get('service');
  return [a,bySlug.get(slug)];
}).filter(([,item])=>item);
const query=new URLSearchParams(location.search);
const requested=bySlug.get(query.get('service'));
const active=requested&&(query.get('univers')===requested.group.id||document.body.dataset.marketPage==='subscriptions'&&requested.group.id==='streaming')?requested:null;
const id=x=>document.getElementById(x);
function priceNode(container,item,isDetail=false){
  let node=container.querySelector('.catalogDisplayPrice');
  const label=catalogPrice(item);
  if(!label){node?.remove();return}
  if(!node){node=document.createElement(isDetail?'p':'small');node.className='catalogDisplayPrice';container.append(node)}
  node.textContent=isDetail?'Prix indicatif : '+label:label;
}
function render(overrides){
  for(const [a,base] of cards){
    const row=overrides.get(base.slug); if(!row)continue;
    const item=merge(base,row);
    const img=a.querySelector('img.catalogArt');if(img)setImage(img,item,base);
    a.querySelector('strong').textContent=item.name;
    a.dataset.title=[item.name,item.title,item.subtitle].join(' ');
    priceNode(a.querySelector('.gnUniverseLabel')||a,item);
  }
  if(active){
    const item=merge(active,overrides.get(active.slug));
    const title=id('gnUniverseTitle')||id('subscriptionTitle');
    const intro=title?.closest('.gnSubIntro'); if(!intro)return;
    const art=intro.querySelector('img.catalogArt');
    if(art){setImage(art,item,active);art.parentElement.hidden=false;intro.classList.add('catalogServiceIntro')}
    if(title){title.textContent=item.title;document.title=item.title+' · IG Buy Now'}
    const text=id('gnUniverseText')||id('subscriptionText'); if(text)text.textContent='Découvre la rubrique '+item.name+'. Les offres des vendeurs s’afficheront ici.';
    priceNode(intro.querySelector('.catalogIntroText')||intro,item,true);
  }
}
render(new Map());
if(active?.slug==='netflix'&&allowedDemo()){
 const empty=id('gnUniverseEmpty')||id('subscriptionEmpty');
 if(empty){
  empty.querySelector('h2').textContent='Comparer les offres Netflix';
  empty.querySelector('p').textContent='Essaie le comparateur avec des vendeurs fictifs. Aucun achat ni paiement.';
  const link=empty.querySelector('a');link.href='./netflix-apercu.html';link.textContent='Voir les offres de démonstration';
 }
}
try{
  const {db}=await import('./client.js');
  const slugs=[...new Set([...cards.map(([,i])=>i.slug),...(active?[active.slug]:[])])];
  render(new Map((await catalogRows(db,slugs)).map(row=>[row.slug,row])));
  const search=id('gnUniverseSearch');if(search?.value)search.dispatchEvent(new Event('input'));
}catch{/* A failed override read never hides the built-in catalog. */}
