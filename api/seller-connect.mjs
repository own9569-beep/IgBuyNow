import config from '../config/auth.json' with {type:'json'};

const back='https://ig-buy-now.vercel.app/vendeurs.html?stripe=retour#seller-start';
export function eligible(account,uid) {
 return account.metadata?.seller===uid && account.country==='FR' &&
  account.business_type==='individual' && account.details_submitted===true &&
  account.payouts_enabled===true && account.capabilities?.transfers==='active' &&
  !account.requirements?.disabled_reason && !account.requirements?.currently_due?.length &&
  !account.requirements?.past_due?.length && !account.requirements?.pending_verification?.length &&
  account.external_accounts?.data?.some(b=>b.object==='bank_account' &&
    b.default_for_currency && b.currency==='eur' && !['errored','verification_failed'].includes(b.status))===true;
}

export default async function handler(req,res) {
 res.setHeader('Cache-Control','private, no-store');
 const fail=status=>res.status(status).json({error:true});
 if(req.method!=='POST')return fail(405);
 const authorization=req.headers.authorization;
 if(!authorization?.startsWith('Bearer '))return fail(401);
 const key=process.env.STRIPE_SECRET_KEY?.trim(),token=process.env.STRIPE_ORDER_TOKEN;
 if(process.env.VERCEL_ENV!=='production'||!token||!/^([sr]k)_live_/.test(key||''))return fail(503);
 const apikey=config.supabaseAnonKey;
 async function call(url,headers,body){
   const r=await fetch(url,{headers,method:body?'POST':'GET',body,redirect:'error',signal:AbortSignal.timeout(7000)});
   if(!r.ok){
     const service=url.startsWith('https://api.stripe.com/v1/identity/')?'identity':
       url.startsWith('https://api.stripe.com/v1/')?'connect':'database';
     throw Object.assign(Error('HTTP '+r.status),{service,status:r.status});
   }
   return r.json();
 }
 let user;
 try{user=await call(config.supabaseUrl+'/auth/v1/user',{apikey,authorization})}
 catch{return fail(401)}
 if(!user?.id||!user.email_confirmed_at)return fail(403);
 const uid=user.id,start=req.body?.start===true;
 const save=(op,value=null)=>call(config.supabaseUrl+'/rest/v1/rpc/ig_seller_connect',
   {apikey,authorization,'Content-Type':'application/json','x-order-token':token},JSON.stringify({op,value}));
 const stripe=(path,params,id)=>call('https://api.stripe.com/v1/'+path,
   {Authorization:'Bearer '+key,...(id?{'Idempotency-Key':id}:{})},params&&new URLSearchParams(params));
 const send=step=>res.json({step});
 const redirect=url=>{
   if(!url||!/^https:\/\/(verify|connect)\.stripe\.com\//.test(url))return fail(502);
   return res.json({url});
 };
 try{
   let row=await save('read');
   let doc;
   if(!row?.document_id){
     if(!start){
       // Read-only permission check. The window predates every Identity session.
       await stripe('identity/verification_sessions?created%5Blt%5D=1&limit=1');
       return send('identity');
     }
     doc=await stripe('identity/verification_sessions',{type:'document',return_url:back,
       'metadata[seller]':uid,'options[document][allowed_types][0]':'id_card',
       'options[document][allowed_types][1]':'passport'},'identity-'+uid+'-'+Math.floor(Date.now()/86400000));
     row=await save('document',doc.id);
   }
   if(!doc||doc.id!==row.document_id)doc=await stripe('identity/verification_sessions/'+row.document_id);
   if(doc.id!==row.document_id||!doc.livemode||doc.metadata?.seller!==uid)return fail(403);
   if(doc.status==='canceled'){
     await save('reset',doc.id);
     return send('canceled');
   }
   if(doc.status==='requires_input')return start?redirect(doc.url):send('identity');
   if(doc.status!=='verified')return send('review');
   if(!row.account_id){
     if(!start)return send('bank');
     const verified=await stripe('identity/verification_sessions/'+doc.id+'?expand[]=verified_outputs');
     if(verified.id!==row.document_id||verified.status!=='verified'||verified.livemode!==true||verified.metadata?.seller!==uid)return fail(403);
     const names=verified.verified_outputs;
     if(!names?.first_name||!names?.last_name)return send('support');
     const account=await stripe('accounts',{type:'express',...(user.email?{email:user.email}:{}),country:'FR',business_type:'individual',
       'individual[first_name]':names.first_name,'individual[last_name]':names.last_name,
       'capabilities[transfers][requested]':'true','metadata[seller]':uid},'express-'+uid);
     row=await save('account',account.id);
   }
   const a=await stripe('accounts/'+row.account_id);
   if(a.metadata?.seller!==uid||a.id!==row.account_id)return fail(403);
   const ok=eligible(a,uid);
   await save(ok?'ready':'pending',a.id);
   if(ok)return send('ready');
   if(a.requirements?.disabled_reason?.startsWith('rejected'))return send('support');
   if(a.details_submitted && a.requirements?.pending_verification?.length && !a.requirements?.currently_due?.length)return send('review');
   if(!start)return send('bank');
   const link=await stripe('account_links',{account:a.id,type:'account_onboarding',
     return_url:back,refresh_url:back,'collection_options[fields]':'currently_due'});
   return redirect(link.url);
 }catch(e){
   console.error('Seller onboarding',e.service||'network',/^HTTP \d+$/.test(e.message)?e.message:'unavailable');
   if(e.status===403&&['identity','connect'].includes(e.service))
     return res.status(503).json({error:true,code:e.service+'_access'});
   return fail(502);
 }
}
