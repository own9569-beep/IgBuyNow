import {catalogDrawer} from './catalog-drawer.js';
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const link=(text,url,cls='')=>{const a=el('a',cls,text);a.href=url;return a};
const glyph=(lines)=>{const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.85');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');for(const d of lines){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);s.append(p)}return s};
const button=(className,label,paths)=>{const b=el('button',className);b.type='button';b.setAttribute('aria-label',label);b.append(glyph(paths));return b};
const store=[
 ['Marché multi-jeux','./marche.html','⌘'],
 ['Comptes','./marche.html?type=Compte','○'],
 ['Objets','./marche.html?type=Objet','◇'],
 ['Services','./marche.html?type=Service','↗'],
 ['Autres offres','./marche.html?type=Autre','□'],
 ['Catalogue de la boutique','./#annonces','▤'],
 ['Conditions de publication','./informations.html#distribution','◷'],
 ['Offres et promotions','./#promotions','%']
];
const community=[
 ['Espace vendeur','./vendeurs.html','↗'],
 ['Messages','./messages.html','▢'],
 ['Mes demandes','./mes-demandes.html','≡'],
 ['Roue hebdo','./roue.html','◌'],
 ['Aide et contact','./informations.html','?']
];
function section(label,rows){
 const sec=el('section','gnDrawerSection');sec.append(el('h3','gnDrawerHeading',label));
 for(const [text,href,icon] of rows){
  const a=link('',href,'gnDrawerItem'),g=el('span','gnDrawerGlyph',icon),arrow=el('span','gnDrawerArrow','›');g.setAttribute('aria-hidden','true');arrow.setAttribute('aria-hidden','true');
  a.append(g,el('span','',text),arrow);
  const target=new URL(href,location.href);
  if(location.pathname===target.pathname&&['type','service','univers'].every(key=>new URLSearchParams(location.search).get(key)===target.searchParams.get(key))&&location.hash===target.hash)a.setAttribute('aria-current','page');
  sec.append(a);
 }
 return sec;
}
function boot(){
 if(document.getElementById('ig-store-menu'))return;
 let row=document.querySelector('.topbar .topinner');
 if(!row&&!document.body.classList.contains('gnStandalone'))return;
 if(!row){const h=el('header','topbar');row=el('div','topinner');const brand=link('', './','brand');brand.append(el('span','','IG Buy '),el('em','','Now'));row.append(brand);h.append(row);document.body.prepend(h)}
 const brand=row.querySelector('.brand');if(!brand)return;
 const burger=button('gnBurger','Ouvrir les catégories',['M4 6h16M4 12h16M4 18h16']);
 burger.id='ig-store-menu';burger.setAttribute('aria-expanded','false');burger.setAttribute('aria-controls','ig-store-drawer');burger.setAttribute('aria-haspopup','dialog');
 const oldSearch=row.querySelector('.topSearch');const query=oldSearch?.querySelector('input')||el('input');
 const form=el('form','gnSearch');form.action='./marche.html';form.method='get';form.setAttribute('role','search');form.setAttribute('aria-label','Rechercher sur le marché');
 query.type='search';query.name='q';query.maxLength=80;query.placeholder='Rechercher un jeu, une annonce…';query.setAttribute('aria-label','Jeu ou mot-clé');
 if(location.pathname.endsWith('/marche.html')) query.value=new URLSearchParams(location.search).get('q')||'';
 if(document.body.dataset.marketPage==='universes'){
  const q=new URLSearchParams(location.search);
  form.action='./univers.html';form.setAttribute('aria-label','Rechercher dans le catalogue');
  query.placeholder='Rechercher un jeu, une app…';
  query.value=q.get('q')||'';
  if(q.has('univers')&&!q.has('service')){
   const keep=el('input');keep.name='univers';keep.type='hidden';keep.value=q.get('univers');form.append(keep);
  }
  query.addEventListener('input',()=>{
   const local=document.getElementById('gnUniverseSearch');
   if(local&&!q.has('service')){local.value=query.value;local.dispatchEvent(new Event('input'))}
  });
 }
 const go=button('gnSearchGo','Rechercher',['M16 16l4 4','M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z']);go.type='submit';form.append(query,go);oldSearch?.remove();
 const right=el('div','gnActions');right.append(link('Vendre','./vendeurs.html','gnSell'));
 const group=row.querySelector('.headActions');const account=group?null:row.querySelector('#account');if(group)right.append(group);else if(account)right.append(account);else right.append(link('Mon compte','./vendeurs.html','gnAccountLink'));
 const accountButton=right.querySelector('#account');if(accountButton)accountButton.setAttribute('aria-label','Mon compte');
 brand.before(burger);brand.after(form,right);
 const drawer=el('dialog','gnDrawer');drawer.id='ig-store-drawer';drawer.setAttribute('aria-labelledby','gnDrawerTitle');
 const close=button('gnDrawerClose','Fermer le menu',['m6 6 12 12M18 6 6 18']);
 const title=el('h2','', 'Toutes les catégories');title.id='gnDrawerTitle';
 const drawerTop=el('div','gnDrawerTop');drawerTop.append(title,close);
 const menu=el('nav','gnDrawerItems');menu.setAttribute('aria-label','Catégories et navigation principale');
 const css=el('link');css.rel='stylesheet';css.href='./css/drawer-catalog.css';document.head.append(css);
 const foot=link('Ouvrir ma boutique gratuitement','./vendeurs.html','gnDrawerSell');
 drawer.append(drawerTop,menu,foot);document.body.append(drawer);
 const catalog=catalogDrawer({drawer,menu,title,close,section,store,community});
 function opened(){catalog.opened();burger.setAttribute('aria-expanded','true');document.documentElement.classList.add('gnDrawerOpen');close.focus()}
 function closed(){burger.setAttribute('aria-expanded','false');document.documentElement.classList.remove('gnDrawerOpen');burger.focus()}
 function dismiss(){if(typeof drawer.close==='function')drawer.close();else{drawer.removeAttribute('open');closed()}}
 burger.addEventListener('click',()=>{if(drawer.open)return;if(typeof drawer.showModal==='function')drawer.showModal();else drawer.setAttribute('open','');opened()});
 close.addEventListener('click',dismiss);drawer.addEventListener('close',closed);
 drawer.addEventListener('click',e=>{if(e.target instanceof Element&&(e.target.closest('a')||e.target===drawer&&!e.composedPath().includes(drawerTop)&&e.clientX>drawer.getBoundingClientRect().right))dismiss()});
 drawer.addEventListener('keydown',e=>{if(e.key==='Escape'&&typeof drawer.close!=='function'){e.preventDefault();dismiss()}});
 document.body.classList.add('gnReady');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
