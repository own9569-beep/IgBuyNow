import {groups,hrefFor} from './universe-data.js';
export const entries = groups.flatMap(group => group.entries.map(([slug,name,subtitle,tone]) => ({
  slug, name, subtitle, title:name, tone, group, href:hrefFor(group,slug), price_mode:'none',
  image_src:'./assets/univers/'+slug+'.webp'
})));
export const bySlug = new Map(entries.map(item=>[item.slug,item]));
const priceFormat=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:2});
export function safeImage(value){
  if(typeof value!=='string')return '';
  if(value.length<=165000&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return value;
  if(value.length>2048||/[\s<>]/.test(value))return '';
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
export function catalogPrice(item){
  if(item?.price_mode==='fixed'&&Number.isInteger(item.price_min_cents))return priceFormat.format(item.price_min_cents/100);
  if(item?.price_mode==='range'&&Number.isInteger(item.price_min_cents)&&Number.isInteger(item.price_max_cents))return priceFormat.format(item.price_min_cents/100)+' à '+priceFormat.format(item.price_max_cents/100);
  return '';
}
export function merge(item,row){
  if(!row)return item;
  return {...item,name:row.display_name||item.name,title:row.title||row.display_name||item.title,
    image_src:safeImage(row.image_src)||item.image_src,
    price_mode:row.price_mode,price_min_cents:row.price_min_cents,price_max_cents:row.price_max_cents};
}
export function setImage(img,item,base){
  img.referrerPolicy='no-referrer';
  img.onerror=()=>{img.onerror=null;if(base?.image_src&&img.getAttribute('src')!==base.image_src)img.src=base.image_src};
  if(img.getAttribute('src')!==item.image_src)img.src=item.image_src;
}
export async function catalogRows(db,slugs){
  if(!slugs.length)return [];
  const {data,error}=await db.from('catalog_universe_overrides').select('slug,display_name,title,image_src,price_mode,price_min_cents,price_max_cents').in('slug',slugs).abortSignal(AbortSignal.timeout(6000));
  if(error)throw error;
  return data||[];
}
