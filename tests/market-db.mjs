import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const pg=new PGlite(),seller=randomUUID(),buyer=randomUUID(),admin=randomUUID();
const run=s=>pg.exec(s);
await run(`
create schema ig_payments;create schema auth;create schema extensions;create schema market_private;
create role anon;create role authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
create function extensions.digest(text,text) returns bytea language sql as $$select $1::bytea$$;
create function market_private.visible_seller(uuid) returns boolean language sql as $$select true$$;
create table ig_payments.config(singleton boolean,fingerprint text);
insert into ig_payments.config values(true,'61');
create table ig_payments.seller_connect(seller uuid,account_id text,checked_at timestamptz);
create table admin_members(user_id uuid);
create table market_listings(id uuid primary key,seller_id uuid,price numeric,status text,title text,updated_at timestamptz default now());
create table account_controls(user_id uuid,banned boolean,purchase_blocked boolean);
create table market_sales(listing_id uuid);
create table site_notifications(user_id uuid,kind text,title text,body text,link text);
insert into auth.users values('${seller}'),('${buyer}'),('${admin}');
insert into admin_members values('${admin}');
insert into ig_payments.seller_connect values('${seller}','acct_one',now());
`);
await run(readFileSync('supabase/migrations/20261215090000_market_payments.sql','utf8'));
async function call(uid,op,p={}){
 await run("set app.uid='"+uid+"'");
 return (await pg.query('select public.'+(uid?'ig_market_money':'ig_market_receipt')+'($1,$2) as r',[op,JSON.stringify(p)])).rows[0].r;
}
await assert.rejects(call(seller,'accept',{rate:650}));
await run(`set request.headers='{"x-order-token":"a"}'`);
await assert.rejects(call('','withdraw',{}));
await call(seller,'accept',{rate:650});
for(const mode of ['sent','refund','expire','resolve']){
 const listing=randomUUID(),id=randomUUID(),sid='cs_'+id;
 await run("insert into market_listings values('"+listing+"','"+seller+"',100,'published','TEST')");
 const q={listing,rate:650}, offer=await call(buyer,'offer',q);
 const reserve={...q,...offer,id,sid};
 await assert.rejects(call(buyer,'reserve',{...reserve,total:1}));
 await call(buyer,'reserve',reserve);
 await assert.rejects(call(buyer,'reserve',{...reserve,id:randomUUID(),sid:'cs_two'}));
 await assert.rejects(run("update market_listings set price=1 where id='"+listing+"'"));
 if(mode==='expire'){await call('','expire',{id,sid});continue}
 const payment={sid,id,charge:'ch_'+id,total:10000,fee:200};
 await assert.rejects(call('','settle',{...payment,total:1}));
 await call('','settle',payment);await call('','settle',payment);
 const row=await call(seller,'read',{id});
 assert.equal(row.total-row.commission-row.fee,9150);
 await assert.rejects(call(buyer,'deliver',{id}));
 await call(seller,'deliver',{id});
 await assert.rejects(call(seller,'confirm',{id}));
 if(mode!=='resolve')await call(buyer,'confirm',{id});
 await assert.rejects(call(seller,'withdraw',{id}));
 await run("update ig_payments.market_orders set delivered=now()-interval '49 hours' where id='"+id+"'");
 const note='Justificatifs contrôlés';
 if(mode==='refund'){
  await call(buyer,'dispute',{id,note});
  await assert.rejects(call(seller,'withdraw',{id}));
  await assert.rejects(call(seller,'resolve',{id,note}));
  await call(admin,'refund',{id,note});await call(admin,'refunded',{id,ref:'re_one'});
  await assert.rejects(call(seller,'withdraw',{id}));
 }else{
  if(mode==='resolve'){
   await assert.rejects(call(seller,'withdraw',{id}));
   await call(admin,'resolve',{id,note});
  }
  await assert.rejects(call(buyer,'withdraw',{id}));
  await call(seller,'withdraw',{id});await assert.rejects(call(seller,'withdraw',{id}));
  await call(seller,'sent',{id,ref:'tr_'+id});
  await assert.rejects(call(admin,'refund',{id,note}));
 }
 console.log(mode,'ok');
}
assert.equal((await call(buyer,'list',{view:'buyer',rate:650})).rows.length,3);
await pg.close();
