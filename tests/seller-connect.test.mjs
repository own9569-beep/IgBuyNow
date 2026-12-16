import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{eligible} from '../api/seller-connect.mjs';
const a={id:'acct_1',metadata:{seller:'one'},country:'FR',business_type:'individual',details_submitted:true,payouts_enabled:true,capabilities:{transfers:'active'},external_accounts:{data:[{object:'bank_account',default_for_currency:true,currency:'eur'}]}};
test('Conditions de validation',()=>{
 assert.ok(eligible(a,'one'));
 for(const change of [{requirements:{pending_verification:["document"]}},{requirements:{past_due:["name"]}},{metadata:{}},{payouts_enabled:false},{capabilities:{}},{external_accounts:null},{details_submitted:false},{requirements:{currently_due:['individual']}}])assert.ok(!eligible({...a,...change},'one'));
});
test('Contrôle serveur et parcours Stripe simulé',async t=>{
 const env=process.env;
 t.after(()=>{process.env=env});
 process.env={...env,VERCEL_ENV:'production',STRIPE_SECRET_KEY:'sk_live_mock',STRIPE_ORDER_TOKEN:'mock'};
 let row=null;
 const doc={id:'vs_a',metadata:a.metadata,livemode:true,status:'requires_input',url:'https://verify.stripe.com/mock'};
 t.mock.method(global,'fetch',async(url,opts)=>{
   const response=data=>({ok:true,json:async()=>data});
   if(url.endsWith('/auth/v1/user'))return response({id:'one',email:'seller@example.org',email_confirmed_at:'yes'});
   if(url.endsWith('/rpc/ig_seller_connect')){
    assert.equal(opts.headers.authorization,'Bearer mock');
    const {op,value,uid}=JSON.parse(opts.body);
    assert.equal(uid,undefined);
    if(op==='document')row={document_id:value};
    if(op==='account')row.account_id=value;
    if(op==='ready')row.accepted=true;
    return response(row);
   }
   if(url.includes('expand[]'))return response({...doc,verified_outputs:{first_name:'A',last_name:'B'}});
   if(url.includes('verification_sessions'))return response(doc);
   if(url.endsWith('account_links'))assert.equal(opts.body.get('collection_options[fields]'),'currently_due');
   if(url.endsWith('/accounts'))assert.equal(opts.body.get('email'),'seller@example.org');
   if(url.endsWith('account_links'))return response({url:'https://connect.stripe.com/mock'});
   if(url.includes('/accounts'))return response(a);
   throw Error('unexpected');
 });
 const run=(start=false,authorization='Bearer mock')=>handler({method:'POST',headers:{authorization},body:{start}},{
  setHeader(){},status(s){this.s=s;return this},json(body){return this.s||body.step||body.url}
 });
 assert.equal(await run(false,''),401);
 assert.equal(await run(),'identity');
 assert.equal(await run(true),doc.url);
 doc.status='processing';assert.equal(await run(),'review');
 doc.status='verified';assert.equal(await run(),'bank');
 a.payouts_enabled=false;assert.equal(await run(true),'https://connect.stripe.com/mock');
 assert.ok(!row.accepted);
 a.payouts_enabled=true;assert.equal(await run(),'ready');
 assert.ok(row.accepted);
 doc.metadata={seller:'other'};assert.equal(await run(),403);
});
test('Refus Stripe Identity à la création, sans exposer la réponse Stripe ni valider le profil',async t=>{
 const env=process.env;
 t.after(()=>{process.env=env});
 process.env={VERCEL_ENV:'production',STRIPE_SECRET_KEY:'rk_live_mock',STRIPE_ORDER_TOKEN:'mock'};
 const writes=[];
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(url.endsWith('/auth/v1/user'))return {ok:true,json:async()=>({id:'demo',email_confirmed_at:'yes'})};
  if(url.endsWith('/rpc/ig_seller_connect')){
   writes.push(JSON.parse(opts.body).op);return {ok:true,json:async()=>null};
  }
  assert.ok(url.endsWith('/identity/verification_sessions'));
  return {ok:false,status:403,json:async()=>({error:{message:'confidential'}})};
 });
 const r=await handler({method:'POST',headers:{authorization:'Bearer demo'},body:{start:true}},
  {setHeader(){},status(s){this.s=s;return this},json(body){return {status:this.s,body}}});
 assert.deepEqual(r,{status:503,body:{error:true,code:'identity_access'}});
 assert.deepEqual(writes,['read']);
});
