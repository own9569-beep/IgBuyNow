const services=new Map([
 ['netflix','Netflix'], ['spotify','Spotify'], ['disney-plus','Disney+'],
 ['youtube-premium','YouTube Premium'], ['prime-video','Prime Video'], ['crunchyroll','Crunchyroll']
]);
const name=services.get(new URLSearchParams(location.search).get('service'));
const $=id=>document.getElementById(id);
$('close').addEventListener('click',()=>$('modal').classList.remove('show'));
$('modal').addEventListener('click',event=>{if(event.target===$('modal'))$('modal').classList.remove('show')});
document.addEventListener('keydown',event=>{if(event.key==='Escape')$('modal').classList.remove('show')});
if(name){
 document.title=name+' · Abonnements · IG Buy Now';
 $('subscriptionTitle').textContent=name;
 $('subscriptionText').textContent='Rubrique '+name+' sur IG Buy Now.';
 $('subscriptionEmpty').hidden=false;
 $('gnSubsHeading').textContent='Les autres services';
 document.querySelectorAll('.gnSubCard').forEach(a=>{if(services.get(new URL(a.href).searchParams.get('service'))===name)a.hidden=true});
}
