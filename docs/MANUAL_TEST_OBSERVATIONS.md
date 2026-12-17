# NeverAgain Manual Verification Observations

Verification date: 17 December 2026
Environment: macOS, Django 5.2, React/Vite, SQLite, Groq, Hindsight Cloud

## Seed Command

Run:

```bash
make seed-clean
```

Observed:

- 6 Indian manufacturing clients were seeded.
- Each client received 48 transactions: 24 invoices and 24 payments.
- 12 DecisionRecord entries and 12 OutcomeRecord entries were retained across the seeded clients.
- Running the seeder again without `--clear` did not create duplicate client or transaction IDs.
- Running `make seed-clean` removed seeded operational records and recreated the demo dataset successfully.

## Seeded Client Coverage

| Client | Industry | Risk profile | Credit limit |
|---|---|---|---:|
| Tata Steel Advanced Materials Pvt Ltd | Specialty steel | Medium | ₹50,00,000 |
| Bharat Heavy Gear Works Ltd | Automotive components | High | ₹35,00,000 |
| Maharashtra Precision Packaging Pvt Ltd | Industrial packaging | Low | ₹22,00,000 |
| Gujarat Ceramic Systems Ltd | Ceramic manufacturing | Medium | ₹18,00,000 |
| Chennai Flow Pumps India Pvt Ltd | Industrial pumps | Low | ₹42,00,000 |
| Nova Polymers & Mouldings LLP | Polymer manufacturing | High | ₹27,50,000 |

## Full CSV Import Flow

Upload file:

```text
NeverAgainData/indian_manufacturing_24_month_template.csv
```

Observed:

- CSV had 49 data rows.
- Upload API accepted 49 rows.
- Rejected rows: 0.
- Transaction types included Invoice, Payment, Adjustment.
- Dates were in ISO 8601 format and stayed inside the 24-month test window.
- Accepted records were persisted in SQLite and appeared in client API totals.

## API Flow Results

| Test | Result |
|---|---|
| Client list | Passed; all 6 seeded clients returned with totals and transaction counts |
| CSV transaction import | Passed; 49/49 rows accepted |
| 24-month data | Passed; invoice and payment history present |
| Decision evaluation | Passed; Hindsight/Groq-capable endpoint returned risk and recommendation |
| Django migrations | Passed |
| Django tests | 4 tests passing |
| Frontend lint | Passed |
| Frontend production build | Passed |

## Browser Validation

Observed with the live UI at http://localhost:3000:

- The Overview page rendered successfully after database seeding.
- The overview displayed seeded Indian client rows, including Tata Steel Advanced Materials Pvt Ltd and Bharat Heavy Gear Works Ltd.
- The profile badge showed Venkata Sai Katepalli.
- No blank or non-reactive overview state was observed.
- Client-level data appeared in the overview table and was derived from SQLite-backed workspace records.

## UI Manual Test Checklist

1. Open Client Intelligence.
2. Verify seeded client names appear in the client selector.
3. Open **Onboard New Client**.
4. Confirm Phase 1 is highlighted.
5. Create a test client in SQLite.
6. Confirm Phase 2 becomes highlighted after client creation.
7. Download or upload `indian_manufacturing_24_month_template.csv`.
8. Verify accepted/rejected totals and preview rows.
9. Confirm Phase 3 becomes highlighted after import.
10. Navigate to Overview and verify totals reflect database data.
11. Open Decision Studio and select one of the seeded Indian clients.
12. Run a decision and record it.
13. Open Memory Center and record a verified outcome.
14. Verify the outcome appears as a memory and updates client balances.

## Observations and Remaining Risks

- SQLite is suitable for local/demo use and Docker volume persistence, but not concurrent production scale.
- Groq credentials must be supplied through `backend/.env`; no secrets should be committed.
- Hindsight falls back to local seeded memories if Cloud credentials or connectivity are unavailable.
- The uploaded NeverAgain file includes an adjustment row; manual tester should confirm adjustment presentation is clear in Billing History.
- The UI should be browser-verified after start because automated terminal checks cannot validate visual layout or interaction rendering.
- Docker deployment requires Docker Desktop. It was unavailable on this host during validation.

## Verification Commands

```bash
make seed-clean
make test
make run
```

Then open:

- UI: http://localhost:3000
- API: http://localhost:8000
- Seed import file: NeverAgainData/indian_manufacturing_24_month_template.csv
