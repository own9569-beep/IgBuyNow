create policy seller_verified_signup on public.seller_profiles as restrictive
 for insert to authenticated with check ((select market_private.seller_verified_for_signup()));
