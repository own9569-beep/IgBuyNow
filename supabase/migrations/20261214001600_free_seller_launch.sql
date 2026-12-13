-- Launch: no subscription and no trial expiry for seller access.
-- Keep existing membership rows, suspensions, status, admin rights, and payment settings.
begin;

create or replace function market_private.visible_seller(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
    select 1 from public.seller_memberships m
    where m.seller_id=p_id and not m.suspended
 ) and not exists (
    select 1 from public.account_controls c
    where c.user_id=p_id and c.banned
 )
$$;

create or replace function market_private.can_sell()
returns boolean language sql stable security definer set search_path='' as $$
 select market_private.allowed_user()
    and market_private.visible_seller((select auth.uid()))
$$;

comment on function market_private.can_sell() is
 'Free seller access at launch. Membership and existing account controls still apply; trial, paid and VIP dates do not gate seller access.';

commit;
