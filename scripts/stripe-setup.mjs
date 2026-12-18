import {payment} from '../lib/orders.mjs';

const key=process.env.STRIPE_SECRET_KEY?.trim();
if(!/^[sr]k_live_.+/.test(key))throw Error('Stripe: '+(!key?'missing':key.startsWith('pk_')?'publishable key':key.startsWith('sk_test_')?'test secret':'invalid format'));
const url='https://ig-buy-now.vercel.app/api/stripe-webhook';
const events=['checkout.session.completed','checkout.session.expired'];
async function stripe(path,body){
 const headers={Authorization:'Bearer '+key};
 if(body)headers['Idempotency-Key']='igbuynow-webhook-v1';
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:body?'POST':'GET',headers,body,redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Stripe '+path+' HTTP '+r.status);
 return r.json();
}
const account=await stripe('account');
console.log('Stripe charges='+account.charges_enabled+' payouts='+account.payouts_enabled+' cards='+account.capabilities?.card_payments);
const secret=await payment('signing');
const list=await stripe('webhook_endpoints?limit=100');
let endpoint=list.data.find(e=>e.url===url);
if(!endpoint && !secret && !list.has_more && process.env.IG_SETUP_WEBHOOK==='1'){
 const body=new URLSearchParams({url,description:'IG Buy Now - Checkout'});
 for(const event of events)body.append('enabled_events[]',event);
 endpoint=await stripe('webhook_endpoints',body);
 if(!endpoint.livemode || !endpoint.secret || !await payment('setup',{secret:endpoint.secret}))throw Error('Webhook setup failed');
}
if(!endpoint?.livemode || endpoint.status!=='enabled'|| !events.every(e=>endpoint.enabled_events.includes(e)) ||
 !(await payment('signing'))?.startsWith('whsec_'))throw Error('Check webhook configuration');
console.log('Stripe live webhook ready');

// A functioning Checkout account does not guarantee Identity or Connect access.
for (const [service,path] of [['Identity','identity/verification_sessions'],['Connect','accounts']]) {
 try {
  const response=await fetch('https://api.stripe.com/v1/'+path+'?created%5Blt%5D=1&limit=1',{
   headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(6000)
  });
  let reason='unknown';
  if(response.ok){await response.body?.cancel();reason='readable'}
  else {
   const {error}=await response.json();
   const msg=error?.message||'';
   if(/restricted key|permissions? for|key provided|does not have.*permission/i.test(msg))reason='key_permissions';
   else if(/sign up|activate|onboard|dashboard|enable|not.*access|apply for/i.test(msg))reason='product_setup';
   else if(/^[a-z_]{2,55}$/.test(error?.code||''))reason=error.code;
  }
  console.log('Seller check',service,response.status,reason,key.startsWith('rk_')?'restricted':'standard');
 } catch {console.warn('Seller check',service,'unavailable')}
}
