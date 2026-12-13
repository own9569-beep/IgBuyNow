# Lancement vendeur gratuit
1. Dans le projet Supabase d’IG Buy Now, appliquer uniquement `supabase/migrations/20261214001600_free_seller_launch.sql` (l’ancien schéma est déjà installé). La migration ne touche ni aux annonces, ni aux paiements, ni aux sessions.
2. Exécuter `tests/marketplace-rls.sql` sur un environnement de test. Vérifier qu’un vendeur dont l’ancien essai a expiré peut enregistrer un brouillon ; une annonce publiée peut redevenir visible, mais un brouillon, une annonce en attente ou un vendeur suspendu reste masqué.
3. Déployer l’interface après la migration. Vérifier l’accueil, la page vendeur et les mentions publiques. Faire un essai connecté avec un vendeur de test, photo comprise et soumission à la modération. Ne pas activer les paiements.
4. Si nécessaire, revenir à la version précédente des deux fonctions (voir `sql/seller-marketplace.sql`) puis restaurer la version Vercel précédente. Ne pas rejouer le fichier de schéma complet sur la production.
