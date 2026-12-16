-- Only a private reference is retained. Never put licence documents in public listing photos.
create table ig_payments.publication_reviews (
 id bigint generated always as identity primary key,
 source text not null check(source in ('catalog','market')),
 listing uuid not null, reviewer uuid not null, reference text not null,
 reviewed_at timestamptz not null default now(), title text not null, version_hash text not null
);
alter table ig_payments.publication_reviews enable row level security;
revoke all on ig_payments.publication_reviews from public, anon, authenticated;

create function ig_payments.guard_publication() returns trigger
 language plpgsql security definer set search_path='' as $$
declare src text;
begin
 if tg_table_name='listings' then
   if not new.active then return new; end if;
   if tg_op='UPDATE' and old.active and (to_jsonb(new)-'sold'-'availability_verified_at')=(to_jsonb(old)-'sold'-'availability_verified_at')
      and (new.sold or not old.sold) then return new; end if;
   src:='catalog';
 else
   if new.status<>'published' then return new; end if;
   src:='market';
 end if;
 if tg_op='INSERT' or auth.uid() is null or not market_private.is_admin()
    or current_setting('ig.review_target',true) is distinct from src||':'||new.id::text
 then raise exception 'Enregistrez un brouillon puis validez les droits de distribution.'; end if;
 return new;
end $$;
create trigger require_publication_review before insert or update on public.listings
 for each row execute function ig_payments.guard_publication();
create trigger require_publication_review before insert or update on public.market_listings
 for each row execute function ig_payments.guard_publication();

create function public.ig_publish_reviewed(source_kind text, item_id uuid, proof_reference text, expected jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare record_json jsonb; m public.market_listings; c public.listings; ref text:=btrim(proof_reference);
begin
 if auth.uid() is null or not market_private.is_admin() or not market_private.allowed_user()
 then raise insufficient_privilege; end if;
 if ref is null or length(ref) not between 10 and 180 or ref ~* '(https?://|@|[sr]k_live_)'
 then raise exception 'Référence privée du justificatif requise (10 à 180 caractères, sans adresse ou lien).'; end if;
 if source_kind='market' then
  select * into m from public.market_listings where id=item_id for update;
  if not found or m.status<>'pending' or m.seller_id=auth.uid() or
   (expected->>'updated_at')::timestamptz is distinct from m.updated_at
  then raise exception 'Annonce non soumise ou modifiée. Rechargez la page.'; end if;
  if not exists(select from ig_payments.seller_connect where seller=m.seller_id
    and checked_at is not null and account_id is not null and document_id is not null)
  then raise exception 'Le dossier Stripe du vendeur doit être validé.'; end if;
  record_json:=to_jsonb(m);
 elsif source_kind='catalog' then
  select * into c from public.listings where id=item_id for update;
  if not found or c.active or c.sold or to_jsonb(c) is distinct from expected
  then raise exception 'Brouillon modifié ou indisponible. Rechargez la page.'; end if;
  record_json:=to_jsonb(c);
 else raise insufficient_privilege; end if;
 insert into ig_payments.publication_reviews(source,listing,reviewer,reference,title,version_hash)
 values(source_kind,item_id,auth.uid(),ref,record_json->>'title',encode(extensions.digest(record_json::text,'sha256'),'hex'));
 perform set_config('ig.review_target',source_kind||':'||item_id::text,true);
 if source_kind='market' then
   perform market_private.moderate('listing',item_id,'published','');
 else
   update public.listings set active=true where id=item_id;
 end if;
 perform set_config('ig.review_target','',true);
 return true;
end $$;
revoke all on function public.ig_publish_reviewed(text,uuid,text,jsonb) from public,anon;
grant execute on function public.ig_publish_reviewed(text,uuid,text,jsonb) to authenticated;

-- Signed Stripe events only, deduplicated and retained even before the Checkout event arrives.
create table ig_payments.bank_events (
 event_id text primary key, kind text not null, charge_id text not null, intent_id text,
 dispute_id text, status text, received_at timestamptz not null default now()
);
create index ig_bank_charge on ig_payments.bank_events(charge_id);
alter table ig_payments.bank_events enable row level security;
revoke all on ig_payments.bank_events from public, anon, authenticated;

create function public.ig_bank_event(p jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare o ig_payments.market_orders; k text:=p->>'kind'; ch text:=p->>'charge'; msg text;
begin
 if not exists(select 1 from ig_payments.config where singleton and fingerprint=
 encode(extensions.digest(current_setting('request.headers',true)::jsonb->>'x-order-token','sha256'),'hex'))
 then raise insufficient_privilege; end if;
 if k is null or k not in ('charge.dispute.created','charge.dispute.updated','charge.dispute.closed',
  'charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated','charge.refunded')
  or coalesce(ch,'') !~ '^ch_[a-zA-Z0-9]+$' or coalesce(p->>'event','') !~ '^evt_[a-zA-Z0-9]+$'
 then raise exception 'Invalid event'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ch,85415));
 insert into ig_payments.bank_events(event_id,kind,charge_id,intent_id,dispute_id,status)
 values(p->>'event',k,ch,p->>'intent',p->>'dispute',left(p->>'status',50)) on conflict do nothing;
 if not found then return true; end if;
 select * into o from ig_payments.market_orders where charge=ch for update;
 if o.id is not null then
   if o.state in ('paid','review','disputed') then
    update ig_payments.market_orders set state='blocked' where id=o.id;
    insert into public.site_notifications(user_id,kind,title,body,link)
    values(o.seller,'order','Retrait suspendu pour examen bancaire',left(o.title,140),'./vendeurs.html#finance');
   end if;
   insert into ig_payments.market_events(order_id,event,note) values(o.id,k,p->>'event');
 end if;
 msg:=case when k='charge.refunded' then 'Remboursement Stripe' else 'Litige bancaire Stripe' end;
 insert into public.site_notifications(user_id,kind,title,body,link)
 select user_id,'system',msg,left(coalesce(o.id::text,ch)||' · '||split_part(k,'.',3)||' '||coalesce(left(p->>'status',32),'')||
 case when o.state in ('sent','sending') then ' · Transfert à contrôler' else ' · À vérifier dans Stripe' end,190),'./moderation-vendeurs.html'
 from public.admin_members;
 return true;
end $$;
revoke all on function public.ig_bank_event(jsonb) from public,authenticated;
grant execute on function public.ig_bank_event(jsonb) to anon;

-- Same per-charge lock as receipt processing. Never automatically release or reverse funds.
create function ig_payments.bank_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.charge is null or new.state not in ('paid','review','sending') then return new; end if;
 if old.charge is null then perform pg_advisory_xact_lock(hashtextextended(new.charge,85415)); end if;
 if exists(select from ig_payments.bank_events where charge_id=new.charge) then
  if old.state='checkout' then new.state:='blocked';
  else raise exception 'Contrôle bancaire requis'; end if;
 end if;
 return new;
end $$;
create trigger ig_hold_before_transfer before update on ig_payments.market_orders for each row execute function ig_payments.bank_guard();
-- When a dispute precedes delivery of the Checkout webhook, close the listing
-- and notify the seller of the hold instead of asking for delivery.
CREATE OR REPLACE FUNCTION ig_payments.protect_listing()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select from ig_payments.market_orders where listing=old.id and state not in ('expired','refunded'))
 and not (new.status='sold' and old.status='published' and exists(select from ig_payments.market_orders where listing=old.id and state in ('paid','blocked')))
 then raise exception 'Cette annonce est liée à une commande'; end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.ig_market_money(op text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 delivered=o.delivered,reason=o.reason,resolution=o.resolution,locked_at=o.locked_at,transfer=o.transfer,refund=o.refund where id=o.id returning * into o;
 if op='settle' and o.state='blocked' then
   label:='Contrôle bancaire · ne livrez pas cette commande';
 end if;
 if op='settle' then update public.market_listings set status='sold' where id=o.listing; end if;
 insert into ig_payments.market_events values(o.id,u,op,now(),memo);
 if target is not null then
   insert into public.site_notifications(user_id,kind,title,body,link) values(target,'order',label,o.title,
     case when target=o.seller then './vendeurs.html#finance' else './messages.html' end);
 end if;
 return to_jsonb(o);
end $function$
;
