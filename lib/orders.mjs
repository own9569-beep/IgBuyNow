import config from '../config/auth.json' with {type:'json'};

export async function transition(session,action){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const response=await fetch(config.supabaseUrl+'/rest/v1/rpc/stripe_transition',{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({sid:session.id,item:session.client_reference_id,total:session.amount_total,
   action,email:session.customer_details?.email ?? null,intent:session.payment_intent ?? null})
 });
 if(!response.ok)throw Error('Database unavailable');
 return await response.json()===true;
}

export function confirmed(session,id){
 return session.livemode===true && session.metadata?.store==='igbuynow' &&
  session.client_reference_id===id && session.currency==='eur' &&
  session.status==='complete' && session.payment_status==='paid';
}
