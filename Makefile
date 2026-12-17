SHELL := /bin/bash

 .PHONY: help setup install test migrate seed seed-clean run dev build build-docker deploy down logs clean docker-test

help:
	@echo "NeverAgain commands"
	@echo "  make setup       Create .venv and install backend dependencies"
	@echo "  make install     Install backend and frontend dependencies"
	@echo "  make test        Run Django and frontend validation"
	@echo "  make migrate     Apply Django migrations"
	@echo "  make seed        Seed realistic Indian manufacturing data"
	@echo "  make seed-clean  Reset and reseed NeverAgain data"
	@echo "  make reset       Clear and restore NeverAgain demo data"
	@echo "  make run         Start Django and Vite locally"
	@echo "  make dev         Alias for run"
	@echo "  make build       Build the production frontend"
	@echo "  make build-docker Build Docker images"
	@echo "  make deploy      Start production Docker Compose stack"
	@echo "  make docker-test Validate Docker Compose configuration"
	@echo "  make logs        Show Docker service logs"
	@echo "  make down        Stop Docker services"
	@echo "  make clean       Remove generated build and Python caches"

setup:
	python3 -m venv .venv
	./.venv/bin/python -m pip install --upgrade pip
	./.venv/bin/python -m pip install -r backend/requirements.txt

install:
	./.venv/bin/python -m pip install -r backend/requirements.txt
	cd UI && npm install

migrate:
	cd backend && ../.venv/bin/python manage.py migrate

seed:
	cd backend && ../.venv/bin/python manage.py migrate && ../.venv/bin/python manage.py seed_realistic_data

seed-clean:
	cd backend && ../.venv/bin/python manage.py migrate && ../.venv/bin/python manage.py seed_realistic_data --clear

reset:
	make seed-clean

test:
	cd backend && ../.venv/bin/python manage.py test
	cd UI && npm run lint && npm run build

run:
	@$(MAKE) -j2 backend-run ui-run

backend-run:
	cd backend && ../.venv/bin/python manage.py runserver 0.0.0.0:8000

ui-run:
	cd UI && npm run dev -- --port=3000 --host=0.0.0.0

build:
	cd UI && npm run build

docker-test:
	@command -v docker >/dev/null || { echo "Docker CLI is not installed. Install Docker Desktop and retry."; exit 127; }
	docker compose config

build-docker:
	@command -v docker >/dev/null || { echo "Docker CLI is not installed. Install Docker Desktop and retry."; exit 127; }
	docker compose build

deploy:
	@command -v docker >/dev/null || { echo "Docker CLI is not installed. Install Docker Desktop and retry."; exit 127; }
	docker compose up -d --build

logs:
	@command -v docker >/dev/null || { echo "Docker CLI is not installed. Install Docker Desktop and retry."; exit 127; }
	docker compose logs -f

down:
	@command -v docker >/dev/null || { echo "Docker CLI is not installed. Install Docker Desktop and retry."; exit 127; }
	docker compose down

dev: run

clean:
	rm -rf UI/dist UI/node_modules
	find backend -type d -name '__pycache__' -prune -exec rm -rf {} +
