import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import webhook,{bankPayload} from '../api/stripe-webhook.mjs';
const evt={id:'evt_123',type:'charge.dispute.created',livemode:true,data:{object:{
 id:'dp_123',object:'dispute',charge:'ch_123',payment_intent:'pi_123',status:'needs_response',livemode:true,evidence:{private:'secret'}
}}};
test('Événements de litige et remboursement, sans justificatif ni données client',()=>{
 for(const ending of ['created','updated','closed','funds_reinstated','funds_withdrawn']){
  const payload=bankPayload({...evt,type:'charge.dispute.'+ending});
  assert.equal(payload.charge,'ch_123');assert.equal(payload.intent,'pi_123');
  assert.ok(!JSON.stringify(payload).includes('secret'));
 }
 assert.equal(bankPayload({...evt,livemode:false}),null);
 assert.equal(bankPayload({...evt,type:'customer.created'}),null);
 assert.throws(()=>bankPayload({...evt,data:{object:{}}}));
 assert.equal(bankPayload({...evt,type:'charge.refunded',data:{object:{object:'charge',id:'ch_123',livemode:true,refunded:false}}}).status,'partial');
});
test('Webhook signé, refus des contrefaçons, répétition et nouvelle tentative après panne',async t=>{
 const old=process.env;t.after(()=>{process.env=old});process.env={VERCEL_ENV:'production',STRIPE_ORDER_TOKEN:'mock'};
 let writes=0,broken=false;
 t.mock.method(global,'fetch',async(url,opt)=>{
   const send=v=>({ok:true,json:async()=>v});
   assert.equal(opt.headers['x-order-token'],'mock');
   if(url.endsWith('/rpc/ig_payment'))return send('whsec_test');
   assert.ok(url.endsWith('/rpc/ig_bank_event'));
   assert.deepEqual(JSON.parse(opt.body),{p:bankPayload(evt)});writes++;return send(!broken);
 });
 async function run(body,key='whsec_test'){
  const time=Math.floor(Date.now()/1000),mac=createHmac('sha256',key).update(time+'.'+body).digest('hex');
  const req=Object.assign([Buffer.from(body)],{method:'POST',headers:{'stripe-signature':'t='+time+',v1='+mac}});
  return webhook(req,{status(code){return {end:()=>code}}});
 }
 const raw=JSON.stringify(evt);
 assert.equal(await run(raw,'bad'),400);assert.equal(await run('{'),400);assert.equal(writes,0);
 assert.equal(await run(raw),204);assert.equal(writes,1);
 broken=true;assert.equal(await run(raw),500);
 broken=false;assert.equal(await run(raw),204);
});
