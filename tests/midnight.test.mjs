import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{eligible} from '../api/midnight.mjs';
const s={id:'cs_live_0123456789abc',mode:'payment',metadata:{product:'midnight-circuit-v1'},amount_total:50,currency:'eur',status:'complete',payment_status:'paid',livemode:true};
test('Midnight rejects other orders, currencies, test and unpaid sessions',()=>{
 for(const patch of [{metadata:{}},{payment_status:'unpaid'},{status:'open'},{amount_total:51},{currency:'usd'},{livemode:false}])assert(!eligible({...s,...patch}));
});
test('Midnight download after server verification',async t=>{
 const old=process.env;t.after(()=>{process.env=old});
 const asset=new URL('../private/midnight.jpg',import.meta.url);
 // Production uses the private file bundled by Vercel. Exercise the same path in a clean checkout.
 try{await fs.access(asset)}catch(error){
  if(error.code!=='ENOENT')throw error;
  const fixture=await fs.readFile(new URL('../hdv18.jpg',import.meta.url));
  const read=t.mock.method(fs,'readFile',async p=>{
   assert.equal(p.href,asset.href);
   return fixture;
  });
  syncBuiltinESMExports();
  t.after(()=>{read.mock.restore();syncBuiltinESMExports()});
  t.diagnostic('Private JPEG absent, using a local test double');
 }
 process.env={...old};
 Object.assign(process.env,{VERCEL_ENV:'production',STRIPE_SECRET_KEY:'rk_live_mock'});
 t.mock.method(globalThis,'fetch',async()=>Response.json(s));
 const res={setHeader(){},end(data){assert.equal(data[0],255);assert.equal(data[1],216);return true}};
 assert(await handler({method:'POST',headers:{'content-type':'application/json'},body:{action:'download',session:s.id}},res));
});
