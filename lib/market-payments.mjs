import config from '../config/auth.json' with {type:'json'};
export const rate=650;
export const base='https://ig-buy-now.vercel.app';
export const hold=48*3600000;
export async function request(url,headers,body){
 const r=await fetch(url,{headers,method:body?'POST':'GET',body,redirect:'error',signal:AbortSignal.timeout(8500)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json();
}
export function db(auth,op,p){
 const token=process.env.STRIPE_ORDER_TOKEN;
 if(!token)throw Error('configuration');
 return request(config.supabaseUrl+'/rest/v1/rpc/'+(auth?'ig_market_money':'ig_market_receipt'),{apikey:config.supabaseAnonKey,
   ...(auth?{authorization:auth}:{}),'Content-Type':'application/json','x-order-token':token},JSON.stringify({op,p}));
}
export function stripe(path,fields,key){
 const secret=process.env.STRIPE_SECRET_KEY?.trim();
 if(process.env.VERCEL_ENV!=='production'||!/^([sr]k)_live_/.test(secret||''))throw Error('configuration');
 return request('https://api.stripe.com/v1/'+path,{authorization:'Bearer '+secret,
   ...(key?{'Idempotency-Key':key}:{})},fields&&new URLSearchParams(fields));
}
export function checkCharge(c,total){
 if(!c.livemode||!c.paid||!c.captured||c.status!=='succeeded'||c.currency!=='eur'||c.amount!==total||
    c.amount_captured!==total||c.payment_method_details?.type!=='card')throw Error('invalid charge');
}
export async function settle(s){
 if(!s.livemode||s.metadata?.store!=='ig-market'||s.metadata.order!==s.client_reference_id||s.mode!=='payment')throw Error('invalid session');
 const p={sid:s.id,id:s.client_reference_id};
 if(s.status==='expired')return db(null,'expire',p);
 if(s.status!=='complete'||s.payment_status!=='paid'||s.currency!=='eur')throw Error('pending');
 const pi=await stripe('payment_intents/'+s.payment_intent+'?expand[]=latest_charge.balance_transaction');
 const c=pi.latest_charge;
 checkCharge(c,s.amount_total);
 if(pi.metadata?.order!==p.id||pi.status!=='succeeded'||pi.amount_received!==s.amount_total||
   c.balance_transaction?.currency!=='eur'||!Number.isInteger(c.balance_transaction.fee))throw Error('pending');
 if(!await db(null,'settle',{...p,total:s.amount_total,charge:c.id,fee:c.balance_transaction.fee}))throw Error('unknown');
}
export function visible(o,clock){
 const {id,title,total,commission,fee,state,created_at,delivered,confirmed,reason,resolution}=o;
 const release=delivered?Date.parse(delivered)+hold:null;
 return {id,title,total,commission,fee,state,created_at,release,confirmed,reason,resolution,
   net:fee===null?null:total-commission-fee,
   ready:state==='review'&&!!confirmed&&!!release&&Date.parse(clock)>=release&&fee!==null&&total>fee+commission};
}
