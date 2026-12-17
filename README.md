# NeverAgain — Decision Intelligence

<div align="center">

### Every decision teaches the next.

**An enterprise receivables decision-intelligence platform that combines current billing data with Groq reasoning and Hindsight organizational memory.**

</div>

![NeverAgain billing data to better decisions](docs/images/NeverAgain%20%E2%80%94%20Billing%20data%20to%20better%20decisions.png)

NeverAgain is a Django REST and React application for incremental Indian client data loading, billing-cycle reconciliation, human decision review, verified outcome capture, Hindsight retention/recall, and repeatable decision-learning workflows.

## Project status

The repository contains a working React/Vite frontend, Django REST API, SQLite models, cycle-level data loading, Groq decision assistance, Hindsight integration with local fallback, and an AI-validated memory workflow.

- Frontend and backend are both runnable locally.
- SQLite is the transactional source of truth.
- Groq is used for structured decision and billing-cycle validation.
- Hindsight retain/recall runs when credentials are configured and falls back locally when unavailable.
- AI verification never claims Groq success unless Groq returned a successful structured result.

## Contents

- [Problem and solution](#problem-and-solution)
- [Product flow](#product-flow)
- [Architecture](#architecture)
- [Data loading and verification](#data-loading-and-verification)
- [Key workflows](#key-workflows)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Make and Docker commands](#make-and-docker-commands)
- [Hackathon judging alignment](#hackathon-judging-alignment)
- [Safety and limitations](#safety-and-limitations)

## Problem and solution

Finance teams can see invoices and payments, but important organizational experience is often lost across spreadsheets, emails, ledgers, and individual knowledge. NeverAgain keeps current financial facts in SQLite and adds a persistent memory layer for:

- recurring client payment behavior;
- successful and unsuccessful collection interventions;
- disputes and purchase-order mismatches;
- missed commitments;
- corrected observations;
- verified outcomes and lessons for future decisions.

NeverAgain does not execute payments or approve financial actions automatically. A human reviews recommendations and records actual outcomes.

## Product flow

![NeverAgain decision intelligence workflow](docs/images/decision-intelligence-flow.png)

1. **Load client data:** onboard an India client or seed realistic manufacturing clients.
2. **Load billing cycles:** create one invoice and payment for a selected `YYYY-MM` cycle, or load all missing cycles.
3. **Analyze evidence:** reconcile invoice ID, amount, payment ID, UTR/reference, and settlement ratio.
4. **Validate with AI:** Groq produces a structured verification result when available.
5. **Fallback safely:** local ledger validation records the reason and provider when Groq is unavailable or rate-limited.
6. **Create memory:** observations, interactions, decisions, outcomes, and learning records are persisted in SQLite.
7. **Retain and recall:** Hindsight stores and retrieves relevant cycle memories.
8. **Review Memory Center:** inspect AI-verified outcomes, needs-evidence observations, and related decisions.

![Proof of learning](docs/images/proof-of-learning.png)

The controlled comparison is based on changing only memory availability for the same financial snapshot. It is a product demonstration, not a measured claim of financial savings.

## Architecture

```mermaid
flowchart TD
    U[Finance manager] --> UI[React 19 and Vite UI]
    UI --> API[Django REST API]
    API --> DB[(SQLite source of truth)]
    API --> Groq[Groq structured validation]
    API --> Hindsight[Hindsight retain and recall]
    Hindsight --> DB
    DB --> UI
    U -->|Human decision and outcome| API
```

| Layer | Implementation |
| --- | --- |
| Frontend | React 19, Vite, Tailwind-compatible existing UI patterns |
| Backend | Django 5, Django REST Framework |
| Database | SQLite |
| AI reasoning | Groq JSON-mode chat completions |
| Memory | Official Hindsight Python SDK with local fallback |
| Data loading | CSV onboarding and 2025/2026 incremental billing-cycle APIs |
| Container deployment | Docker Compose, Nginx, Gunicorn |

## Data loading and verification

The NeverAgain Data Loading page provides:

- a top-level data status box;
- India client count;
- loaded billing-cycle count;
- selected-client transaction count;
- selected and full-cycle loading actions;
- disabled already-loaded cycle actions;
- SQLite observations, interactions, decisions, outcomes, and learning counts;
- Hindsight indexed, synced, fallback, recall, and AI-validation status;
- a 2025–2026 cycle grid showing loaded vs. not-loaded states.

Loading a cycle creates:

- one invoice transaction;
- one payment transaction;
- a client observation;
- a client interaction;
- a `DecisionRecord`;
- an `OutcomeRecord`;
- a `LearningRecord`;
- a `HindsightIndexEvent`;
- AI validation evidence;
- a recall result when Hindsight is available.

### AI verification fields

```json
{
  "verified": true,
  "confidence": 0.82,
  "reason": "Invoice and settlement evidence reconcile.",
  "observation": "The cycle was settled according to ledger evidence.",
  "lesson": "Written UAT sign-off improves collection outcomes.",
  "provider": "Groq"
}
```

Memory verification distinguishes:

- `AI Verified Outcome`
- `Needs evidence`
- `Verified Outcome`
- `Unverified Observation`

## Key workflows

### 1. Onboard and upload

Use Client Intelligence → Onboard New Client:

1. create the client in SQLite;
2. download or select a transaction template;
3. upload a CSV with the last 24 months of data;
4. inspect accepted/rejected rows;
5. verify database totals.

### 2. Load billing cycles

Use NeverAgain Data Loading:

1. select an India client;
2. select a `YYYY-MM` cycle;
3. load the selected cycle or all missing cycles;
4. refresh status and inspect the cycle grid;
5. confirm Hindsight and recall state.

### 3. Record decisions and outcomes

Use Decision Studio to record a human decision, then Memory Center to associate a real outcome with a real database decision. Outcome submission is disabled until a decision is selected.

## Repository layout

- `UI/` — React/Vite frontend
- `backend/` — Django REST API, models, migrations, seed command, and tests
- `NeverAgainData/` — uploadable Indian manufacturer data
- `templates/` — client and transaction CSV templates
- `docs/` — design exports and manual verification observations
- `docs/images/` — README and submission visuals
- `.github/copilot-instructions.md` — repository instructions for GitHub Copilot
- `Makefile` — local and Docker command shortcuts
- `docker-compose.yml` — UI/backend container stack
- `README.md` — repository documentation

## Getting started

### Prerequisites

- Python 3.11+
- Node.js 20+
- npm
- Docker Desktop only for container deployment

### First-time setup

```bash
cd NeverAgain
python3 -m venv .venv
source .venv/bin/activate
make setup
cp backend/.env.example backend/.env
```

Add private values to `backend/.env`:

```dotenv
DJANGO_SECRET_KEY=your-local-secret
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
GROQ_API_KEY=your-groq-key
GROQ_MODEL=openai/gpt-oss-20b
HINDSIGHT_API_URL=https://api.hindsight.ai
HINDSIGHT_API_KEY=your-hindsight-key
HINDSIGHT_NAMESPACE=NeverAgain
```

Never commit real API keys or `backend/.env`.

### Run locally

```bash
make migrate
make seed-clean
make run
```

Open:

- UI: http://localhost:3000
- Django API: http://localhost:8000
- API loading status: http://localhost:8000/api/loading/status/
- Decisions: http://localhost:8000/api/decisions/

### Run validation

```bash
make test
```

`make test` runs Django tests, frontend TypeScript validation, and the production frontend build.

### Live API examples

```bash
curl http://localhost:8000/api/loading/status/

curl -X POST http://localhost:8000/api/loading/cycle/ \
  -H 'Content-Type: application/json' \
  -d '{"clientId":"client-tata-steel-ind","billingCycle":"2025-03"}'

curl -X POST http://localhost:8000/api/loading/cycle/full/ \
  -H 'Content-Type: application/json' \
  -d '{"clientId":"client-tata-steel-ind"}'
```

A loaded billing cycle returns HTTP `409 alreadyLoaded` semantics until the cycle is cleared/reset.

## Make and Docker commands

```bash
make setup        # Create .venv and install backend dependencies
make install      # Install backend and frontend dependencies
make migrate      # Apply Django migrations
make seed         # Seed Indian manufacturing data without clearing
make seed-clean   # Reset and reseed NeverAgain operational data
make reset        # Alias for seed-clean
make test         # Run Django tests and frontend lint/build
make run          # Start Django and Vite
make build        # Build the frontend
make docker-test  # Validate Docker Compose configuration
make build-docker # Build Docker images
make deploy       # Build and start Docker services
make logs         # Follow container logs
make down         # Stop Docker services
make clean        # Remove generated frontend/build artifacts
```

Docker URLs:

- UI: http://localhost:3000
- API through UI proxy: http://localhost:3000/api/
- Admin through UI proxy: http://localhost:3000/admin/

SQLite data is persisted in the `neveragain-db` Docker volume.

## Hackathon judging alignment

![Build for the judging rubric](docs/images/judging-strategy.png)

| Criterion | Weight | Current repository evidence |
| --- | ---: | --- |
| Innovation | 30% | Incremental cycle loading, outcome capture, AI evidence validation, and organizational recall |
| Hindsight memory | 25% | Official SDK retain/recall integration, fallback status, recall results, and verification state |
| Technical implementation | 20% | Django models/APIs, SQLite, Groq structured validation, React UI, migrations, and tests |
| User experience | 15% | Manager onboarding, Data Loading status cards, cycle grid, and Memory Center timeline |
| Real-world impact | 10% | India manufacturing data, receivables workflow, human decision review, and evidence trace |

The `55%` innovation-plus-Hindsight focus should be demonstrated through a live retain/recall and memory-on/memory-off comparison, not through static dashboard claims alone.

## Safety and limitations

- Human oversight is required; NeverAgain never executes financial transactions.
- Hindsight and Groq must not replace deterministic ledger calculations.
- Unverified or contradictory memories must remain visible rather than being silently promoted.
- Groq or Hindsight failures must be explicit in status responses and UI badges.
- API keys and tenant data must remain private.
- SQLite is appropriate for local and demonstration use, not concurrent enterprise production scale.
- Authentication, tenant isolation, accounting-system integrations, and statistical default forecasting remain future work.

## Submission resources

- [Hindsight documentation](https://docs.hindsight.ai/cloud)
- [Groq Cloud](https://console.groq.com/)
- [GitHub Copilot](https://github.com/features/copilot)
- [Manual verification observations](docs/MANUAL_TEST_OBSERVATIONS.md)
- [Manual QE use-case plan](docs/QE_10_USECASE_PLAN.md)
- [Copilot repository instructions](.github/copilot-instructions.md)

## Creator

**Venkata Sai Katepalli** — HackwithHyderabad 4.0 solo participant.

---

<div align="center">

**NeverAgain — Decision Intelligence**

*Every decision teaches the next.*

</div>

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
