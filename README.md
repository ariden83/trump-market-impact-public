# Trump Market Impact

Écoute le fil Truth Social de Donald Trump et estime l'impact macro de chaque post
sur plusieurs actifs (Brent, WTI, Gold, ES, NQ, VIX, DXY, USD/CNH, US10Y, BTC) via
un moteur hybride règles + LLM (Claude).

## Architecture
- `src/sources/` — ingestion multi-sources (Truth Social actif, X/Twitter stub désactivé)
- `src/api/marketData.js` — prix multi-actifs (Yahoo Finance)
- `src/api/rulesEngine.js` + `src/config/macroTaxonomy.js` — étage règles
- `src/llm/claudeClient.js` — étage LLM (structured output + prompt caching)
- `src/api/impactEngine.js` — fusion hybride
- `index.js` — serveur Express + boucle de polling
- `public/` — dashboard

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

## ⚠️ Avertissement
Projet expérimental. Les signaux ne sont **pas** des conseils financiers ou d'investissement.
