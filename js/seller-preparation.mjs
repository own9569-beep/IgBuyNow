// Display-only estimate. The server always determines charges and transfers.
export function readCents(value){
 const matched=/^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(String(value).trim());
 if(!matched)return null;
 return Number(matched[1])*100+Number((matched[2]||'').padEnd(2,'0'));
}
export function estimate(price,processing){
 const gross=readCents(price),fee=readCents(processing);
 if(gross===null||gross<100||fee===null)return null;
 const commission=Math.floor((gross*650+5000)/10000);
 return {gross,commission,fee,net:gross-commission-fee};
}

export const products=['Clé de jeu PC','Code ou carte cadeau','Création originale','Prestation de service','Autre offre numérique'];
export const evidence=['Autorisation écrite disponible','Demande en cours','Droits à vérifier'];
const subject='Préinscription vendeur · étude du projet';
export async function activeRequest(client,userId){
 const {data,error}=await client.from('support_tickets').select('id')
  .eq('user_id',userId).eq('subject',subject).in('status',['new','in_progress']).limit(1);
 if(error)throw error;
 return !!data?.length;
}
export async function registerInterest(client,userId,product,proof){
 if(!userId||!products.includes(product)||!evidence.includes(proof))throw Error('Champs invalides');
 if(await activeRequest(client,userId))return false;
 // Reuse the private support inbox. No profile, payment or listing is created.
 const {error}=await client.from('support_tickets').insert({
  user_id:userId,subject,
  message:[product,proof,'Je souhaite préparer ma boutique. Merci de me répondre dans Mes demandes lorsque la vérification sera disponible.'].join(' · ')
 });
 if(error)throw error;
 return true;
}
