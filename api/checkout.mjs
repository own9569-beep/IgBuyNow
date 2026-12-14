import {confirmed,transition} from '../lib/orders.mjs';
import config from '../config/auth.json' with {type:'json'};
import {amount} from '../js/stripe-price.mjs';

export default async function checkout(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = status => res.status(status).json({error: true});
  const {VERCEL_ENV:env,STRIPE_TEST_CONNECTED_ACCOUNT_ID:account}=process.env;
  const live=env==='production';
  const host=live?'ig-buy-now.vercel.app':process.env.VERCEL_URL;
  const key=live?process.env.STRIPE_SECRET_KEY?.trim():process.env.STRIPE_TEST_SECRET_KEY;
  if(live){
    if(!/^[sr]k_live_.+/.test(key) || !process.env.STRIPE_ORDER_TOKEN)return fail(503);
    if(!req.body?.session){
      try{
        const r=await fetch('https://api.stripe.com/v1/account',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(6000)});
        if(!r.ok)return fail(503);
        const account=await r.json();
        if(!account.charges_enabled || !account.payouts_enabled || account.capabilities?.card_payments!=='active')return fail(503);
      }catch{return fail(503)}
    }
  }else if(env!=='preview'||!host||!key?.startsWith('sk_test_')||!account?.startsWith('acct_'))return fail(503);
  if(req.method==='GET')return res.json({test:!live,live});
  if (req.method !== 'POST') return fail(405);
  if (!req.headers['content-type']?.startsWith('application/json')) return fail(415);
  const {id, session, cents} = req.body || {};
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return fail(400);
  const stripe = 'https://api.stripe.com/v1/checkout/sessions';
  const headers = {'Stripe-Version':'2025-03-31.basil',Authorization:'Bearer '+key, ...(!live && {'Stripe-Account':account})};
  try {
    if (session !== undefined) {
      if (typeof session !== 'string' || !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(session) || !session.startsWith(live?'cs_live_':'cs_test_')) return fail(400);
      const response = await fetch(stripe+'/'+session,{headers});
      if (!response.ok) return fail(502);
      const result = await response.json();
      if(live)return res.json({paid:confirmed(result,id) && await transition(result,'paid')});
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
    if(live){
      body.set('metadata[store]','igbuynow');
      body.set('expires_at',String(Math.floor(Date.now()/1000)+1860));
    }
    const payment = await fetch(stripe,{method:'POST',headers,body});
    if (!payment.ok) return fail(502);
    const result = await payment.json();
    if (result.livemode !== live || new URL(result.url).origin !== 'https://checkout.stripe.com') return fail(502);
    if(live){
      if(result.amount_total!==total || result.currency!=='eur' || result.client_reference_id!==id)return fail(502);
      if(!await transition(result,'reserve')){
        await fetch(stripe+'/'+result.id+'/expire',{method:'POST',headers});
        return fail(409);
      }
    }
    return res.json({url:result.url});
  } catch { return fail(502); }
}
