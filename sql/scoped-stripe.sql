-- Replace the placeholder with the SHA-256 digest of STRIPE_ORDER_TOKEN before applying.
create schema if not exists ig_payments;
revoke all on schema ig_payments from public,anon,authenticated;
create table ig_payments.config(singleton boolean primary key check(singleton), fingerprint text not null, signing_key uuid);
insert into ig_payments.config values(true,'REPLACE_WITH_TOKEN_SHA256',null);
create function public.ig_payment(operation text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare secret_id uuid;
begin
 select signing_key into secret_id from ig_payments.config where singleton and fingerprint=
 encode(extensions.digest(current_setting('request.headers',true)::jsonb->>'x-order-token','sha256'),'hex');
 if not found then raise insufficient_privilege; end if;
 if operation='setup' and secret_id is null and payload->>'secret' ~ '^whsec_[A-Za-z0-9]+$' then
   update ig_payments.config set signing_key=vault.create_secret(payload->>'secret','igbuynow_webhook') where singleton and signing_key is null;
   return to_jsonb(found);
 elsif operation='signing' then
   return (select to_jsonb(decrypted_secret) from vault.decrypted_secrets where id=secret_id);
 elsif operation='order' and secret_id is not null then
   return to_jsonb(public.stripe_transition(payload->>'sid',(payload->>'item')::uuid,(payload->>'total')::integer,payload->>'action',payload->>'email',payload->>'intent'));
 end if;
 raise insufficient_privilege;
end $$;
revoke all on function public.ig_payment(text,jsonb) from public,authenticated;
grant execute on function public.ig_payment(text,jsonb) to anon;
