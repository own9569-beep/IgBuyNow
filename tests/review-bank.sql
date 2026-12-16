-- Transactional smoke test, run with ROLLBACK and synthetic records only.
do $test$
declare adm uuid; lid uuid; rec jsonb;
begin
 if to_regclass('pg_temp.test_secret') is null then raise exception 'Generate the isolated test with node tests/review-bank.mjs'; end if;
 select user_id into adm from public.admin_members limit 1;
 if adm is null then raise exception 'missing admin'; end if;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform public.ig_publish_reviewed('catalog',gen_random_uuid(),'test reference','{}');
  raise exception 'anonymous approval';
 exception when insufficient_privilege then null; end;
 begin
  perform public.ig_bank_event('{}');
  raise exception 'invalid token accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',adm::text,true);
 insert into public.listings(game,title,description,active,sold,price)
 values('Test','Test private draft','Transaction rolled back. No public visibility.',false,false,10)
 returning id,to_jsonb(listings) into lid,rec;
 begin
  update public.listings set active=true where id=lid;
  raise exception 'unreviewed listing';
 exception when raise_exception then if sqlerrm not like 'Enregistrez%' then raise; end if; end;
 begin
  perform public.ig_publish_reviewed('catalog',lid,'test reference','{}');
  raise exception 'stale approval';
 exception when raise_exception then if sqlerrm not like 'Brouillon modifié%' then raise; end if; end;
 perform public.ig_publish_reviewed('catalog',lid,'Test review reference',rec);
 if not exists(select from public.listings where id=lid and active) then raise exception 'review failed'; end if;
 if not exists(select from ig_payments.publication_reviews where listing=lid and reviewer=adm) then raise exception 'audit missing'; end if;
 update public.listings set active=false where id=lid;
end $test$;
-- In a rollback-only copy of the migration, substitute pg_temp.test_secret for
-- ig_payments.config and use isolated copies of both order and notification tables.
do $test$
declare ord uuid; buyer uuid:=gen_random_uuid(); seller uuid:=gen_random_uuid(); charged text; ev jsonb; mode text; j jsonb;
begin
 insert into pg_temp.test_secret values(true,encode(extensions.digest('synthetic','sha256'),'hex'));
 perform set_config('request.headers','{"x-order-token":"synthetic"}',true);
 foreach mode in array array['paid','review','disputed','sent','checkout','refunding'] loop
  ord:=gen_random_uuid(); charged:='ch_'||mode;
  insert into ig_payments.market_orders(id,listing,buyer,seller,destination,title,snapshot,total,commission,fee,charge,sid,state)
  values(ord,gen_random_uuid(),buyer,seller,'acct_test','Simulated','{}',2000,130,55,
          case when mode<>'checkout' then charged end,'cs_'||mode,mode);
  ev:=jsonb_build_object('event','evt_'||mode,'charge',charged,'kind','charge.dispute.created','dispute','dp_simulated','status','needs_response');
  perform public.ig_bank_event(ev); perform public.ig_bank_event(ev);
  if (select count(*) from ig_payments.bank_events where charge_id=charged)<>1 then raise exception 'duplicate event'; end if;
  if mode='checkout' then
    perform public.ig_market_money('settle',jsonb_build_object('sid','cs_'||mode,'id',ord,'total',2000,'fee',55,'charge',charged));
  end if;
  select to_jsonb(x) into j from ig_payments.market_orders x where id=ord;
  if j->>'state' is distinct from (case when mode in ('sent','refunding') then mode else 'blocked' end) then raise exception 'incorrect hold %',mode; end if;
  if mode='review' then
    begin
     update ig_payments.market_orders set state='sending' where id=ord;
     raise exception 'unsafe release';
    exception when raise_exception then if sqlerrm not like 'Contrôle bancaire%' then raise; end if; end;
  end if;
 end loop;
end $test$;
