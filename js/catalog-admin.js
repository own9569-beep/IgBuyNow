import {entries,bySlug,safeImage,setImage,merge,catalogPrice,catalogRows} from './catalog-universe.js';
export function mountCatalogEditor(db){
 const $=id=>document.getElementById(id);
 const form=$('catalogMetaForm'), picker=$('catalogMetaPick'), img=$('catalogMetaImage'), status=$('catalogMetaStatus');
 const file=$('catalogMetaFile'), imageUrl=$('catalogMetaUrl'), mode=$('catalogMetaMode'), min=$('catalogMetaMin'), max=$('catalogMetaMax'), preview=$('catalogMetaPreviewTitle'), price=$('catalogMetaPreviewPrice');
 let imageData='', previousImage='', generation=0, busy=false, loaded=false;
 for(const group of new Set(entries.map(e=>e.group))){
   const optgroup=document.createElement('optgroup');optgroup.label=group.title;
   for(const e of entries.filter(e=>e.group===group)){const option=document.createElement('option');option.value=e.slug;option.textContent=e.name;optgroup.append(option)}
   picker.append(optgroup);
 }
 picker.value='spotify';
 const setStatus=(text,error=false)=>{status.textContent=text;status.dataset.state=error?'error':'ok'};
 function cents(el){const v=el.valueAsNumber;return Number.isFinite(v)?Math.round(v*100):null}
 function show(){
   const base=bySlug.get(picker.value);if(!base)return;
   const item=merge(base,{
      display_name:form.elements.display_name.value.trim(),title:form.elements.title.value.trim(),
      image_src:imageData||(imageUrl.value?safeImage(imageUrl.value):previousImage),price_mode:mode.value,price_min_cents:cents(min),price_max_cents:cents(max)
   });
   preview.textContent=item.title;setImage(img,item,base);
   price.textContent=catalogPrice(item)||'Aucun prix affiché';
   min.parentElement.hidden=mode.value==='none';min.disabled=mode.value==='none';min.required=!min.disabled;
   max.parentElement.hidden=mode.value!=='range';max.disabled=mode.value!=='range';max.required=!max.disabled;
 }
 function lock(value){
   busy=value;picker.disabled=value;
   for(const button of form.querySelectorAll('button'))button.disabled=value||!loaded;
 }
 async function load(){
   const seq=++generation,slug=picker.value;
   loaded=false;form.reset();imageData='';previousImage='';imageUrl.value='';show();lock(true);setStatus('Chargement de la fiche…');
   try{
    const [row]=await catalogRows(db,[slug]);if(seq!==generation)return;
    if(row){
      form.elements.display_name.value=row.display_name||'';form.elements.title.value=row.title||'';mode.value=row.price_mode;
      if(row.price_min_cents!=null)min.value=row.price_min_cents/100;
      if(row.price_max_cents!=null)max.value=row.price_max_cents/100;
      previousImage=row.image_src||'';if(previousImage.startsWith('https://'))imageUrl.value=previousImage;
    }
    const base=bySlug.get(slug);form.elements.display_name.placeholder=base.name;form.elements.title.placeholder=base.title;
    loaded=true;setStatus(row?'Fiche personnalisée.':'Visuel et titre par défaut.');show();
   }catch{if(seq===generation)setStatus('Impossible de charger cette fiche. Réessaie avant de modifier.',true);return}
   finally{if(seq===generation)lock(false)}
 }
 async function imageFromFile(f){
    if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024)throw Error('Choisis une image PNG, JPG ou WebP de moins de 8 Mo.');
    const bitmap=await createImageBitmap(f);
    try{
       const scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');
       canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
       const context=canvas.getContext('2d');context.drawImage(bitmap,0,0,canvas.width,canvas.height);
       for(const quality of [.84,.73,.60,.48]){const data=canvas.toDataURL('image/webp',quality);if(safeImage(data))return data}
       throw Error('Image trop lourde après compression, essaie une autre photo.');
    }finally{bitmap.close()}
 }
 function restoreImage(){generation++;previousImage='';imageData='';file.value='';imageUrl.value='';show();setStatus('Image par défaut sélectionnée. Enregistre pour appliquer.')}
 file.addEventListener('change',async()=>{
   if(!file.files[0])return;
   const seq=++generation;lock(true);
   try{const data=await imageFromFile(file.files[0]);if(seq!==generation)return;imageData=data;imageUrl.value='';show();setStatus('Nouvelle image prête. Enregistre pour appliquer.')}
   catch(err){setStatus(err.message||'Cette image ne peut pas être ouverte.',true);file.value=''}
   finally{if(seq===generation)lock(false)}
 });
 picker.addEventListener('change',load);
 form.addEventListener('input',event=>{if(event.target===imageUrl){imageData='';previousImage='';file.value=''}show()});
 $('catalogMetaRestore').addEventListener('click',restoreImage);
 $('catalogMetaRetry').addEventListener('click',load);
 form.addEventListener('submit',async event=>{
   event.preventDefault();if(busy||!loaded)return;
   const row={slug:picker.value,display_name:form.elements.display_name.value.trim()||null,title:form.elements.title.value.trim()||null,
     image_src:imageData||(imageUrl.value?safeImage(imageUrl.value):previousImage)||null,price_mode:mode.value,
     price_min_cents:mode.value==='none'?null:cents(min),price_max_cents:mode.value==='range'?cents(max):null};
   if(imageUrl.value&&!safeImage(imageUrl.value)){setStatus('Colle une adresse HTTPS valide pour l’image.',true);return}
   if(mode.value==='range'&&row.price_min_cents>row.price_max_cents){setStatus('Le prix maximum doit être au moins égal au minimum.',true);return}
   lock(true);try{
     const {data,error}=await db.from('catalog_universe_overrides').upsert(row,{onConflict:'slug'}).select('slug').single();
     if(error||data?.slug!==row.slug)throw error||Error('Enregistrement non confirmé');
     await load();setStatus('Fiche enregistrée. Les annonces et les paiements n’ont pas été modifiés.');
   }catch{setStatus('Enregistrement impossible. Vérifie ton accès administrateur et réessaie.',true)}
   finally{lock(false)}
 });
 return {load};
}
