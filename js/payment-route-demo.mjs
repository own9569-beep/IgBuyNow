export const countries=Object.freeze({FR:'France',BE:'Belgique',CH:'Suisse'});
export const categories=Object.freeze({
 digital:{label:'Produit numérique autorisé (exemple fictif)',validation:'Exemple de configuration, pas une offre en vente.'},
 games:{label:'Comptes, objets et monnaies de jeu',validation:'Vérification des droits et accord du prestataire nécessaires.'},
 subscriptions:{label:'Comptes et abonnements de marques tierces',validation:'Vérification des droits et accord du prestataire nécessaires.'},
 giftcards:{label:'Cartes cadeaux et recharges',validation:'Accord requis pour cette catégorie et pour chaque émetteur.'}
});
const examples=Object.freeze({FR:['Carte bancaire','PayPal'],BE:['Carte bancaire','Bancontact'],CH:['Carte bancaire','TWINT']});
export function paymentPreview(category,country){
 if(!Object.hasOwn(categories,category)||!Object.hasOwn(countries,country))return {enabled:false,examples:[],label:'Aucune donnée',reason:'Sélection inconnue.'};
 return {enabled:false,examples:category==='digital'?[...examples[country]]:[],label:categories[category].label,reason:categories[category].validation};
}
