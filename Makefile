# Makefile — Trump Market Impact
# Une seule commande à connaître : `make run`. Elle installe ce qui manque
# (dépendances Node + venv Python) puis lance le serveur au premier plan ;
# il reste live tant que le terminal est ouvert, Ctrl-C l'arrête.

PORT ?= 3002
VENV := .venv

.PHONY: help run dev test stop

help:
	@echo "make run   - installe les dépendances si besoin puis lance le serveur sur le port $(PORT) (Ctrl-C pour arrêter)"
	@echo "make dev   - idem avec rechargement auto (node --watch)"
	@echo "make test  - lance la suite de tests (node --test)"
	@echo "make stop  - tue un serveur éventuellement resté sur le port $(PORT)"

# --- Bootstrap idempotent (cibles fichier : ne ré-installe que si manquant ou si
# package.json / requirements.txt ont changé). Pas besoin de `make install`. ---
node_modules: package.json
	npm install
	@touch node_modules

# pip n'est pas autorisé en système (PEP 668) : on installe dans un venv local,
# que l'app détecte automatiquement via src/sources/truthSocial.js. On utilise un
# fichier témoin (et non .venv/bin/python3, un lien symbolique à mtime ancien).
$(VENV)/.deps-installed: requirements.txt
	python3 -m venv $(VENV)
	$(VENV)/bin/python -m pip install -q -r requirements.txt
	@touch $(VENV)/.deps-installed

run: node_modules $(VENV)/.deps-installed
	PORT=$(PORT) node index.js

dev: node_modules $(VENV)/.deps-installed
	PORT=$(PORT) node --watch index.js

test: node_modules
	node --test

# Filet de sécurité : arrête un serveur orphelin qui occuperait encore le port.
stop:
	@echo "Arrêt de tout serveur sur le port $(PORT)..."
	-@lsof -ti tcp:$(PORT) | xargs -r kill 2>/dev/null || true
	@echo "Fait."
