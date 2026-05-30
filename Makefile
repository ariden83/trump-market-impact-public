# Makefile — Trump Market Impact
# Lancement du serveur au premier plan : il reste live tant que le terminal
# est ouvert, et Ctrl-C (ou fermeture du terminal) l'arrête.

PORT ?= 3002

.PHONY: help install run dev test stop

help:
	@echo "make install  - installe les dépendances Node + Python"
	@echo "make run      - lance le serveur au premier plan sur le port $(PORT) (Ctrl-C pour arrêter)"
	@echo "make dev      - serveur avec rechargement auto (node --watch)"
	@echo "make test     - lance la suite de tests (node --test)"
	@echo "make stop     - tue un serveur éventuellement resté sur le port $(PORT)"

install:
	npm install
	pip install -r requirements.txt

run:
	PORT=$(PORT) node index.js

dev:
	PORT=$(PORT) node --watch index.js

test:
	node --test

# Filet de sécurité : arrête un serveur orphelin qui occuperait encore le port.
stop:
	@echo "Arrêt de tout serveur sur le port $(PORT)..."
	-@lsof -ti tcp:$(PORT) | xargs -r kill 2>/dev/null || true
	@echo "Fait."
