import {entries,bySlug,catalogRows,merge,setImage} from './catalog-universe.js';
import {groups,hrefFor} from './universe-data.js';
const node=(tag,css,text)=>{const a=document.createElement(tag);if(css)a.className=css;if(text)a.textContent=text;return a};
const normalize=s=>s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu,'');
const primary=['spotify','netflix','chatgpt','youtube-premium'];
const covers={streaming:'spotify',jeux:'fortnite',roblox:'blox-fruits',logiciels:'chatgpt',cartes:'steam'};
export function catalogDrawer({drawer,menu,title,close,section,store,community}){
 let group=null, rows=new Map(), reading=false, fetched=false, focusBack=null, previousButton=null;
 const top=title.parentElement;
 const back=node('button','gnDrawerBack','‹');back.type='button';back.hidden=true;back.setAttribute('aria-label','Revenir aux catégories');top.prepend(back);
 const find=node('div','gnDrawerFinder');
 const query=node('input','gnDrawerQuery');query.type='search';query.placeholder='Rechercher un jeu, une app…';query.setAttribute('aria-label','Rechercher un jeu ou une application');query.maxLength=80;
 const status=node('span','gnDrawerResultStatus');status.setAttribute('role','status');
 find.append(query,status);menu.append(find);
 const result=node('div','gnDrawerCatalogue');menu.append(result);
 const arrow=()=>{const a=node('span','gnDrawerArrow','›');a.setAttribute('aria-hidden','true');return a};
 function label(name,hint){
   const t=node('span','gnDrawerItemLabels');
   t.append(node('span','gnDrawerItemName',name));if(hint)t.append(node('small','gnDrawerItemHint',hint));return t;
 }
 function art(base,item){
   const img=node('img','gnDrawerArt');img.alt='';img.width=40;img.height=40;img.decoding='async';img.loading='lazy';
   setImage(img,item,base);return img;
 }
 function listing(base){
   const item=merge(base,rows.get(base.slug));
   const a=node('a','gnDrawerItem gnDrawerBrand');a.href=base.href;
   a.append(art(base,item),label(item.name,null),arrow());
   const q=new URLSearchParams(location.search);
   if(q.get('service')===base.slug&&q.get('univers')===base.group.id)a.setAttribute('aria-current','page');
   return a;
 }
 function family(g){
   const b=node('button','gnDrawerItem gnDrawerFamily');b.type='button';b.dataset.family=g.id;
   const base=bySlug.get(covers[g.id]);b.append(art(base,merge(base,rows.get(base.slug))),label(g.title,g.entries.length+' rubriques'),arrow());
   b.addEventListener('click',()=>{group=g;previousButton=g.id;query.value='';menu.scrollTop=0;render();title.focus()});
   return b;
 }
 function buildSection(heading,children){
   const s=node('section','gnDrawerSection');s.append(node('h3','gnDrawerHeading',heading),...children);return s;
 }
 function render(){
   const term=normalize(query.value.trim());
   back.hidden=!group;
   title.textContent=group?group.title:'Toutes les catégories';title.tabIndex=-1;
   query.placeholder=group?'Rechercher dans cette catégorie…':'Rechercher un jeu, une app…';
   const focus=drawer.contains(document.activeElement)?document.activeElement:null;
   const focusedLink=focus?.closest?.('a')?.getAttribute('href');
   const focusedFamily=focus?.dataset?.family;
   status.textContent='';
   if(term){
    const hits=entries.filter(base=>{const i=merge(base,rows.get(base.slug));return (!group||base.group===group)&&term.split(/\s+/).every(word=>normalize([i.name,i.title,i.subtitle,i.group.title,base.slug].join(' ')).includes(word))});
    status.textContent=hits.length?(hits.length+' résultat'+(hits.length===1?'':'s')):'Aucun résultat';
    result.replaceChildren(hits.length?buildSection('Résultats',hits.map(listing)):node('p','gnDrawerNone','Essaie un autre nom.'));
   }else if(group){
    const as=entries.filter(base=>base.group===group).map(listing);
    const all=node('a','gnDrawerAll','Voir la catégorie');all.href=hrefFor(group);all.append(arrow());
    result.replaceChildren(buildSection('Toutes les rubriques',as),all);
   }else{
    const all=node('a','gnDrawerAll','Voir tout le catalogue');all.href='./univers.html';all.append(arrow());
    result.replaceChildren(buildSection('À découvrir',primary.map(id=>listing(bySlug.get(id)))),
      buildSection('Jeux et services',groups.map(family)),all,section('Explorer le marché',store),section('Vendre et gérer',community));
   }
   if(focusedLink||focusedFamily){
    const replacement=[...result.querySelectorAll('a,button')].find(e=>focusedLink?e.getAttribute('href')===focusedLink:e.dataset.family===focusedFamily);
    replacement?.focus();
   }
   if(focusBack){
    result.querySelector('[data-family="'+focusBack+'"]')?.focus();focusBack=null;
   }
 }
 query.addEventListener('input',()=>{result.parentElement.scrollTop=0;render()});
 back.addEventListener('click',()=>{focusBack=previousButton;group=null;query.value='';render();});
 function opened(){
   group=null;query.value='';menu.scrollTop=0;render();
   if(fetched||reading)return;reading=true;
   import('./client.js').then(({db})=>catalogRows(db,entries.map(i=>i.slug))).then(list=>{
     rows=new Map(list.map(row=>[row.slug,row]));fetched=true;if(drawer.open&&rows.size)render();
   }).catch(()=>{}).finally(()=>{reading=false});
 }
 render();
 return {opened};
}
