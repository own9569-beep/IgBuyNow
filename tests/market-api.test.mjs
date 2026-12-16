import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/market-payments.mjs';
import {visible,settle} from '../lib/market-payments.mjs';
const id='23456789-1234-4321-8888-012345678901',now=Date.now();
const o={id,seller:'seller',buyer:'buyer',total:10000,commission:650,fee:200,charge:'ch_one',destination:'acct_one',state:'review',confirmed:true,delivered:new Date(now-48*3600000).toISOString()};
test('48 heures complètes et confirmation',()=>{
 const clock=new Date(now).toISOString();
 assert.equal(visible(o,clock).ready,true);
 assert.equal(visible(o,new Date(now-1).toISOString()).ready,false);
 assert.equal(visible({...o,confirmed:null},clock).ready,false);
 assert.equal(visible({...o,state:'disputed'},clock).ready,false);
 assert.equal(visible(o,clock).net,9150);
});
test('Stripe simulé, paiement, blocage et transfert',async t=>{
 const env=process.env;t.after(()=>{process.env=env});
 process.env={VERCEL_ENV:'production',STRIPE_SECRET_KEY:'sk_live_mock',STRIPE_ORDER_TOKEN:'mock'};
 let uid='seller',transfers=0,settled=0,bank=false;
 const charge={livemode:true,id:o.charge,metadata:{order:id},paid:true,captured:true,status:'succeeded',currency:'eur',amount:10000,amount_captured:10000,payment_method_details:{type:'card'},amount_refunded:0,balance_transaction:{currency:'eur',fee:200}};
 const session={id:'cs_one',livemode:true,status:'complete',payment_status:'paid',currency:'eur',mode:'payment',metadata:{order:id,store:'ig-market'},client_reference_id:id,amount_total:10000,payment_intent:'pi_one'};
 t.mock.method(global,'fetch',async(url,opts)=>{
  const send=data=>({ok:true,json:async()=>data});
  if(url.endsWith('/auth/v1/user'))return send({id:uid,email_confirmed_at:'yes'});
  if(url.includes('rpc/ig_market_')){
   const {op,p}=JSON.parse(opts.body);
   if(op==='settle'){assert.equal(p.fee,200);settled++;return send(true)}
   if(op==='withdraw'){o.state='sending';o.locked_at=new Date().toISOString()}
   if(op==='sent')o.state='sent';
   if(op==='block')o.state='blocked';
   return send({...o});
  }
  if(url.includes('/payment_intents/'))return send({latest_charge:charge,status:'succeeded',amount_received:10000,metadata:{order:id}});
  if(url.includes('/charges/'))return send({...charge,disputed:bank});
  if(url.includes('/accounts/'))return send({id:o.destination,metadata:{seller:uid},country:'FR',business_type:'individual',payouts_enabled:true,details_submitted:true,capabilities:{transfers:'active'},external_accounts:{data:[{object:'bank_account',default_for_currency:true,currency:'eur'}]},settings:{payouts:{schedule:{interval:'daily'}}}});
  if(url.endsWith('/transfers')){
   assert.equal(opts.body.get('amount'),'9150');assert.equal(opts.body.get('destination'),o.destination);
   assert.equal(opts.headers['Idempotency-Key'],'withdraw-'+id);transfers++;
   return send({livemode:true,id:'tr_one',amount:9150,destination:o.destination,currency:'eur',source_transaction:o.charge});
  }
  throw Error('unexpected');
 });
 const run=()=>handler({method:'POST',headers:{authorization:'Bearer test'},body:{op:'withdraw',id,amount:77777,destination:'acct_other'}},{setHeader(){},status(s){this.s=s;return this},json(){return this.s||200}});
 await assert.rejects(settle({...session,amount_total:1}));
 await settle(session);assert.equal(settled,1);
 uid='buyer';assert.equal(await run(),409);
 uid='seller';bank=true;assert.equal(await run(),409);assert.equal(o.state,'blocked');
 o.state='review';bank=false;assert.equal(await run(),200);assert.equal(o.state,'sent');
 assert.equal(await run(),409);assert.equal(transfers,1);
});
test('Remboursement simulé : acheteur refusé, modérateur autorisé, montant serveur, aucune double émission',async t=>{
 const env=process.env;t.after(()=>{process.env=env});
 process.env={VERCEL_ENV:'production',STRIPE_SECRET_KEY:'rk_live_mock',STRIPE_ORDER_TOKEN:'mock'};
 let uid='buyer',calls=0;
 const order={...o,state:'disputed'};
 t.mock.method(global,'fetch',async(url,opts)=>{
  const send=data=>({ok:true,json:async()=>data});
  if(url.endsWith('/auth/v1/user'))return send({id:uid,email_confirmed_at:'yes'});
  if(url.includes('rpc/ig_market_')){
   const {op,p}=JSON.parse(opts.body);
   if(op==='refund'){order.state='refunding';order.locked_at=new Date().toISOString()}
   if(op==='refunded'){assert.equal(p.ref,'re_one');order.state='refunded'}
   return send({...order});
  }
  if(url.includes('/charges/'))return send({livemode:true,id:order.charge,metadata:{order:id},paid:true,captured:true,status:'succeeded',currency:'eur',amount:10000,amount_captured:10000,payment_method_details:{type:'card'},amount_refunded:0});
  if(url.endsWith('/refunds')){
   assert.equal(opts.body.get('amount'),'10000');assert.equal(opts.headers['Idempotency-Key'],'refund-'+id);calls++;
   return send({id:'re_one',charge:order.charge,amount:10000,status:'succeeded',currency:'eur'});
  }
  throw Error('unexpected');
 });
 const run=()=>handler({method:'POST',headers:{authorization:'Bearer test'},body:{op:'refund',id,amount:999999,note:'Test de remboursement'}},{setHeader(){},status(s){this.s=s;return this},json(){return this.s||200}});
 assert.equal(await run(),409);assert.equal(calls,0);
 uid='admin';assert.equal(await run(),200);assert.equal(order.state,'refunded');
 assert.equal(await run(),409);assert.equal(calls,1);
});
