import {groups,hrefFor} from './universe-data.js';
const $=id=>document.getElementById(id);
$('close').addEventListener('click',()=>$('modal').classList.remove('show'));
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').classList.remove('show')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('modal').classList.remove('show')});
const q=new URLSearchParams(location.search);
const group=groups.find(g=>g.id===q.get('univers'));
const entry=group?.entries.find(([slug])=>slug===q.get('service'));
const normalize=s=>s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu,'');
const shelves=[...document.querySelectorAll('#gnUniverseDirectory .gnUniverseShelf')];
function display(){
 const term=normalize($('gnUniverseSearch').value.trim());let count=0;
 for(const shelf of shelves){
  const cards=[...shelf.querySelectorAll('.gnUniverseCard')];
  for(const a of cards){
   a.hidden=!(normalize(a.dataset.title).includes(term)&&(!group||group.id===shelf.dataset.universe)&&(!entry||a.dataset.key!==entry[0]));
   if(!a.hidden)count++;
  }
  shelf.hidden=cards.every(a=>a.hidden);
 }
 $('gnUniverseStatus').textContent=term?count+' rubrique'+(count!==1?'s':''):'';
}
if(group&&!entry){
 document.body.classList.add('catalogCategoryView');
 for(const a of $('gnUniverseJump').querySelectorAll('a')){
  if(new URL(a.href,location.href).searchParams.get('univers')===group.id)a.setAttribute('aria-current','page');
 }
}
if(group){$('gnUniverseTitle').textContent=group.title;$('gnUniverseText').textContent=group.hint+'. Choisis une rubrique pour la consulter.';$('gnUniverseBack').href='./univers.html';$('gnUniverseBack').textContent='← Tous les univers';}
if(entry){
 $('gnUniverseTitle').textContent=entry[1];document.title=entry[1]+' · IG Buy Now';
 $('gnUniverseKicker').textContent=group.title;
 $('gnUniverseText').textContent='Espace '+entry[1]+' sur IG Buy Now.';
 $('gnUniverseEmpty').hidden=false;
 $('gnUniverseBack').href=hrefFor(group);$('gnUniverseBack').textContent='← '+group.title;
 $('gnBrowseMore').href=hrefFor(group);$('gnBrowseMore').textContent='Voir les autres rubriques';
 $('gnUniverseJump').hidden=true;$('gnUniverseTools').hidden=true;$('gnUniverseDirectory').hidden=true;
}else{
 if(group)document.title=group.title+' · IG Buy Now';
 $('gnUniverseSearch').value=q.get('q')||'';
 $('gnUniverseSearch').addEventListener('input',display);display();
}
