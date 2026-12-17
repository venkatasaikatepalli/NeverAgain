# NeverAgain — Decision Intelligence

NeverAgain is a Django REST + React decision intelligence application with Groq decision synthesis and Hindsight organizational memory.

## Repository layout

- `UI/` — React/Vite frontend
- `backend/` — Django REST API, models, migrations, SQLite database
- `templates/` — downloadable onboarding CSV templates
- `NeverAgainData/` — ready-to-import NeverAgain datasets
- `docs/` — original Stitch design exports and product documentation
- `README.md` — setup and run instructions

## Prerequisites

- macOS, Linux, or Windows
- Python 3.11+
- Node.js 20+
- npm
- Docker Desktop (optional, for container deployment)

## First-time setup

```bash
cd NeverAgain
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

Create `backend/.env` from `backend/.env.example`, then add the local Groq and Hindsight credentials.

```bash
cd backend
../.venv/bin/python manage.py migrate
../.venv/bin/python manage.py test
../.venv/bin/python manage.py runserver 0.0.0.0:8000
```

In another terminal:

```bash
cd UI
npm install
npm run dev -- --port=3000
```

Open:

- UI: http://localhost:3000
- Django API: http://localhost:8000
- Django admin: http://localhost:8000/admin/

## Quick manager workflow

1. Open **Client Intelligence**.
2. Click **Onboard New Client**.
3. Complete **Phase 1: Client master** and create the client in SQLite.
4. Download `templates/transaction_history_template.csv` or use `NeverAgainData/aurum_transactions_2_year.csv`.
5. Upload the CSV in **Phase 2: 2-year transactions**.
6. Review accepted/rejected rows in **Phase 3: Database validation**.

## CSV rules

- Dates use `YYYY-MM-DD`.
- Transaction dates must fall within the last 24 months.
- Transaction types: `Invoice`, `Payment`, `Credit`, `Adjustment`.
- Transaction IDs must be unique.
- Amounts must be positive.

## Make and Docker commands

```bash
make setup        # Create .venv and install backend dependencies
make install      # Install backend and frontend dependencies
make migrate      # Apply Django migrations
make seed         # Seed realistic Indian manufacturing data
make seed-clean   # Clear and reseed NeverAgain data
make reset        # Alias for resetting NeverAgain data
make test         # Run Django tests plus frontend lint/build
make run          # Start Django on 8000 and Vite on 3000
make build        # Build the frontend
make docker-test  # Validate Docker Compose configuration
make build-docker # Build Docker images
make deploy       # Build and start the complete Docker stack
make logs         # Follow container logs
make down         # Stop the Docker stack
make clean        # Remove generated frontend/build artifacts
```

Docker URLs:

- UI: http://localhost:3000
- API: http://localhost:3000/api/
- Django admin: http://localhost:3000/admin/

Docker Compose persists SQLite data in the `neveragain-db` named volume.

## Useful commands

```bash
# Backend migration and tests
cd backend
../.venv/bin/python manage.py makemigrations
../.venv/bin/python manage.py migrate
../.venv/bin/python manage.py test

# Frontend build
cd UI
npm run build

# Frontend type check
npm run lint
```
