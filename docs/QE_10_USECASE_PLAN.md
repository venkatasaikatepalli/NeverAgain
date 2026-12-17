# NeverAgain QE 10-Use-Case Plan

## Setup

Follow [README.md](../README.md), but use these NeverAgain commands:

```bash
make setup
make install
make migrate
make reset
make run
```

Use `NeverAgainData/indian_manufacturing_24_month_template.csv` for import testing.

## Use Cases

### UC-01: Clean NeverAgain reset

Action: Run `make reset` and open Overview.
Expected:
- No old workspace snapshot remains.
- Six Indian manufacturing clients are available.
- Client balances come from SQLite.
- Overview KPIs are not fixed mock values.

### UC-02: India client onboarding

Action: Open Client Intelligence > Onboard New Client. Create `NeverAgain Steel Systems`, code `CL-IN-QE-001`, India, Medium Risk.
Expected:
- Phase 1 completes.
- Client is created in SQLite.
- Client appears in database and workspace client list.

### UC-03: Duplicate client code

Action: Reuse `CL-IN-QE-001` for another client.
Expected:
- API returns HTTP 409.
- UI displays an actionable duplicate-code message.
- Database retains only one client code.

### UC-04: Valid 24-month invoice/payment upload

Action: Upload `NeverAgainData/indian_manufacturing_24_month_template.csv`.
Expected:
- All valid rows are marked accepted.
- Batch ID is returned.
- Invoice and payment totals update the client summary.

### UC-05: Duplicate transaction ID

Action: Upload a CSV containing the same transaction ID twice.
Expected:
- First row may be accepted.
- Duplicate row is rejected with duplicate-ID reason.
- Rejected count reflects duplicate rows.

### UC-06: Date outside 24 months

Action: Upload an invoice dated earlier than the rolling 24-month window.
Expected:
- Row is rejected.
- Reason identifies invalid date or 24-month restriction.
- No outdated transaction is stored.

### UC-07: Invalid transaction type

Action: Upload a row with an unknown transaction type.
Expected:
- Row is rejected.
- Allowed types are Invoice, Payment, Credit, Adjustment.
- Database remains unchanged for that row.

### UC-08: Negative or zero amount

Action: Upload Invoice and Payment rows with zero or negative amounts.
Expected:
- Rows are rejected.
- No negative balance or invalid transaction is persisted.

### UC-09: Decision Studio database comparison

Action: Select a seeded NeverAgain India client and evaluate one credit dispute.
Expected:
- Exposure uses DB totals for the selected client.
- Data-only and memory modes remain separate.
- Hindsight/Groq output is advisory and no financial transaction executes.

### UC-10: Human decision and verified outcome feedback loop

Action: Record an Approve-with-Conditions decision, then record a verified recovered outcome with UTR evidence.
Expected:
- Decision appears in pending decisions and historical decisions.
- Verified outcome creates a memory.
- Verified counts and client balances update in database-backed state.

## Automated Coverage

```bash
make test
```

Automated coverage includes:

- Seeder idempotency
- 6 NeverAgain India client records
- 288 transaction records
- Workspace DB bridge
- India client onboarding
- Duplicate code rejection
- Valid CSV import
- Duplicate transaction rejection
- Rolling 24-month date rejection

## Manual UI Evidence

Capture screenshots or browser notes for:

- Overview with database totals
- Client Intelligence onboarding phases
- Upload preview accepted/rejected counts
- Decision Studio data-only vs Hindsight comparison
- Memory Center verified outcome timeline
- Settings and reset action
