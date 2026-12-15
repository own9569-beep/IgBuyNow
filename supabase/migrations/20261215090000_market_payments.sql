create table ig_payments.market_terms (
 seller uuid primary key references auth.users, rate integer not null check(rate between 0 and 1000), accepted_at timestamptz not null default now()
);
create table ig_payments.market_orders (
 id uuid primary key, listing uuid not null references public.market_listings, buyer uuid not null references auth.users,
 seller uuid not null references auth.users, destination text not null, title text not null, snapshot jsonb not null,
 total integer not null check(total between 100 and 99999999), commission integer not null check(commission>=0),
 fee integer check(fee>=0), sid text unique not null, charge text unique, transfer text unique, refund text unique,
 state text not null check(state in ('checkout','expired','paid','review','disputed','blocked','sending','sent','refunding','refunded')),
 created_at timestamptz not null default now(), delivered timestamptz, confirmed timestamptz,
 locked_at timestamptz, reason text, resolution text, check(buyer<>seller)
);
create unique index market_one_payment on ig_payments.market_orders(listing) where state<>'expired';
create index market_buyer on ig_payments.market_orders(buyer);
create index market_seller on ig_payments.market_orders(seller);
create table ig_payments.market_events (
 order_id uuid references ig_payments.market_orders, actor uuid, event text not null, at_time timestamptz default now(), note text
);
alter table ig_payments.market_terms enable row level security;
alter table ig_payments.market_orders enable row level security;
alter table ig_payments.market_events enable row level security;
revoke all on ig_payments.market_terms,ig_payments.market_orders,ig_payments.market_events from public,anon,authenticated;

create function ig_payments.protect_listing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from ig_payments.market_orders where listing=old.id and state not in ('expired','refunded'))
 and not (new.status='sold' and old.status='published' and exists(select from ig_payments.market_orders where listing=old.id and state='paid'))
 then raise exception 'Cette annonce est liée à une commande'; end if;
 return new;
end $$;
create trigger protect_paid_listing before update on public.market_listings for each row execute function ig_payments.protect_listing();

create function public.ig_market_money(op text, p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); a public.market_listings; o ig_payments.market_orders; dest text;
 admin_ok boolean; eligible boolean; target uuid; label text; amount integer; memo text:=left(trim(p->>'note'),1000);
begin
 if not exists(select from ig_payments.config where singleton and fingerprint=
 encode(extensions.digest(current_setting('request.headers',true)::jsonb->>'x-order-token','sha256'),'hex'))
 then raise insufficient_privilege; end if;
 if u is null and op not in ('settle','expire') then raise insufficient_privilege; end if;
 admin_ok:=exists(select from public.admin_members where user_id=u);
 if op='accept' then
   if not market_private.visible_seller(u) or not exists(select from ig_payments.seller_connect where seller=u and checked_at is not null) then raise insufficient_privilege; end if;
   insert into ig_payments.market_terms(seller,rate) values(u,(p->>'rate')::int)
    on conflict(seller) do update set rate=excluded.rate,accepted_at=now();
   return 'true';
 end if;
 if op='list' then
   return jsonb_build_object('accepted',exists(select from ig_payments.market_terms where seller=u and rate=(p->>'rate')::integer),
   'rows',coalesce((select jsonb_agg(to_jsonb(x) order by created_at desc) from ig_payments.market_orders x
   where state<>'expired' and case p->>'view' when 'admin' then admin_ok when 'seller' then seller=u else buyer=u end),'[]'),
   'clock',now());
 end if;
 if op in ('offer','reserve') then
   select * into a from public.market_listings where id=(p->>'listing')::uuid for update;
   if a.id is null or a.status<>'published' or a.seller_id=u or a.price is null or a.price<1 or a.price>999999.99 or
    not market_private.visible_seller(a.seller_id) or exists(select from public.account_controls where user_id=u and (banned or purchase_blocked))
    or exists(select from public.market_sales where listing_id=a.id)
   then raise insufficient_privilege; end if;
   select c.account_id into dest from ig_payments.seller_connect c join ig_payments.market_terms t using(seller)
    where c.seller=a.seller_id and c.checked_at is not null and t.rate=(p->>'rate')::integer;
   if dest is null then raise insufficient_privilege; end if;
   amount:=round(a.price*100);
   if op='offer' then
    return jsonb_build_object('title',a.title,'seller',a.seller_id,'destination',dest,'total',amount,'version',a.updated_at,
      'busy',(select sid from ig_payments.market_orders where listing=a.id and state='checkout'));
   end if;
   if (p->>'total')::integer is distinct from amount or p->>'destination' is distinct from dest or
    (p->>'version')::timestamptz is distinct from a.updated_at or
    (select count(*) from ig_payments.market_orders where buyer=u and state='checkout')>=3 then raise insufficient_privilege; end if;
   insert into ig_payments.market_orders(id,listing,buyer,seller,destination,title,snapshot,total,commission,sid,state)
    values((p->>'id')::uuid,a.id,u,a.seller_id,dest,a.title,to_jsonb(a),amount,round(amount::numeric*(p->>'rate')::int/10000),p->>'sid','checkout') returning * into o;
   insert into ig_payments.market_events values(o.id,u,op,now(),null);
   return 'true';
 end if;
 if op in ('settle','expire') then
   select * into o from ig_payments.market_orders where sid=p->>'sid' and id=(p->>'id')::uuid for update;
   if not found then return 'false'; end if;
   if o.state<>'checkout' then return 'true'; end if;
   if op='expire' then o.state:='expired';
   else
    if (p->>'total')::integer is distinct from o.total or p->>'charge' is null then raise insufficient_privilege; end if;
    o.state:='paid'; o.charge:=p->>'charge'; o.fee:=(p->>'fee')::integer;
    target:=o.seller; label:='Paiement reçu · livraison à effectuer';
   end if;
 else
   select * into o from ig_payments.market_orders where id=(p->>'id')::uuid for update;
   if not found or (u not in (o.seller,o.buyer) and not admin_ok) then raise insufficient_privilege; end if;
   admin_ok:=admin_ok and u not in (o.seller,o.buyer);
   eligible:=o.state='review' and o.confirmed is not null and now()>=o.delivered+interval '48 hours';
   if op='read' then return to_jsonb(o);
   elsif op='deliver' and u=o.seller and o.state='paid' then
     o.delivered:=now(); o.state:='review'; target:=o.buyer; label:='Livraison déclarée · vérifiez votre achat';
   elsif op='confirm' and u=o.buyer and o.state='review' and o.confirmed is null then
     o.confirmed:=now(); target:=o.seller; label:='Réception confirmée';
   elsif op='dispute' and u=o.buyer and o.state in ('paid','review') and length(memo)>=10 then
     o.state:='disputed'; o.reason:=memo; target:=o.seller; label:='Litige ouvert · retrait bloqué';
   elsif op='resolve' and admin_ok and o.delivered is not null and length(memo)>=10 and
     (o.state='disputed' or (o.state='review' and o.confirmed is null and o.delivered<now()-interval '48 hours')) then
     o.state:='review'; o.confirmed:=now(); o.resolution:=memo; target:=o.buyer; label:='Décision de modération · vente validée';
   elsif op='block' and o.state in ('paid','review','disputed') then
     o.state:='blocked'; target:=o.seller; label:='Contrôle bancaire · retrait bloqué';
   elsif op='withdraw' and u=o.seller and eligible and market_private.visible_seller(u) and o.fee is not null
     and o.total>o.commission+o.fee and exists(select from ig_payments.seller_connect where seller=u and account_id=o.destination and checked_at is not null) then
     o.state:='sending'; o.locked_at:=now();
   elsif op='refund' and admin_ok and o.state in ('paid','review','disputed') and length(memo)>=10 then
     o.state:='refunding'; o.locked_at:=now(); o.resolution:=memo;
   elsif op='sent' and u=o.seller and o.state='sending' and p->>'ref' like 'tr_%' then
     o.transfer:=p->>'ref'; o.state:='sent'; target:=o.seller; label:='Transfert vers Stripe effectué';
   elsif op='refunded' and admin_ok and o.state='refunding' and p->>'ref' like 're_%' then
     o.refund:=p->>'ref'; o.state:='refunded'; target:=o.buyer; label:='Remboursement confirmé';
   else raise insufficient_privilege; end if;
 end if;
 update ig_payments.market_orders set state=o.state,charge=o.charge,fee=o.fee,confirmed=o.confirmed,
 delivered=o.delivered,reason=o.reason,resolution=o.resolution,locked_at=o.locked_at,transfer=o.transfer,refund=o.refund where id=o.id;
 if op='settle' then update public.market_listings set status='sold' where id=o.listing; end if;
 insert into ig_payments.market_events values(o.id,u,op,now(),memo);
 if target is not null then
   insert into public.site_notifications(user_id,kind,title,body,link) values(target,'order',label,o.title,
     case when target=o.seller then './vendeurs.html#finance' else './messages.html' end);
 end if;
 return to_jsonb(o);
end $$;
revoke all on function public.ig_market_money(text,jsonb) from public;
grant execute on function public.ig_market_money(text,jsonb) to authenticated;

-- No user JWT on a signed Stripe event. Only allow a receipt or expiration.
revoke execute on function public.ig_market_money(text,jsonb) from anon;
create function public.ig_market_receipt(op text,p jsonb) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if op is null or op not in ('settle','expire') then raise insufficient_privilege; end if;
 return public.ig_market_money(op,p)<>'false'::jsonb;
end $$;
revoke all on function public.ig_market_receipt(text,jsonb) from public,authenticated;
grant execute on function public.ig_market_receipt(text,jsonb) to anon;
