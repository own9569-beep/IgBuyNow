import {createRequire} from 'node:module';
import {amount} from '../js/stripe-price.mjs';
const config = createRequire(import.meta.url)('../config/auth.json');

export default async function checkout(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = status => res.status(status).json({error: true});
  const {STRIPE_TEST_SECRET_KEY:key, STRIPE_TEST_CONNECTED_ACCOUNT_ID:account,
    VERCEL_URL:host, VERCEL_ENV:env} = process.env;
  if (env !== 'preview' || !host || !key?.startsWith('sk_test_') || !account?.startsWith('acct_')) return fail(503);
  if (req.method === 'GET') return res.json({test:true});
  if (req.method !== 'POST') return fail(405);
  if (!req.headers['content-type']?.startsWith('application/json')) return fail(415);
  const {id, session, cents} = req.body || {};
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return fail(400);
  const stripe = 'https://api.stripe.com/v1/checkout/sessions';
  const headers = {Authorization:'Bearer '+key, 'Stripe-Account':account};
  try {
    if (session !== undefined) {
      if (typeof session !== 'string' || !/^cs_test_[a-zA-Z0-9]+$/.test(session)) return fail(400);
      const response = await fetch(stripe+'/'+session,{headers});
      if (!response.ok) return fail(502);
      const result = await response.json();
      return res.json({paid: result.livemode === false && result.client_reference_id === id &&
        result.payment_status === 'paid' && result.status === 'complete' && result.currency === 'eur'});
    }
    const url = new URL('/rest/v1/listings',config.supabaseUrl);
    url.search = new URLSearchParams({id:'eq.'+id,select:'id,title,active,sold,supply_mode,price,price_min,price_max,discount_percent'});
    const response = await fetch(url,{headers:{apikey:config.supabaseAnonKey},cache:'no-store'});
    if (!response.ok) return fail(502);
    const [item] = await response.json();
    const total = amount(item);
    if (!total || total !== cents) return fail(409);
    const back = 'https://'+host+'/checkout.html?id='+id;
    const body = new URLSearchParams({
      mode:'payment', client_reference_id:id,
      success_url:back+'&session={CHECKOUT_SESSION_ID}', cancel_url:back+'&cancel=1',
      'payment_method_types[0]':'card','line_items[0][quantity]':'1',
      'line_items[0][price_data][currency]':'eur',
      'line_items[0][price_data][unit_amount]':String(total),
      'line_items[0][price_data][product_data][name]':item.title
    });
    const payment = await fetch(stripe,{method:'POST',headers,body});
    if (!payment.ok) return fail(502);
    const result = await payment.json();
    if (result.livemode !== false || new URL(result.url).origin !== 'https://checkout.stripe.com') return fail(502);
    return res.json({url:result.url});
  } catch { return fail(502); }
}
