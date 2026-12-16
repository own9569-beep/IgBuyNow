import {randomUUID} from 'node:crypto';
import config from '../config/auth.json' with {type:'json'};
import {eligible} from './seller-connect.mjs';
import {base,checkCharge,db,rate,request,settle,stripe,visible} from '../lib/market-payments.mjs';

async function verified(destination,seller){
 const a=await stripe('accounts/'+destination);
 if(!eligible(a,seller)||a.id!==destination||!['daily','weekly','monthly'].includes(a.settings?.payouts?.schedule?.interval))throw Error('account unavailable');
}
async function checkout(auth,listing,expected){
 const offer=await db(auth,'offer',{listing,rate});
 if(offer.busy){
   const current=await stripe('checkout/sessions/'+offer.busy);
   if(current.status!=='open')await settle(current);
   if(current.status!=='expired')throw Error('reserved');
 }
 if(offer.total!==expected)throw Error('price changed');
 await verified(offer.destination,offer.seller);
 const id=randomUUID();
 const session=await stripe('checkout/sessions',{
   mode:'payment',client_reference_id:id,'metadata[store]':'ig-market','metadata[order]':id,
   'payment_intent_data[metadata][order]':id,'payment_intent_data[transfer_group]':'market_'+id,
   'payment_method_types[0]':'card','line_items[0][price_data][currency]':'eur',
   'line_items[0][price_data][product_data][name]':offer.title,'line_items[0][quantity]':'1',
   'line_items[0][price_data][unit_amount]':offer.total,expires_at:Math.floor(Date.now()/1000)+1860,
   success_url:base+'/messages.html?order='+id,cancel_url:base+'/messages.html?order='+id
 },'buy-'+id);
 if(!session.livemode||session.amount_total!==offer.total||session.currency!=='eur'||session.client_reference_id!==id||
    new URL(session.url).origin!=='https://checkout.stripe.com')throw Error('checkout');
 try{await db(auth,'reserve',{listing,rate,id,destination:offer.destination,version:offer.version,total:offer.total,sid:session.id})}
 catch(e){await stripe('checkout/sessions/'+session.id+'/expire',{});throw e}
 return {url:session.url};
}
async function money(auth,user,op,id,note){
 let o=await db(auth,'read',{id});
 const withdraw=op==='withdraw';
 if(o.id!==id||!Number.isSafeInteger(o.total)||!Number.isSafeInteger(o.commission)||o.commission<0||o.commission>=o.total||!Number.isSafeInteger(o.fee)||o.fee<0)throw Error('invalid order');
 if(withdraw?user!==o.seller:user===o.buyer||user===o.seller)throw Error('owner');
 const retry=o.state===(withdraw?'sending':'refunding');
 if(!retry&&!(withdraw?visible(o,new Date().toISOString()).ready:['disputed','paid','review'].includes(o.state)))throw Error('state');
 if(retry){
   const path=withdraw?'transfers?transfer_group=market_'+id:'refunds?charge='+o.charge;
   const previous=(await stripe(path)).data.find(x=>x.metadata?.order===id);
   if(previous){
     if(withdraw&&previous.destination===o.destination&&previous.source_transaction===o.charge&&previous.livemode&&
       previous.amount===o.total-o.commission-o.fee&&!previous.reversed&&!previous.amount_reversed&&previous.currency==='eur')
        return db(auth,'sent',{id,ref:previous.id});
     if(!withdraw&&previous.charge===o.charge&&previous.amount===o.total&&previous.currency==='eur'&&previous.status==='succeeded')
        return db(auth,'refunded',{id,ref:previous.id});
     throw Error('manual reconciliation');
   }
 }
 const c=await stripe('charges/'+o.charge+'?expand[]=balance_transaction');
 checkCharge(c,o.total);
 if(c.id!==o.charge||c.metadata?.order!==o.id||c.disputed||c.refunded||c.amount_refunded!==0){
   if(!retry)await db(auth,'block',{id});
   throw Error('bank review');
 }
 if(withdraw){
   await verified(o.destination,o.seller);
   if(c.balance_transaction?.fee!==o.fee||c.balance_transaction.currency!=='eur')throw Error('fees');
 }
 const before=o;
 if(!retry)o=await db(auth,op,{id,note});
 if(['seller','buyer','destination','fee','commission'].some(field=>o[field]!==before[field]))throw Error('order changed');
 if(o.id!==id||o.state!==(withdraw?'sending':'refunding')||!Number.isFinite(Date.parse(o.locked_at))||o.charge!==c.id||o.total!==c.amount)throw Error('invalid lock');
 if(Date.parse(o.locked_at)>Date.now()+60000||Date.now()-Date.parse(o.locked_at)>22*3600000)throw Error('manual reconciliation');
 if(withdraw){
   const amount=o.total-o.commission-o.fee;
   const tr=await stripe('transfers',{amount,currency:'eur',destination:o.destination,source_transaction:o.charge,
     transfer_group:'market_'+id,'metadata[order]':id},'withdraw-'+id);
   if(!tr.livemode||tr.amount!==amount||tr.currency!=='eur'||tr.destination!==o.destination||tr.source_transaction!==o.charge||tr.reversed||tr.amount_reversed)throw Error('transfer');
   await db(auth,'sent',{id,ref:tr.id});
 }else{
   const refund=await stripe('refunds',{charge:o.charge,amount:o.total,'metadata[order]':id},'refund-'+id);
   if(refund.status!=='succeeded'||refund.charge!==o.charge||refund.amount!==o.total||refund.currency!=='eur')throw Error('refund pending');
   await db(auth,'refunded',{id,ref:refund.id});
 }
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 const fail=status=>res.status(status).json({error:true});
 if(req.method!=='POST')return fail(405);
 const auth=req.headers.authorization;
 if(!auth?.startsWith('Bearer '))return fail(401);
 if(process.env.VERCEL_ENV!=='production')return fail(503);
 let user;
 try{user=await request(config.supabaseUrl+'/auth/v1/user',{apikey:config.supabaseAnonKey,authorization:auth})}
 catch{return fail(401)}
 if(!user?.id||!user.email_confirmed_at)return fail(403);
 const {op,id,view,note,expected}=req.body||{};
 try{
   if(op==='list'){
     if(!['buyer','seller','admin'].includes(view))return fail(400);
     const read=()=>db(auth,'list',{rate,view});
     let r=await read();
     const open=r.rows.filter(x=>x.state==='checkout').slice(-5);
     if(open.length){
       await Promise.allSettled(open.map(async x=>{
         const s=await stripe('checkout/sessions/'+x.sid);
         if(s.status!=='open')await settle(s);
       }));
       r=await read();
     }
     return res.json({rate,accepted:r.accepted,rows:r.rows.filter(o=>view==='buyer'||o.state!=='checkout').map(o=>visible(o,r.clock))});
   }
   if(op==='accept'&&expected===rate)await db(auth,'accept',{rate});
   else if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return fail(400);
   else if(op==='buy')return res.json(await checkout(auth,id,expected));
   else if(['deliver','confirm','dispute','resolve'].includes(op))await db(auth,op,{id,note:typeof note==='string'?note:null});
   else if(['withdraw','refund'].includes(op))await money(auth,user.id,op,id,typeof note==='string'?note:null);
   else if(op==='resume'||op==='cancel'){
     const o=await db(auth,'read',{id});
     if(o.buyer!==user.id||o.state!=='checkout')return fail(403);
     const s=await stripe('checkout/sessions/'+o.sid+(op==='cancel'?'/expire':''),op==='cancel'?{}:undefined);
     if(s.status==='open'&&new URL(s.url).origin==='https://checkout.stripe.com')return res.json({url:s.url});
     await settle(s);
   }else return fail(400);
   return res.json({ok:true});
 }catch(e){
   console.error('market',String(op).slice(0,20),/^HTTP \d+$/.test(e.message)?e.message:'not completed');
   return fail(409);
 }
}
