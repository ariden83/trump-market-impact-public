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
- Python 3 + `truthbrush` (`pip install -r requirements.txt`)
- Un compte Truth Social et une clé API Anthropic

## Installation
```bash
make install            # npm install + pip install -r requirements.txt
cp .env.example .env     # puis renseigner les identifiants
```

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
- Sans identifiants Truth Social / si Cloudflare bloque → posts de fixture (`src/seeds/sample-posts.json`)
- Sans clé Anthropic / LLM en échec → moteur de règles seul
- Un actif Yahoo en échec → les autres s'affichent quand même

## ⚠️ Avertissement
Projet expérimental. Les signaux ne sont **pas** des conseils financiers ou d'investissement.
