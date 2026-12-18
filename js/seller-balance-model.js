export const payoutMethods={
 paypal:{label:'PayPal',fee:50,delay:'Le jour même (simulation)'},
 bank:{label:'Virement bancaire',fee:0,delay:'1 à 3 jours ouvrés (simulation)'}
};
export const orders=[
 {id:'DEMO-1041',name:'Carte cadeau numérique',gross:2000,status:'available'},
 {id:'DEMO-1040',name:'Pack numérique',gross:3500,status:'available'},
 {id:'DEMO-1038',name:'Licence numérique',gross:1800,status:'pending'},
 {id:'DEMO-1034',name:'Code d’activation',gross:1200,status:'available'},
 {id:'DEMO-1031',name:'Carte cadeau numérique',gross:1500,status:'pending'}
];
export const rate=650; // Same 6.5% rate as the market. All balances here remain fictitious.
export const minPayout=500; // a demo minimum, not a PSP quote.
export function split(gross,payer='seller'){
 const commission=Math.round(gross*rate/10000);
 return {commission,net:gross-(payer==='seller'?commission:0),buyer:gross+(payer==='buyer'?commission:0)};
}
export function balances(state){
 const availableOrders=orders.filter(o=>o.status==='available').reduce((n,o)=>n+split(o.gross,state.payer).net,0);
 const pending=orders.filter(o=>o.status==='pending').reduce((n,o)=>n+split(o.gross,state.payer).net,0);
 const reserved=state.payouts.filter(p=>p.status==='pending').reduce((n,p)=>n+p.amount,0);
 const paid=state.payouts.filter(p=>p.status==='paid').reduce((n,p)=>n+p.received,0);
 const sent=state.payouts.filter(p=>p.status==='paid').reduce((n,p)=>n+p.amount,0);
 return{available:availableOrders-reserved-sent,pending,reserved,paid};
}
export function quote(state,method,cents){
 if(!state.name)throw Error('Crée d’abord un profil fictif.');
 if(!state.ready.includes(method))throw Error('Ajoute d’abord cette destination fictive.');
 const m=payoutMethods[method];
 if(!m||!Number.isSafeInteger(cents)||cents<minPayout)throw Error('Le minimum de la démo est de 5,00 €.');
 if(cents>balances(state).available)throw Error('Ce montant dépasse le solde disponible.');
 return{amount:cents,fee:m.fee,received:cents-m.fee,method,status:'pending'};
}
