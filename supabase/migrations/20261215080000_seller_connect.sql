create table ig_payments.seller_connect (
 seller uuid primary key references auth.users(id) on delete cascade,
 document_id text unique, account_id text unique,
 checked_at timestamptz
);
alter table ig_payments.seller_connect enable row level security;
revoke all on ig_payments.seller_connect from public,anon,authenticated;

create function public.ig_seller_connect(op text, value text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rec ig_payments.seller_connect; uid uuid := auth.uid();
begin
 if uid is null or not exists(select 1 from ig_payments.config where singleton and fingerprint=
 encode(extensions.digest(current_setting('request.headers',true)::jsonb->>'x-order-token','sha256'),'hex'))
 then raise insufficient_privilege; end if;
 if op='document' and value ~ '^vs_[a-zA-Z0-9_]+$' then
   insert into ig_payments.seller_connect(seller,document_id) values(uid,value)
   on conflict(seller) do nothing;
 elsif op='account' and value ~ '^acct_[a-zA-Z0-9]+$' then
   update ig_payments.seller_connect set account_id=value where seller=uid and account_id is null;
 elsif op in ('ready','pending') then
   update ig_payments.seller_connect set checked_at=case when op='ready' then now() end
    where seller=uid and account_id=value and document_id is not null;
 elsif op='reset' then
   delete from ig_payments.seller_connect where seller=uid and document_id=value and account_id is null;
 elsif op <> 'read' then raise invalid_parameter_value;
 end if;
 select * into rec from ig_payments.seller_connect where seller=uid;
 return to_jsonb(rec);
end $$;
revoke execute on function public.ig_seller_connect(text,text) from public,anon;
grant execute on function public.ig_seller_connect(text,text) to authenticated;

create function market_private.seller_verified_for_signup() returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from ig_payments.seller_connect where seller=auth.uid()
  and checked_at>now()-interval '10 minutes' and document_id is not null and account_id is not null)
$$;
revoke execute on function market_private.seller_verified_for_signup() from public;
grant execute on function market_private.seller_verified_for_signup() to authenticated;
