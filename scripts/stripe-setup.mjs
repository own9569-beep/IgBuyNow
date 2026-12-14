import {payment} from '../lib/orders.mjs';

const key=process.env.STRIPE_SECRET_KEY?.trim();
if(!key?.startsWith('sk_live_'))throw Error('Stripe: '+(!key?'missing':key.startsWith('pk_')?'publishable key':key.startsWith('sk_test_')?'test secret':key.startsWith('rk_live_')?'restricted key':'invalid format'));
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
if(!endpoint && !secret && !list.has_more){
 const body=new URLSearchParams({url,description:'IG Buy Now - Checkout'});
 for(const event of events)body.append('enabled_events[]',event);
 endpoint=await stripe('webhook_endpoints',body);
 if(!endpoint.livemode || !endpoint.secret || !await payment('setup',{secret:endpoint.secret}))throw Error('Webhook setup failed');
}
if(!endpoint?.livemode || endpoint.status!=='enabled'|| !events.every(e=>endpoint.enabled_events.includes(e)) ||
 !(await payment('signing'))?.startsWith('whsec_'))throw Error('Check webhook configuration');
console.log('Stripe live webhook ready');
