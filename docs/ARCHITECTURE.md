# Architecture — app desktop LoL

Statut : **phases 0 à 7 terminées**. Ce document décrit l'architecture réalisée et les décisions ; le §7 est l'historique du cadrage.

Écarts avec le prompt initial : la comparaison est routée en `/compare/:pa/:ida/:pb/:idb` (le routage à hachage ne gère pas bien les paramètres de requête) ; les emblèmes officiels ne sont pas téléchargés (pastille par palier, voir `docs/ROADMAP.md`) ; la clé API n'a pas de repli chiffré si le coffre Windows est indisponible.

Décisions validées (phase 0) : projets npm indépendants (pas de workspaces), SQLite via `rusqlite` et commandes
Rust typées, timelines chargées à la demande, repères négatifs désactivés par défaut, emblèmes téléchargés à la
demande (hôte `static.developer.riotgames.com` à ajouter à la liste blanche en phase 2).

Phase 1 : `backend/` n'a pas été modifié (il garde ses copies). `core` reprend `domain/`, `riot/` et un
`DataDragon` réécrit sur les ports. Les images Data Dragon ne passent pas par `core` : l'interface les charge
via `imageUrls`. Le §7 ci-dessous est l'historique du cadrage.

## 1. Vue d'ensemble

```
xeneon-lol-dashboard/
├─ backend/        Xeneon : Fastify + better-sqlite3 + undici        (inchangé)
├─ widgets/        widgets iCUE                                       (inchangé)
├─ scripts/        démarrage auto Windows                             (inchangé)
├─ packages/core/  TypeScript pur : domain, riot, ddragon, analytics, ports
└─ desktop/        Tauri 2 : src/ (React) + src-tauri/ (Rust)
```

```
┌─────────────────────────── desktop (processus Tauri) ───────────────────────────┐
│  Webview (React/TS)                          │  Rust                            │
│  ┌──────────┐  ┌─────────────────────────┐   │  ┌────────────────────────────┐  │
│  │ écrans   │→ │ packages/core           │   │  │ riot_request(kind,path,q)  │  │
│  │ hooks    │  │  RiotClient + limiteur  │───┼─▶│  - liste blanche d'hôtes   │──┼─▶ *.api.riotgames.com
│  │ store    │  │  analytics, domain      │   │  │  - injecte X-Riot-Token    │  │   ddragon.leagueoflegends.com
│  └──────────┘  │  ports: HttpTransport,  │   │  │    (clé = coffre système)  │  │
│                │  Storage, Clock, Logger │   │  ├────────────────────────────┤  │
│                └───────────┬─────────────┘   │  │ storage_* (SQLite rusqlite)│  │
│                            └─────────────────┼─▶│ migrations, caches, tables │  │
│                                              │  └────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

Le front ne connaît jamais la clé ni l'URL réelle : il envoie `(hostKind, path, query)` et reçoit
`{status, headers, body}`.

## 2. Ports (dans `packages/core/src/ports/`)

| Port | Rôle | Implémentation desktop | Implémentation backend (plus tard) |
|---|---|---|---|
| `HttpTransport` | `request({hostKind, path, query}) → {status, headers, body}` | commande Tauri `riot_request` | undici + clé `.env` |
| `Storage` | cache HTTP, parties, timelines compactes, snapshots, favoris, réglages. **Asynchrone.** | commandes Tauri `storage_*` (Rust/SQLite) | better-sqlite3 enveloppé |
| `Clock` | `now()`, `sleep(ms)` | `Date` / `setTimeout` | idem |
| `Logger` | `debug/info/warn` | console (jamais la clé) | pino/Fastify |

Écarts avec le code actuel du backend, à traiter à l'extraction :

- `RiotClient` appelle `fetch` et lit `Response.headers` → remplacé par `HttpTransport` (en-têtes en
  `Record<string,string>` minuscules).
- `HttpCache` est **synchrone** (better-sqlite3) → le port `Storage` doit être asynchrone (IPC Tauri).
  Les services du backend (`sessionService`, `liveService`, `matchDetail`…, ~1 500 lignes) utilisent
  `Db` en synchrone : ils **ne sont pas déplacés**. On n'extrait que les fonctions pures
  (calculs) qu'ils contiennent.
- `rateLimiter` utilise `setTimeout().unref()` (Node) → protégé par un test de présence.
- Priorités : le backend a `Live < Session < Background`. `core` expose `UserAction > Visible > Background`.
  Correspondance : `Live`→`UserAction`, `Session`→`Visible`, `Background` inchangé. Le backend garde son enum.

## 3. Flux d'une recherche

1. Saisie `Nom#TAG` + région → validation de format (`core/domain/riotId`).
2. `Storage.getCached(url)`. Si valide → réponse immédiate (< 300 ms visés).
3. Sinon file du limiteur (priorité `UserAction`) → `HttpTransport` → Rust vérifie l'hôte, ajoute la clé,
   envoie. Le limiteur lit `X-App-Rate-Limit(-Count)` et `X-Method-Rate-Limit(-Count)`, respecte `Retry-After`.
4. Réponse mise en cache selon la table du §4, puis rendu de l'en-tête (compte → rang).
5. Puis 20 dernières parties (`Visible`), puis complétion jusqu'à 100 en `Background`, annulable quand
   l'utilisateur change d'écran. Progression exposée au front (« 37/100 »).

## 4. Cache et débit

| Donnée | TTL | Note |
|---|---|---|
| Détail de partie | ∞ | immuable |
| Timeline compacte | ∞ | seule la version dérivée est stockée |
| Compte (Account-V1) | 24 h | puuid stable |
| Rang (League-V4) | 5 min | |
| Liste d'IDs de parties | 2 min | |
| Maîtrise | 1 h | |
| Spectator-V5 | 0 | jamais de cache |
| Data Dragon | par version de jeu | |

Budget clé dev : 20 req/s, 100 req/2 min. Une page de profil complète (100 parties) = ~100 détails
(+ ~100 timelines si tout est chargé) → plusieurs minutes. Voir point à trancher P3.

## 5. Sécurité

- Clé : saisie dans Réglages → Rust → coffre Windows (crate `keyring`). Jamais en webview, log, test, repo.
- Liste blanche côté Rust : `{europe,americas,asia,sea}.api.riotgames.com`, `{plateforme}.api.riotgames.com`
  (liste fermée de plateformes), `ddragon.leagueoflegends.com`. Tout le reste est refusé.
- CSP stricte, capabilities Tauri minimales (pas de `fs` large, pas de `shell`).
- Aucune télémétrie.

## 6. Base de données

Schéma de `backend/src/db/migrations.ts` repris (3 migrations : réglages/comptes/cache, parties/participants/
snapshots, solo kills/vols). Ajouts desktop : `match_timelines`, `favorites`, `recent_searches`. La table
`sessions` du backend est propre à Xeneon et n'est pas reprise (les sessions de jeu se calculent à la volée).
Migrations numérotées et immuables, écrites en Rust côté desktop. Index prévus : `match_participants(puuid, champion_id)`
et `match_participants(match_id, puuid)` pour « historique contre un champion » et « parties communes ».

## 7. Points à trancher / écarts avec le prompt

**Bloquants ou à valider avant la phase 1 :**

- **P1 — Pas de workspaces npm à la racine.** Le backend a son propre `package-lock.json`, utilisé par
  `scripts/run-backend.ps1` et `install-autostart.ps1`. Passer à des workspaces risque de casser son
  `npm install`. Proposition : `packages/core` et `desktop` sont des projets indépendants ; `desktop` référence
  `core` par chemin (`file:../packages/core`). Le backend ne bouge pas (il garde ses copies, option « le moins risqué »).
- **P2 — SQLite : Rust (`rusqlite`) plutôt que `tauri-plugin-sql`.** Le plugin laisse la webview exécuter du SQL
  arbitraire (surface d'attaque, contraire à « capabilities minimales ») et embarque sqlx (plus lourd).
  Proposition : commandes Rust nommées et typées (`storage_get_cache`, `storage_upsert_match`…), pas de SQL côté front.
  Les analyses (habitudes, meilleures games) tournent en TS sur les lignes `match_participants` chargées (≤ quelques centaines).
- **P3 — Timelines : à la demande.** Une timeline = 1 requête par partie. Les charger pour 100 parties double le
  coût. Proposition : timeline chargée à l'ouverture d'un post-game ; badge « remontada » calculé seulement sur les
  parties dont la timeline est déjà en cache (ou sur les 10 meilleures candidates). À confirmer.
- **P4 — Partie en cours : coût en requêtes.** Pour 10 joueurs : rang (10) + maîtrise (10) + historique récent
  (10 listes + N détails). Avec 100 req/2 min, on affiche d'abord champions/sorts/runes/rang, puis le reste
  progressivement en `Visible`/`Background`. « Mon historique contre le champion adverse » vient de la base locale (0 requête).

**Risques sur les budgets (§7 du prompt) :**

- **RAM < 150 Mo webview comprise : probablement irréaliste.** WebView2 lance plusieurs processus ; une app Tauri
  vide consomme souvent 100–200 Mo au total. Je mesurerai en phase 7 et rapporterai le chiffre réel plutôt que de le truquer.
- **Installeur < 15 Mo : réaliste** (Tauri ≈ 3–6 Mo) à condition de **ne pas embarquer** l'archive d'emblèmes
  (~64 Mo). Les emblèmes seront téléchargés à la demande depuis `static.developer.riotgames.com` (à ajouter à la liste
  blanche) ou remplacés par un badge SVG maison dans la V1.
- Démarrage < 1,5 s et profil en cache < 300 ms : réalistes, mesurés en phase 7.

**Environnement :**

- Rust 1.99 est installé, mais `where link.exe` ne trouve que celui de Git. Il faut les **Visual Studio Build Tools
  (charge « Développement Desktop en C++ »)** pour compiler Tauri sous Windows. À vérifier au début de la phase 2.
  WebView2 est présent (Windows 11).

**Précisions de conformité Riot :**

- Le « CDN d'images » de Data Dragon est le même hôte (`ddragon.leagueoflegends.com`) : une seule entrée dans la liste blanche.
- Catalogue de repères : aujourd'hui `tone` ∈ strong/weak/elite/info. Découpage proposé : **par défaut** `strong`, `elite`,
  `info` ; **négatifs désactivés par défaut** `weak` (ex. `bad_smite`, `death_prone`, `loss_streak`, `struggling`,
  `new_champ`, `off_role`, `first_time`, `champ_wr_low`). Aucun libellé ne vise à humilier (revue de ton en phase 5).
- Les données de partie en cours ne servent qu'à l'affichage (pas de minuteurs, pas d'automatisation).

## 8. Plan

Phases 1 à 7 comme dans le prompt initial, sur la branche `feat/desktop-app`, commits atomiques, 83 tests du
backend verts à chaque étape.

## 9. Mesures (build release, Windows 11, application vide, sans clé)

| Budget | Cible | Mesuré |
|---|---|---|
| Installeur NSIS | < 15 Mo | **1,9 Mo** |
| Démarrage à froid (fenêtre visible) | < 1,5 s | **≈ 0,3 s** |
| RAM au repos, webview comprise | < 150 Mo | **≈ 151 Mo** de mémoire privée (7 processus) ; ≈ 358 Mo en « working set » cumulé, qui compte plusieurs fois les DLL partagées |
| CPU au repos | aucun polling | 0 s sur 5 s |
| Profil déjà en cache | < 300 ms | non mesuré en conditions réelles (nécessite une clé Riot) : tout vient de SQLite local, sans requête réseau |

La RAM est à la limite du budget : une page de profil chargée coûtera davantage (liste, images).

## 10. Design (liquid glass)

- **Jetons** : tout le style passe par `desktop/src/styles/tokens.css` (couleurs, verre, ombres, courbes, durées). Fichiers : `base.css` (structure, fond ambiant), `components.css` (verre, boutons, onglets, infobulles…), `screens.css` / `screens-2.css` (écrans).
- **Verre** : `.glass` (flou + reflet spéculaire + ombres) pour les cartes, `.glass-lite` (translucide sans flou) pour les longues listes, afin de garder le défilement fluide.
- **Primitives** (`desktop/src/ui/`) : `Tooltip` (portail, survol et clavier, repositionnement dans la fenêtre), `GameIcons` (objets, runes, sorts, champions avec détails Data Dragon), `RankEmblem`, `RoleIcon`, `Tabs` (indicateur glissant), `VirtualList` (défile avec la page), `AnimatedNumber`.
- **Descriptions Data Dragon** : transformées par `parseDdHtml` (liste blanche, jamais de HTML injecté).
- **Responsive** : fenêtre minimale 760 px ; requêtes de conteneur pour les lignes de parties et la grille des joueurs (les colonnes se retirent par ordre d'importance).
- **Mouvement** : `prefers-reduced-motion` désactive toutes les animations.
- **Score** : courbe en S commune (`scoreCurve`) — partie moyenne ≈ 61, victoire moyenne ≈ 75 ; paliers de couleur (`SCORE_TIERS`) : Légendaire 90+ (encart prismatique), Excellent 80+, Très bon 70+, Bon 60+, Correct 45+, Faible 30+, Très faible.
- **Tags** : `computePlayerTags` compare les 20 dernières parties à des repères par rôle ; niveaux `elite` (brillant), `good` (vert), `bad` (rouge), `awful` (noir), chaque tag affiche le chiffre qui le justifie.
- **Courbe de LP** : Riot ne fournit pas d'historique ; on part du rang actuel (exact) et on remonte les parties classées avec un gain moyen estimé (`reconstructLp`) ; les relevés réels des comptes suivis sont superposés. Le bouton « Charger toute la saison classée » télécharge les parties de l'année en priorité `Background`.
