# Trump Market Impact

Écoute le fil Truth Social de Donald Trump et estime l'impact macro de chaque post
sur plusieurs actifs (Brent, WTI, Gold, ES, NQ, VIX, DXY, USD/CNH, US10Y, BTC) via
un moteur hybride règles + LLM (Claude).

![homepage](docs/img/homepage.png)

## Fonctionnalités

**Dashboard multi-actifs**
- Grille de cartes avec le prix en temps réel et la variation journalière de chaque actif
- Graphiques de cours historiques (bougies horaires) avec marqueurs ▲ haussier / ▼ baissier positionnés sur le cours au moment du post, dimensionnés selon la magnitude de l'impact prédit
- Sélecteur de période : 1 mois / 6 mois / 1 an / 2 ans
- Clic sur un actif → focus plein écran sur ce seul graphique
- Vue Score : superposition de la courbe d'impact Trump (somme algébrique des magnitudes en buckets 1h) et de la variation journalière du cours
- Zoom et pan synchronisés sur tous les graphiques simultanément ; double-clic pour réinitialiser
- Export vers Claude : génère un fichier Markdown structuré des posts avec impacts par actif et variation Open→Close du jour

![graphic](docs/img/graphic.png)

**Fil de posts**

![posts](docs/img/posts.png)

- Défilement infini des posts classifiés, les plus récents en tête
- Clic sur un post → tiroir d'analyse détaillé : direction + magnitude + rationale par actif, pour l'étage règles et l'étage LLM séparément

**Tableau d'influence**
- Taux de réussite des prédictions sur +1h, +2h, +12h pour chaque actif
- Trois déclinaisons empilées : tous les posts / magnitude ≥ 2 / magnitude = 3
- Suit le sélecteur de période des graphiques

**Archive et analyse**
- Archive SQLite cumulative des posts (jusqu'à 2 ans de backfill automatique)
- Moteur hybride : étage règles déterministe toujours actif ; étage LLM uniquement sur les posts au-dessus du seuil de matérialité
- Retry automatique horaire des analyses LLM en échec transitoire

## Architecture
- `src/sources/` — ingestion multi-sources (Truth Social actif, X/Twitter stub désactivé)
- `src/store/postStore.js` — archive SQLite ; déduplication et persistance des analyses
- `src/sync/syncService.js` — trois jobs : poll nouveaux posts, backfill historique, reanalyse des posts incomplets
- `src/api/marketData.js` — prix multi-actifs via Yahoo Finance (bougies 1h, cache 5 min)
- `src/api/rulesEngine.js` + `src/config/macroTaxonomy.js` — étage règles déterministe
- `src/llm/claudeClient.js` — étage LLM (structured output + prompt caching)
- `src/api/impactEngine.js` — fusion hybride règles + LLM
- `src/api/successRates.js` — calcul des taux de réussite par actif et par fenêtre temporelle
- `index.js` — serveur Express + boucle de polling
- `public/` — dashboard vanilla JS + Chart.js

## Prérequis
- Node.js 18+ (utilise `fetch` et `node --test`)
- Python 3 (les dépendances, dont `truthbrush`, sont installées automatiquement dans un venv local par `make run`)
- Un compte Truth Social (les identifiants se saisissent dans le formulaire de l'app) et une clé API Anthropic

## Installation
Une seule commande : `make run` installe ce qui manque (deps Node + venv Python) puis démarre le serveur. Il reste juste à renseigner la clé API :
```bash
cp .env.example .env     # renseigner ANTHROPIC_API_KEY (les identifiants Truth
                         # Social se saisissent dans le formulaire de l'app)
make run
```

## Connexion
Au premier chargement, l'app affiche un formulaire Truth Social. Les identifiants
sont validés par un login réel ; seul le **token** est gardé en mémoire (jamais le
mot de passe, rien sur disque). Au redémarrage du serveur, il faut se reconnecter.

## Démarrage
Via le Makefile (recommandé) :
```bash
make run     # lance le serveur au premier plan sur http://localhost:3002
             # le serveur reste live tant que le terminal est ouvert ;
             # Ctrl-C (ou fermeture du terminal) l'arrête
make dev     # idem avec rechargement automatique (node --watch)
make test    # lance la suite de tests
make stop    # filet de sécurité : tue un serveur resté sur le port 3002
make help    # liste les commandes
```

Ou directement via npm :
```bash
npm start    # http://localhost:3002
npm test     # node --test
```

## Mode dégradé
- Sans connexion Truth Social → aucun post récupéré (l'app attend un login via le formulaire)
- Sans clé Anthropic / LLM en échec → moteur de règles seul
- Un actif Yahoo en échec → les autres s'affichent quand même

## Résultats

Le tableau "Influence des posts sur les actifs" mesure, pour chaque actif, le pourcentage de fois où le marché a évolué dans le sens prédit par le moteur hybride (règles + LLM), sur les 1h, 2h et 12h suivant la bougie en cours au moment du post. Les résultats sont filtrables par magnitude (tous les posts / magnitude ≥ 2 / magnitude = 3).

![results](docs/img/improved-result.png)

**Ce qu'on observe sur ~1 an de posts Trump (period=1y) :**

| Signal | Actif | Fenêtre | Taux |
|--------|-------|---------|------|
| Positif le plus fort | US 10Y yield, mag ≥ 2 | +1h | **71%** (10/14) |
| Contra-indicateur fort | DXY, mag ≥ 2 | +1h | **6%** (1/18) |
| Contra-indicateur | Brent/WTI, mag = 3 | +1h | **17%** (7-8/41-46) |
| Signal modéré | BTC, mag ≥ 2 | +12h | **75%** (3/4, n=4) |

Quelques observations :

- **Actifs equity et commodités (tous posts)** : les taux s'établissent à 34–40%, sous le seuil des 50%. Les prédictions à faible magnitude sont systématiquement dans le mauvais sens — ce qui est en soi une information utilisable (signal inversé).
- **US 10Y yield à magnitude ≥ 2** : le seul actif avec un signal court terme (1h) clairement au-dessus de 50%. Trump publie sur les taux avec une direction qui s'avère correcte à court terme.
- **DXY à magnitude ≥ 2** : le moteur prédit une direction qui est quasi-systématiquement inverse à ce que fait le dollar dans l'heure qui suit — soit un problème de classification, soit que les posts Trump sur le dollar provoquent l'effet inverse.
- **Pétrole (magnitude = 3)** : quand Trump publie un post à fort impact sur le pétrole, le marché fait l'opposé à court terme (+1h). La tendance se corrige à +12h (45%).
- **Effet temporel** : pour la plupart des actifs, les taux de réussite progressent de +1h vers +12h, ce qui suggère que l'influence des posts prend du temps à se matérialiser — cohérent avec l'idée que les marchés absorbent d'abord le choc avant de se repositionner.

Les échantillons à magnitude = 3 restent petits (quelques dizaines de posts au maximum) ; les taux à ce niveau sont à lire avec précaution.

## ⚠️ Avertissement

Projet expérimental à vocation exploratoire et éducative. **Les signaux produits ne sont pas des conseils financiers ou d'investissement.**

- **Causalité vs corrélation** : un taux de réussite supérieur à 50% ne prouve pas que les posts de Trump *causent* les mouvements de marché. La corrélation peut être inverse (Trump réagit à ce que font les marchés), retardée, ou purement fortuite sur l'échantillon observé.
- **Biais de survie et d'échantillon** : l'archive couvre au maximum 2 ans et uniquement les posts que l'outil a réussi à collecter. Les périodes de volatilité extrême ou les événements hors-norme sont sur-représentés dans les posts à forte magnitude.
- **Moteur de classification imparfait** : le moteur hybride règles + LLM peut mal classifier la direction ou la magnitude d'un post. Les taux de réussite intègrent ces erreurs de classification sans les distinguer des erreurs de prédiction de marché.
- **Fenêtres temporelles courtes** : les fenêtres +1h, +2h et +12h mesurent des mouvements très courts sur des marchés liquides et bruités. Un résultat à 60% sur 14 échantillons n'est pas statistiquement significatif.
- **Aucune prise en compte du contexte** : le modèle ignore les heures de marché, les publications économiques concomitantes, la liquidité du moment, ou les positions des grands acteurs.

Ne pas utiliser ces données pour prendre des décisions d'achat ou de vente d'instruments financiers.
