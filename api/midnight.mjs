import {readFile} from 'node:fs/promises';
const page='https://ig-buy-now.vercel.app/midnight.html';
const stripe='https://api.stripe.com/v1/checkout/sessions';
const sku='midnight-circuit-v1';

export function eligible(s){
 return s.livemode===true && s.mode==='payment' && s.status==='complete' &&
 s.payment_status==='paid' && s.metadata?.product===sku &&
 s.amount_total===50 && s.currency==='eur';
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const fail=code=>res.status(code).json({error:true});
 if(req.method!=='POST')return fail(405);
 if(!req.headers['content-type']?.startsWith('application/json'))return fail(415);
 const key=process.env.STRIPE_SECRET_KEY?.trim();
 if(process.env.VERCEL_ENV!=='production'|| !/^[sr]k_live_.+/.test(key))return fail(503);
 const headers={'Stripe-Version':'2025-03-31.basil',Authorization:'Bearer '+key};
 const {action,session}=req.body||{};
 try{
  if(action==='buy'){
   const account=await fetch('https://api.stripe.com/v1/account',{headers});
   if(!account.ok)return fail(503);
   const a=await account.json();
   if(!a.charges_enabled||!a.payouts_enabled||a.capabilities?.card_payments!=='active')return fail(503);
   const body=new URLSearchParams({
    mode:'payment','payment_method_types[0]':'card','metadata[product]':sku,
    success_url:page+'#paid={CHECKOUT_SESSION_ID}',cancel_url:page+'#cancel',
    'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'eur',
    'line_items[0][price_data][unit_amount]':'50',
    'line_items[0][price_data][product_data][name]':'Midnight Circuit · Fond d’écran mobile JPEG',
    'line_items[0][price_data][product_data][description]':'852 × 1847 px · Usage personnel · Téléchargement au retour sur IG Buy Now'
   });
   const r=await fetch(stripe,{method:'POST',headers,body});
   if(!r.ok){const {error}=await r.json();console.error('Checkout Midnight HTTP',r.status,error?.code,error?.param,error?.message?.replace(/[a-zA-Z0-9_]{15,}/g,'…')?.slice(0,240));return fail(502)}
   const s=await r.json();
   if(!s.livemode||s.amount_total!==50||s.currency!=='eur'||new URL(s.url).origin!=='https://checkout.stripe.com')return fail(502);
   return res.json({url:s.url});
  }
  if(!['verify','download'].includes(action)||typeof session!=='string'||!/^cs_live_[a-zA-Z0-9]{10,180}$/.test(session))return fail(400);
  const r=await fetch(stripe+'/'+session,{headers,cache:'no-store'});
  if(!r.ok)return fail(r.status===404?403:502);
  const s=await r.json();
  if(s.id!==session||!eligible(s))return fail(403);
  if(action==='verify')return res.json({paid:true});
  const data=await readFile(new URL('../private/midnight.jpg',import.meta.url));
  res.setHeader('Content-Type','image/jpeg');
  res.setHeader('Content-Disposition','attachment; filename="Midnight-Circuit.jpg"');
  return res.end(data);
 }catch{return fail(502)}
}
