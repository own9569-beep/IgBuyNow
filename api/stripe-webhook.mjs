import {settle} from '../lib/market-payments.mjs';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {transition,confirmed,payment} from '../lib/orders.mjs';

export const config={api:{bodyParser:false}};
export function valid(raw,signature,secret){
 const fields=signature.split(',');
 const time=fields.find(x=>x.startsWith('t='))?.slice(2);
 if(!/^\d+$/.test(time)||Math.abs(Date.now()/1000-Number(time))>300)return false;
 const digest=createHmac('sha256',secret).update(time+'.').update(raw).digest();
 return fields.some(x=>/^v1=[a-f0-9]{64}$/.test(x)&&timingSafeEqual(digest,Buffer.from(x.slice(3),'hex')));
}
export default async function webhook(req,res){

 if(req.method!=='POST')return res.status(405).end();
 if(process.env.VERCEL_ENV!=='production'||!process.env.STRIPE_ORDER_TOKEN)return res.status(503).end();
 if(!req.headers['stripe-signature'])return res.status(400).end();
 const secret=await payment('signing');
 if(!secret)return res.status(503).end();
 const chunks=[];
 let n=0;
 for await(const chunk of req){
  if((n+=chunk.length)>1048576)return res.status(413).end();
  chunks.push(chunk);
 }
 const raw=Buffer.concat(chunks);
 if(!valid(raw,req.headers['stripe-signature']||'',secret))return res.status(400).end();
 const event=JSON.parse(raw);
 const session=event.data.object;
 if(event.livemode && session.livemode && session.metadata?.store==='ig-market' &&
   ['checkout.session.completed','checkout.session.expired'].includes(event.type)){
   try{await settle(session);return res.status(204).end()}catch{return res.status(500).end()}
 }
 if(!event.livemode||!session.livemode||session.metadata?.store!=='igbuynow')return res.status(204).end();
 let action;
 if(event.type==='checkout.session.expired' && session.status==='expired')action='expired';
 else if(event.type==='checkout.session.completed' && confirmed(session,session.client_reference_id))action='paid';
 else return res.status(204).end();
 try{
  const ok=await transition(session,action);
  return res.status(ok||action==='expired'?204:500).end();
 }catch{return res.status(500).end()}
}

