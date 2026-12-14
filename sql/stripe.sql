create table public.stripe_orders (
 session_id text primary key,
 listing_id uuid not null references public.listings(id),
 cents integer not null check (cents>0),
 state text not null default 'pending' check(state in ('pending','expired','paid')),
 created_at timestamptz not null default now(),
 paid_at timestamptz,
 buyer_email text,
 payment_intent text unique
);
alter table public.stripe_orders enable row level security;
revoke all on public.stripe_orders from public, anon, authenticated;
grant select on public.stripe_orders to service_role;
create unique index stripe_one_sale on public.stripe_orders(listing_id) where state <> 'expired';

create function public.stripe_transition(sid text, item uuid, total integer, action text, email text, intent text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_state text;
begin
 if action='reserve' then
  perform 1 from public.listings where id=item and active and sold=false and supply_mode='stock'
    and price_min is null and price_max is null and coalesce(discount_percent,0)=0
    and price*100=total for update;
  if not found then return false; end if;
  insert into public.stripe_orders(session_id,listing_id,cents) values(sid,item,total) on conflict do nothing;
  return found;
 end if;
 select state into current_state from public.stripe_orders where session_id=sid and listing_id=item and cents=total for update;
 if not found then return false; end if;
 if current_state=action then return true; end if;
 if current_state<>'pending' or action not in ('expired','paid') then return false; end if;
 if action='paid' then
  if intent is null or email is null then return false; end if;
  update public.listings set sold=true where id=item;
  update public.stripe_orders set paid_at=now(),buyer_email=email,payment_intent=intent where session_id=sid;
 end if;
 update public.stripe_orders set state=action where session_id=sid;
 return true;
end $$;
revoke all on function public.stripe_transition(text,uuid,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.stripe_transition(text,uuid,integer,text,text,text) to service_role;
