import config from '../config/auth.json' with {type:'json'};

export async function payment(operation,payload={}){
 const token=process.env.STRIPE_ORDER_TOKEN;
 if(!token) throw Error('Order token missing');
 const bank=operation==='bank_event';
 const response=await fetch(config.supabaseUrl+'/rest/v1/rpc/'+(bank?'ig_bank_event':'ig_payment'),{
  method:'POST',headers:{apikey:config.supabaseAnonKey,'x-order-token':token,'Content-Type':'application/json'},
  body:JSON.stringify(bank?{p:payload}:{operation,payload}),redirect:'error',signal:AbortSignal.timeout(8000)
 });
 if(!response.ok)throw Error('Payment storage HTTP '+response.status);
 return response.json();
}
export async function transition(session,action){
 return await payment('order',{sid:session.id,item:session.client_reference_id,total:session.amount_total,
   action,email:session.customer_details?.email ?? null,intent:session.payment_intent ?? null})===true;
}
export function confirmed(session,id){
 return session.livemode===true && session.metadata?.store==='igbuynow' &&
  session.client_reference_id===id && session.currency==='eur' &&
  session.status==='complete' && session.payment_status==='paid';
}
