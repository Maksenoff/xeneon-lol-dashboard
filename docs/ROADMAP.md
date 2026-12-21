# Ce qui reste / idées V2

## À faire avant une diffusion publique
- **Clé de production Riot** : la demande actuelle (App ID 892475) décrit les widgets Xeneon. L'app desktop est un autre produit : modifier la demande ou en déposer une nouvelle (recherche de n'importe quel joueur, stats, live).
- **Serveur hébergé** : `packages/core` est prêt à tourner côté serveur (ports `HttpTransport`/`Storage`). Migrer `backend/` vers `core` (limiteur, client, domain) et y faire porter la clé de production.
- **Emblèmes de rang officiels** : l'archive Riot pèse ~64 Mo. Aujourd'hui l'app affiche une pastille de couleur par palier ; prévoir un téléchargement à la demande depuis `static.developer.riotgames.com` (hôte à ajouter à la liste blanche Rust) ou un jeu d'icônes SVG.
- **Signature du binaire** (SmartScreen) et mises à jour automatiques (`tauri-plugin-updater`).

## Fonctionnel
- Anglais et autres langues de l'interface (libellés déjà centralisés dans `desktop/src/i18n/fr.ts`).
- Heatmap et habitudes filtrables par file ; comparaison de plus de deux joueurs.
- Runes détaillées et arbre complet dans le post-game ; vision (balises) sur la timeline.
- « Objectifs perdus au vol » dans les repères (nécessite de stocker les évènements de la timeline).
- Rôle de la partie en cours : aujourd'hui estimé (Châtiment, rôle habituel). Un meilleur modèle pourrait utiliser les maîtrises et l'historique par champion.
- Notifications système quand la partie surveillée commence.
- Rechargement automatique de l'historique de LP des comptes suivis en arrière-plan (option, jamais par défaut).
- Fallback chiffré pour la clé API si le coffre Windows est indisponible.

## Technique
- Tests de rendu (jsdom + Testing Library) des écrans ; tests de bout en bout avec WebDriver Tauri.
- Migration de `backend/` vers `packages/core` (supprime la duplication du client Riot et du limiteur).
- Virtualisation des tableaux longs (Champions) si > 200 lignes.
