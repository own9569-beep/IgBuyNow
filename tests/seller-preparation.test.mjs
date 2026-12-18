import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,readCents,products,evidence,registerInterest} from '../js/seller-preparation.mjs';
import {split,rate as demoRate} from '../js/seller-balance-model.js';
import {rate} from '../lib/market-payments.mjs';
import handler from '../api/seller-connect.mjs';
test('Estimation au centime, commission de la démo et du marché alignées',()=>{
 assert.equal(demoRate,rate);
 assert.equal(estimate('100,00','2.0').net,9150);
 assert.equal(estimate('1','0').commission,7);
 assert.equal(estimate('20','0,44').net,1826);
 for(let n=100;n<20001;n++)assert.equal(estimate((n/100).toFixed(2),'0').commission,split(n).commission);
 for(const x of ['1e4','-1','1,123','',null,'1 000','0.004'])assert.equal(readCents(x),null);
 assert.equal(estimate('0,99','0'),null);
});
test('Préinscription privée sans écriture sur les comptes vendeurs, paiements et annonces',async()=>{
 const rows=[];
 const db={from(table){
  assert.equal(table,'support_tickets');
  const filter={};
  return {select(){return this},eq(k,v){filter[k]=v;return this},in(k,states){filter[k]=states;return this},
   limit(){return {data:rows.filter(r=>r.user_id===filter.user_id&&r.subject===filter.subject&&filter.status.includes(r.status))}},
   insert(ticket){rows.push({...ticket,status:'new'});return {error:null}}};
 }};
 const send=()=>registerInterest(db,'u1',products[1],evidence[2]);
 assert.equal(await send(),true);
 assert.equal(await send(),false);
 rows[0].status='in_progress';assert.equal(await send(),false);
 assert.equal(rows.length,1);assert.equal(rows[0].user_id,'u1');
 assert.ok(rows[0].message.includes(evidence[2]));
 assert.equal(await registerInterest(db,'u2',products[0],evidence[0]),true);
 await assert.rejects(registerInterest(db,'u3','texte libre',evidence[0]));
 await assert.rejects(registerInterest(db,null,products[1],evidence[1]));
 assert.equal(rows.length,2);
});
test('Une erreur de lecture empêche l’envoi en double',async()=>{
 const db={from(){return {select(){return this},eq(){return this},in(){return this},limit(){return {error:Error('read')}}}}};
 await assert.rejects(registerInterest(db,'u1',products[0],evidence[0]),/read/);
});
test('Accès Identity vérifié sans créer de session et sans consulter les dossiers existants',async t=>{
 const old=process.env;t.after(()=>{process.env=old});
 process.env={VERCEL_ENV:'production',STRIPE_SECRET_KEY:'rk_live_mock',STRIPE_ORDER_TOKEN:'mock'};
 let code=403,reads=0;
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'demo',email_confirmed_at:'yes'});
  if(url.endsWith('/rpc/ig_seller_connect')){
   assert.deepEqual(JSON.parse(opts.body),{op:'read',value:null});return Response.json(null);
  }
  const u=new URL(url);
  assert.equal(u.pathname,'/v1/identity/verification_sessions');
  assert.equal(u.searchParams.get('created[lt]'),'1');
  assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);
  reads++;return Response.json({data:[]},{status:code});
 });
 const run=()=>handler({method:'POST',headers:{authorization:'Bearer demo'},body:{start:false}},
  {setHeader(){},status(s){this.s=s;return this},json(body){return {status:this.s||200,body}}});
 assert.deepEqual(await run(),{status:503,body:{error:true,code:'identity_access'}});
 code=200;assert.deepEqual(await run(),{status:200,body:{step:'identity'}});
 assert.equal(reads,2);
});
