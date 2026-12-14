import test from 'node:test';
import assert from 'node:assert/strict';
import checkout from '../api/checkout.mjs';
import {amount} from '../js/stripe-price.mjs';

const id='11111111-1111-1111-1111-111111111111';
const item={id,title:'Test',price:'22.99',active:true,sold:false,supply_mode:'stock'};
test('Only available fixed prices',()=>{
 assert.equal(amount(item),2299);
 for(const change of [{sold:true},{active:false},{price:null},{price_min:5},{price:'1.234'},{discount_percent:15},{supply_mode:'on_request'}])
  assert.equal(amount({...item,...change}),null);
});
test('Checkout uses server amount and verifies Stripe return',async t=>{
 Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_URL:'example.com',STRIPE_TEST_SECRET_KEY:'sk_test_mock',STRIPE_TEST_CONNECTED_ACCOUNT_ID:'acct_mock'});
 const call=async body=>{
  const res={code:200,setHeader(){},status(code){this.code=code;return this},json(value){this.value=value}};
  await checkout({method:'POST',headers:{'content-type':'application/json'},body:{id,...body}},res);
  return res;
 };
 const url='https://checkout.stripe.com/test';
 let paid=false;
 t.mock.method(globalThis,'fetch',async (path,options)=>{
  if(path instanceof URL)return Response.json([item]);
  if(options.method==='POST'){
   assert.equal(options.body.get('line_items[0][price_data][unit_amount]'),'2299');
   return Response.json({livemode:false,url});
  }
  return Response.json({livemode:false,status:'complete',payment_status:paid?'paid':'unpaid',client_reference_id:id,currency:'eur'});
 });
 assert.equal((await call({cents:1})).code,409);
 assert.equal((await call({cents:2299})).value.url,url);
 const session='cs_test_abc';
 assert.equal((await call({session})).value.paid,false);
 paid=true;
 assert.equal((await call({session})).value.paid,true);
 process.env.VERCEL_ENV='production';
 assert.equal((await call({cents:2299})).code,503);
});

import {valid} from '../api/stripe-webhook.mjs';
import {createHmac} from 'node:crypto';
test('Webhook signature covers exact body and timestamp',()=>{
 const now=Math.floor(Date.now()/1000);
 const sign=t=>'t='+t+',v1='+createHmac('sha256','mock').update(t+'.{}').digest('hex');
 assert(valid('{}',sign(now),'mock'));
 assert(!valid('{ }',sign(now),'mock'));
 assert(!valid('{}',sign(now-400),'mock'));
});
test('Production reserves before redirect and rejects conflicting reservations',async t=>{
 Object.assign(process.env,{VERCEL_ENV:'production',STRIPE_SECRET_KEY:'rk_live_mock',STRIPE_WEBHOOK_SECRET:'whsec_mock',STRIPE_ORDER_TOKEN:'mock'});
 let reserved=false;
 t.mock.method(globalThis,'fetch',async (path,options)=>{
  if(path instanceof URL)return Response.json([item]);
  if(path.endsWith('/account'))return Response.json({charges_enabled:true,payouts_enabled:true,capabilities:{card_payments:'active'}});
  if(path.endsWith('/ig_payment')){
   assert.equal(JSON.parse(options.body).payload.action,'reserve');
   const ok=!reserved;
   reserved=true;
   return Response.json(ok);
  }
  if(path.endsWith('/expire'))return Response.json({});
  assert.equal(options.headers['Stripe-Account'],undefined);
  return Response.json({id:'cs_live_fake',currency:'eur',amount_total:2299,client_reference_id:id,livemode:true,url:'https://checkout.stripe.com/test'});
 });
 const req={method:'POST',headers:{'content-type':'application/json'},body:{id,cents:2299}};
 const res={setHeader(){},status(code){this.code=code;return this},json(value){return value}};
 assert((await checkout(req,res)).url && reserved);
 await checkout(req,res);
 assert.equal(res.code,409);
});
