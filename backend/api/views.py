from django.shortcuts import render
import csv
import io
from datetime import date, timedelta
from decimal import Decimal
import uuid

from django.conf import settings
from django.core.management import call_command
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import ClientAccount, ClientInteraction, ClientObservation, DecisionRecord, HindsightIndexEvent, ImportBatch, LearningRecord, OutcomeRecord, TestSuiteRun, Transaction, WorkspaceSnapshot
from .services import GroqDecisionAdvisor, HindsightClient


def get_state():
    snapshot, _ = WorkspaceSnapshot.objects.get_or_create(key='default')
    return snapshot


def db_client_to_workspace(client):
    transactions = client.transactions.all().order_by('-transaction_date')
    invoices = transactions.filter(transaction_type='Invoice')
    payments = transactions.filter(transaction_type='Payment')
    invoiced = sum((row.amount_inr for row in invoices), Decimal('0'))
    collected = sum((row.amount_inr for row in payments), Decimal('0'))
    outstanding = max(Decimal('0'), invoiced - collected)

    overdue = Decimal('0')
    for invoice in invoices:
        if invoice.due_date and invoice.due_date < date.today():
            overdue += invoice.amount_inr
    overdue = min(outstanding, overdue)

    series = []
    month_names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    today = date.today()
    for offset in range(5, -1, -1):
        year = today.year
        month = today.month - offset
        while month <= 0:
            month += 12
            year -= 1
        month_invoices = sum((row.amount_inr for row in invoices.filter(transaction_date__year=year, transaction_date__month=month)), Decimal('0'))
        month_payments = sum((row.amount_inr for row in payments.filter(transaction_date__year=year, transaction_date__month=month)), Decimal('0'))
        month_outstanding = max(Decimal('0'), month_invoices - month_payments)
        series.append({
            'month': month_names[month - 1],
            'invoicedLakhs': float(month_invoices / Decimal('100000')),
            'collectedLakhs': float(month_payments / Decimal('100000')),
            'avgDelayDays': max(0, client.payment_terms_days - 5) if month_payments else client.payment_terms_days,
            'outstandingLakhs': float(month_outstanding / Decimal('100000')),
        })

    latest_payment = payments.first()
    invoice_preview = []
    for invoice in invoices[:8]:
        is_overdue = bool(invoice.due_date and invoice.due_date < date.today())
        invoice_preview.append({
            'invoiceId': invoice.transaction_id,
            'issueDate': invoice.transaction_date.strftime('%d %b %Y'),
            'dueDate': invoice.due_date.strftime('%d %b %Y') if invoice.due_date else '—',
            'amountInr': float(invoice.amount_inr),
            'statusLabel': 'Overdue' if is_overdue else 'Due',
            'statusTone': 'danger' if is_overdue else 'neutral',
        })

    ledger = []
    for row in transactions[:12]:
        ledger.append({
            'reference': row.transaction_id,
            'date': row.transaction_date.strftime('%d %b %Y'),
            'type': row.description or row.transaction_type,
            'amountInr': float(row.amount_inr),
            'isPayment': row.transaction_type == 'Payment',
            'settlementLabel': 'Cleared' if row.transaction_type == 'Payment' else ('Overdue' if row.due_date and row.due_date < date.today() else 'Due'),
            'settlementTone': 'success' if row.transaction_type == 'Payment' else ('danger' if row.due_date and row.due_date < date.today() else 'neutral'),
        })

    decisions = DecisionRecord.objects.filter(client_id=client.client_id).order_by('-created_at')
    historical = []
    for decision in decisions[:8]:
        historical.append({
            'decisionId': decision.decision_id,
            'actionTaken': f'{decision.choice}: {decision.decision_type}',
            'verifiedOutcome': 'Pending settlement verification',
            'outcomeTone': 'neutral',
            'date': decision.created_at.strftime('%d %b %Y'),
        })

    observations = []
    for observation in ClientObservation.objects.filter(client=client).order_by('-created_at')[:6]:
        observations.append({
            'id': f'obs-{observation.id}',
            'label': 'AI-VALIDATED OBSERVATION' if observation.is_verified else 'LEDGER OBSERVATION',
            'text': observation.observation,
            'refCode': f'OBS-{observation.billing_cycle}',
            'date': observation.created_at.strftime('%d %b %Y'),
            'tone': 'success' if observation.is_verified else 'warning',
        })
    for outcome in OutcomeRecord.objects.order_by('-created_at'):
        if client.name in outcome.related_decision:
            observations.append({
                'id': f'outcome-{outcome.memory_id}',
                'label': 'AI-VERIFIED OUTCOME' if outcome.is_verified else 'OUTCOME NEEDING EVIDENCE',
                'text': f'{outcome.actual_outcome}. {outcome.outcome_description}'.strip(),
                'refCode': outcome.memory_id,
                'date': outcome.created_at.strftime('%d %b %Y'),
                'tone': 'success' if outcome.is_verified else 'warning',
            })

    if not observations:
        observations.append({
            'id': f'ledger-{client.client_id}',
            'label': 'LEDGER BASELINE',
            'text': f'{client.name} has ₹{float(outstanding):,.0f} outstanding, ₹{float(overdue):,.0f} overdue, and a {client.payment_terms_days}-day standard payment term.',
            'refCode': 'LEDGER-AUTO',
            'date': date.today().strftime('%d %b %Y'),
            'tone': 'warning' if overdue > 0 else 'neutral',
        })

    initials = ''.join(part[0] for part in client.name.split()[:2]).upper()
    avg_delay = client.payment_terms_days if outstanding > 0 else max(0, client.payment_terms_days - 10)
    return {
        'id': client.client_id,
        'code': client.code,
        'initials': initials,
        'name': client.name,
        'riskLevel': client.risk_level,
        'monthlyBillingInr': float(invoiced / Decimal('24')) if invoiced else 0,
        'totalInvoicedInr': float(invoiced),
        'totalCollectedInr': float(collected),
        'outstandingInr': float(outstanding),
        'overdueInr': float(overdue),
        'avgDelayDays': avg_delay,
        'paymentTrend': 'Worsening' if client.risk_level == 'High Risk' else ('Stable' if client.risk_level == 'Low Risk' else 'Volatile'),
        'paymentTrendTone': 'danger' if client.risk_level == 'High Risk' else ('success' if client.risk_level == 'Low Risk' else 'warning'),
        'recommendedAction': 'Hold additional credit and verify ledger evidence' if client.risk_level == 'High Risk' else 'Continue monitored terms',
        'lastPaymentDate': latest_payment.transaction_date.strftime('%d %b %Y') if latest_payment else 'No payment recorded',
        'currentBillingCycle': date.today().strftime('%b %Y'),
        'series6m': series,
        'dnaObservations': observations[:8],
        'aiNextAction': {
            'summary': (
                f'Reconcile overdue invoices totaling ₹{float(overdue):,.0f} and attach a valid UTR or signed PO/UAT evidence before approving new exposure.'
                if overdue > 0 else
                'Continue monitored payment terms and retain ledger evidence for the next billing cycle.'
            ),
            'groundedRefs': [item['refCode'] for item in observations[:3]],
        },
        'invoices': invoice_preview,
        'ledger': ledger,
        'interactions': [{
            'id': f'int-{interaction.id}',
            'title': interaction.title,
            'summary': interaction.summary,
            'date': interaction.created_at.strftime('%d %b %Y'),
        } for interaction in ClientInteraction.objects.filter(client=client).order_by('-created_at')[:12]],
        'historicalDecisions': historical,
    }


@api_view(['GET', 'POST'])
def workspace(request):
    snapshot = get_state()
    if request.method == 'POST':
        snapshot.state = request.data
        snapshot.save(update_fields=['state', 'updated_at'])

    state = dict(snapshot.state or {})
    if not isinstance(state.get('clients'), list):
        state['clients'] = []

    state['clients'] = [
        db_client_to_workspace(client)
        for client in ClientAccount.objects.all().order_by('-created_at')
    ]
    db_outcomes = OutcomeRecord.objects.select_related().order_by('-created_at')
    state['memories'] = [{
        'id': outcome.memory_id,
        'clientId': next((client.client_id for client in ClientAccount.objects.all() if client.name in outcome.related_decision), ''),
        'clientName': next((client.name for client in ClientAccount.objects.all() if client.name in outcome.related_decision), 'NeverAgain Client'),
        'date': outcome.created_at.strftime('%d %b %Y'),
        'categories': ['successful' if outcome.is_verified else 'failed', 'client'],
        'badgeLabel': 'AI Verified Outcome' if outcome.is_verified else 'Verification Needed',
        'badgeTone': 'success' if outcome.is_verified else 'warning',
        'situation': outcome.related_decision,
        'decision': outcome.outcome_description,
        'outcome': outcome.actual_outcome,
        'lessonLearned': outcome.supporting_evidence,
        'isVerified': outcome.is_verified,
    } for outcome in db_outcomes]

    db_decisions = DecisionRecord.objects.order_by('-created_at')
    state['pendingDecisions'] = [{
        'id': decision.decision_id,
        'label': f'{decision.decision_id} — {decision.client_id} ({decision.decision_type})',
        'clientId': decision.client_id,
        'clientName': next((client.name for client in ClientAccount.objects.all() if client.client_id == decision.client_id), 'NeverAgain Client'),
        'decisionType': decision.decision_type,
        'choice': decision.choice,
        'proposedAmountInr': float(decision.proposed_amount_inr),
        'date': decision.created_at.strftime('%d %b %Y'),
    } for decision in db_decisions]
    learning_activity = []
    for outcome in db_outcomes[:8]:
        client_name = next((client.name for client in ClientAccount.objects.all() if client.name in outcome.related_decision), 'NeverAgain Client')
        learning_activity.append({
            'id': f'act-{outcome.memory_id}',
            'dotTone': 'success' if outcome.is_verified else 'warning',
            'titlePrefix': 'AI-verified outcome retained for ' if outcome.is_verified else 'Evidence needed for ',
            'clientName': client_name,
            'titleSuffix': '',
            'refCode': outcome.memory_id,
            'date': outcome.created_at.strftime('%d %b %Y'),
        })
    for event in HindsightIndexEvent.objects.select_related('client').order_by('-created_at')[:8]:
        learning_activity.append({
            'id': f'act-event-{event.id}',
            'dotTone': 'teal' if event.status.startswith('Synced') else 'warning',
            'titlePrefix': 'Billing cycle indexed for ',
            'clientName': event.client.name,
            'titleSuffix': f' ({event.billing_cycle})',
            'refCode': f'NA-HS-{event.billing_cycle}',
            'date': event.created_at.strftime('%d %b %Y'),
        })
    learning_activity.sort(key=lambda item: item['date'], reverse=True)
    state['learningActivity'] = learning_activity[:8]
    state.setdefault('uploadedPreviewRows', [])
    state.setdefault('previousImports', [])
    state.setdefault('experiencesRecalledCount', 0)
    state.setdefault('lessonsLearnedCount', 0)
    snapshot.state = state
    snapshot.save(update_fields=['state', 'updated_at'])
    return Response(state)


@api_view(['POST'])
def evaluate_decision(request):
    snapshot = get_state()
    state = snapshot.state or {}
    payload = request.data
    clients = state.get('clients') or []
    client = next((c for c in clients if c.get('id') == payload.get('clientId')), clients[0] if clients else {})
    memories = state.get('memories') or []
    open_outstanding = int(client.get('outstandingInr') or 0)
    proposed = max(0, int(payload.get('proposedAmountInr') or 0))
    total = open_outstanding + proposed
    config = state.get('settings') or {}
    cfo_threshold = int(config.get('cfoReviewThresholdInr') or 500000)
    delay_trigger = int(config.get('highRiskDelayTriggerDays') or 25)
    is_high = client.get('riskLevel') == 'High Risk' or int(client.get('avgDelayDays') or 0) >= delay_trigger
    is_medium = client.get('riskLevel') == 'Medium Risk'

    recalled = HindsightClient().recall(
        config.get('memoryBankNamespace', settings.HINDSIGHT_NAMESPACE),
        client.get('name', ''), payload.get('description', ''), memories,
    )
    groq = GroqDecisionAdvisor().evaluate(payload, recalled)
    hindsight_risk = groq.get('riskLevel') or (
        'High Risk (Escalated)' if is_high else
        ('Medium-High Risk' if is_medium and total >= cfo_threshold else
         ('Medium Risk' if is_medium else 'Low Risk'))
    )
    dna = client.get('dnaObservations') or []
    invoice_refs = [i.get('invoiceId') for i in (client.get('invoices') or [])[:2]]
    memory_refs = [d.get('refCode') for d in dna[:2]]

    return Response({
        'clientId': client.get('id'), 'clientName': client.get('name'),
        'openOutstandingInr': open_outstanding, 'proposedAmountInr': proposed,
        'totalExposureInr': total,
        'dataOnly': {
            'riskLevel': 'Medium Risk' if is_high else 'Low Risk',
            'riskTone': 'warning' if is_high else 'success',
            'riskSubtext': 'Based on current ledger only',
            'recommendedDecision': 'Approve Standard Credit' if is_high else 'Approve Request',
            'recommendedSubtext': 'Set 15-day automated reminder',
            'summaryBannerTitle': 'Data-Only Baseline (No Hindsight Memory)',
            'summaryBannerText': f"Evaluated only on ledger balances and {int(client.get('avgDelayDays') or 0)}-day average delay.",
            'currentDataObservations': [
                f"{int(client.get('overdueInr') or 0):,} INR overdue.",
                f"Average payment delay is {int(client.get('avgDelayDays') or 0)} days ({client.get('paymentTrend', '')}).",
            ],
            'relevantHistoricalExperiences': [],
            'successfulInterventions': {'text': 'No historical intervention playbook loaded in Data-Only mode.', 'ref': '—'},
            'failedInterventions': {'text': 'Historical failure patterns omitted in Data-Only baseline.', 'ref': '—'},
            'alternativeActions': 'Proceed only with standard terms and automated reminder.',
            'missingInformation': 'Historical commitment and dispute track record.',
            'evidenceReferences': [{'code': code, 'isMemory': False} for code in invoice_refs],
        },
        'hindsightMemory': {
            'riskLevel': hindsight_risk,
            'riskTone': 'danger' if is_high or 'High' in str(hindsight_risk) else ('warning' if is_medium or 'Medium' in str(hindsight_risk) else 'success'),
            'riskSubtext': groq.get('riskSubtext') or ('Escalated by organizational memory' if is_high else 'Calibrated by verified Memory'),
            'recommendedDecision': groq.get('recommendedDecision') or ('Approve with Conditions' if is_high else ('Approve with Milestone Check' if is_medium else 'Approve Standard Terms')),
            'recommendedSubtext': groq.get('recommendedSubtext') or 'Attach relevant evidence and sign-off packs',
            'summaryBannerTitle': 'What changed because of memory?',
            'summaryBannerText': groq.get('summaryBannerText') or f"Hindsight recalled prior patterns and commitments for {client.get('name', '')} before assessing the proposed commitment.",
            'currentDataObservations': [f"{int(client.get('overdueInr') or 0):,} INR overdue.", f"Total exposure reaches {total:,} INR."],
            'relevantHistoricalExperiences': [
                {'ref': m.get('refCode') or m.get('id') or 'MEMORY', 'text': m.get('text') or m.get('lessonLearned') or m.get('situation') or ''}
                for m in recalled[:3]
            ],
            'successfulInterventions': {
                'text': next((d.get('text') for d in dna if d.get('tone') == 'success'), client.get('aiNextAction', {}).get('summary', 'No successful intervention found.')),
                'ref': next((d.get('refCode') for d in dna if d.get('tone') == 'success'), '—'),
            },
            'failedInterventions': {
                'text': next((d.get('text') for d in dna if d.get('tone') == 'danger'), 'No failed intervention found.'),
                'ref': next((d.get('refCode') for d in dna if d.get('tone') == 'danger'), '—'),
            },
            'alternativeActions': groq.get('alternativeActions') or 'Hold delivery milestone until documentary sign-offs are complete.',
            'missingInformation': groq.get('missingInformation') or payload.get('additionalContext') or 'Written authorization and signed UAT confirmation.',
            'evidenceReferences': [{'code': code, 'isMemory': False} for code in invoice_refs] + [{'code': code, 'isMemory': True} for code in memory_refs],
        },
    })


@api_view(['GET'])
def list_decisions(request):
    data = []
    for decision in DecisionRecord.objects.order_by('-created_at'):
        client = ClientAccount.objects.filter(client_id=decision.client_id).first()
        client_name = client.name if client else 'NeverAgain Client'
        data.append({
            'id': decision.decision_id,
            'label': f'{decision.decision_id} — {client_name} ({decision.decision_type})',
            'clientId': decision.client_id,
            'clientName': client_name,
            'decisionType': decision.decision_type,
            'choice': decision.choice,
            'proposedAmountInr': float(decision.proposed_amount_inr),
            'date': decision.created_at.strftime('%d %b %Y'),
        })
    return Response(data)


@api_view(['POST'])
def record_decision(request):
    snapshot = get_state()
    state = snapshot.state or {}
    payload = request.data
    clients = state.get('clients') or [{}]
    client = next((c for c in clients if c.get('id') == payload.get('clientId')), clients[0])
    sequence = 95 + len(state.get('pendingDecisions') or [])
    decision_id = f'DEC-2026-0{sequence}'
    DecisionRecord.objects.create(decision_id=decision_id, client_id=client.get('id', ''), decision_type=payload.get('decisionType', ''), choice=payload.get('choice', ''), proposed_amount_inr=Decimal(str(payload.get('proposedAmountInr') or 0)))
    pending = {'id': decision_id, 'label': f"{decision_id} — {client.get('name')} ({payload.get('decisionType')})", 'clientId': client.get('id'), 'clientName': client.get('name'), 'decisionType': payload.get('decisionType'), 'choice': payload.get('choice'), 'proposedAmountInr': int(payload.get('proposedAmountInr') or 0), 'date': date.today().strftime('%d %b %Y')}
    state['pendingDecisions'] = [pending] + state.get('pendingDecisions', [])
    state['experiencesRecalledCount'] = int(state.get('experiencesRecalledCount') or 0) + 2
    snapshot.state = state
    snapshot.save(update_fields=['state', 'updated_at'])
    return Response({'decisionId': decision_id, 'state': state})


@api_view(['POST'])
def record_outcome(request):
    snapshot = get_state()
    state = snapshot.state or {}
    payload = request.data
    verified = str(payload.get('verificationStatus', '')).startswith('Verified')
    index = 149 + len(state.get('memories') or [])
    memory_id = f'EXP-2026-{index}' if verified else f"OBS-2026-{40 + len(state.get('memories') or [])}"
    clients = state.get('clients') or [{}]
    matched = next((c for c in clients if payload.get('relatedDecisionLabel', '').find(c.get('name', '')) >= 0), clients[0])
    success = payload.get('actualOutcome') in ('Recovered in full', 'Partial recovery')
    amount = Decimal(str(payload.get('amountRecoveredInr') or 0))
    memory = {'id': memory_id, 'clientId': matched.get('id'), 'clientName': matched.get('name'), 'date': date.today().strftime('%d %b %Y'), 'categories': (['successful' if success else 'failed', 'client'] if verified else ['org']), 'badgeLabel': 'Verified Outcome' if verified else 'Unverified Observation', 'badgeTone': ('success' if success else 'danger') if verified else 'warning', 'situation': payload.get('relatedDecisionLabel', '').split('—')[0].strip(), 'decision': payload.get('actualOutcome'), 'outcome': f"{payload.get('outcomeDescription', '')} ({payload.get('financialImpact', '')})", 'lessonLearned': f"Verified ledger evidence ({payload.get('supportingEvidence', '')}) confirms {payload.get('actualOutcome', '').lower()}." if verified else None, 'statusNote': None if verified else 'Pending ledger / UTR verification before promotion to verified memory.', 'isVerified': verified}
    HindsightClient().retain(state.get('settings', {}).get('memoryBankNamespace', settings.HINDSIGHT_NAMESPACE), memory)
    OutcomeRecord.objects.create(memory_id=memory_id, related_decision=payload.get('relatedDecisionLabel', ''), actual_outcome=payload.get('actualOutcome', ''), amount_recovered_inr=amount, is_verified=verified, supporting_evidence=payload.get('supportingEvidence', ''), outcome_description=payload.get('outcomeDescription', ''))
    state['memories'] = [memory] + state.get('memories', [])
    if verified:
        state['lessonsLearnedCount'] = int(state.get('lessonsLearnedCount') or 0) + 1
    for client in state.get('clients', []):
        if client.get('id') == matched.get('id') and verified and success:
            recovered = min(int(amount), int(client.get('overdueInr') or 0))
            client['totalCollectedInr'] = int(client.get('totalCollectedInr') or 0) + recovered
            client['outstandingInr'] = max(0, int(client.get('outstandingInr') or 0) - recovered)
            client['overdueInr'] = max(0, int(client.get('overdueInr') or 0) - recovered)
    snapshot.state = state
    snapshot.save(update_fields=['state', 'updated_at'])
    return Response({'memoryId': memory_id, 'state': state})


@api_view(['POST'])
def stage_csv(request):
    file = request.FILES.get('file')
    if not file:
        return Response({'detail': 'CSV file is required.'}, status=400)
    reader = csv.DictReader(io.StringIO(file.read().decode('utf-8-sig')))
    seen = set()
    preview = []
    accepted = duplicate = invalid = missing = total = 0
    for index, row in enumerate(reader):
        total = index + 1
        invoice_id = (row.get('invoiceId') or row.get('invoice_id') or row.get('invoice') or f'ROW-{index + 1}').strip()
        client_name = (row.get('clientName') or row.get('client_name') or row.get('client') or '').strip()
        due_date = (row.get('dueDate') or row.get('due_date') or '').strip()
        try:
            amount = int(float((row.get('amountInr') or row.get('amount') or '0').replace(',', '').replace('₹', '') or 0))
        except ValueError:
            amount = 0
        if not client_name:
            missing += 1
            preview.append({'invoiceId': invoice_id, 'clientName': '— (Missing)', 'dueDate': due_date or '—', 'amountInr': amount, 'validationStatus': 'Missing Required Client', 'statusTone': 'danger', 'isMissingClient': True})
        elif invoice_id in seen:
            duplicate += 1
            preview.append({'invoiceId': invoice_id, 'clientName': client_name, 'dueDate': due_date, 'amountInr': amount, 'validationStatus': 'Duplicate Invoice ID', 'statusTone': 'danger'})
        else:
            try:
                date.fromisoformat(due_date)
                valid_date = True
            except ValueError:
                valid_date = False
            if not valid_date:
                invalid += 1
                preview.append({'invoiceId': invoice_id, 'clientName': client_name, 'dueDate': due_date, 'amountInr': amount, 'validationStatus': 'Invalid Date Warning', 'statusTone': 'warning', 'hasInvalidDate': True})
            else:
                accepted += 1
                preview.append({'invoiceId': invoice_id, 'clientName': client_name, 'dueDate': due_date, 'amountInr': amount, 'validationStatus': 'Accepted', 'statusTone': 'success'})
        seen.add(invoice_id)

    rejected = duplicate + invalid + missing
    snapshot = get_state()
    state = snapshot.state or {}
    state.update({'stagedFileName': file.name, 'stagedRowCount': total, 'acceptedCount': accepted, 'rejectedCount': rejected, 'duplicateIdsCount': duplicate, 'invalidDatesCount': invalid, 'missingValuesCount': missing, 'uploadedPreviewRows': preview[:8]})
    snapshot.state = state
    snapshot.save(update_fields=['state', 'updated_at'])
    return Response({'fileName': file.name, 'totalRows': total, 'acceptedCount': accepted, 'rejectedCount': rejected, 'duplicateIdsCount': duplicate, 'invalidDatesCount': invalid, 'missingValuesCount': missing, 'previewRows': preview[:8]})
def test_suite_event_payload(run, event=None):
    events = HindsightIndexEvent.objects.filter(run=run).order_by('created_at')
    return {
        'runId': run.run_id,
        'status': run.status,
        'totalSteps': run.total_steps,
        'completedSteps': run.completed_steps,
        'progressPct': round((run.completed_steps / run.total_steps * 100) if run.total_steps else 0, 1),
        'latestEvent': {
            'clientName': event.client.name,
            'clientCode': event.client.code,
            'billingCycle': event.billing_cycle,
            'status': event.status,
            'invoicesIndexed': event.invoices_indexed,
            'paymentsIndexed': event.payments_indexed,
            'hindsight': event.hindsight_result,
            'recall': event.recall_result,
            'aiValidation': event.ai_validation_result,
        } if event else None,
        'events': [{
            'clientName': item.client.name,
            'clientCode': item.client.code,
            'billingCycle': item.billing_cycle,
            'status': item.status,
            'invoicesIndexed': item.invoices_indexed,
            'paymentsIndexed': item.payments_indexed,
            'hindsight': item.hindsight_result,
            'recall': item.recall_result,
            'aiValidation': item.ai_validation_result,
        } for item in events],
    }


@api_view(['POST'])
def start_test_suite(request):
    HindsightIndexEvent.objects.all().delete()
    TestSuiteRun.objects.all().delete()
    run = TestSuiteRun.objects.create(
        run_id=f"NA-SUIT-{uuid.uuid4().hex[:8].upper()}",
        status='Ready',
        total_steps=ClientAccount.objects.filter(country='India').count() * 24,
    )
    return Response(test_suite_event_payload(run))


@api_view(['POST'])
def next_test_suite_step(request):
    run = TestSuiteRun.objects.filter(status__in=['Ready', 'Running']).order_by('-started_at').first()
    if not run:
        run = TestSuiteRun.objects.create(
            run_id=f"NA-SUIT-{uuid.uuid4().hex[:8].upper()}",
            status='Ready',
            total_steps=ClientAccount.objects.filter(country='India').count() * 24,
        )

    if run.completed_steps >= run.total_steps:
        run.status = 'Completed'
        run.completed_at = timezone.now()
        run.save(update_fields=['status', 'completed_at'])
        return Response(test_suite_event_payload(run))

    clients = list(ClientAccount.objects.filter(country='India').order_by('code'))
    if not clients:
        run.status = 'Blocked'
        run.save(update_fields=['status'])
        return Response(test_suite_event_payload(run), status=400)

    step = run.completed_steps
    client = clients[step // 24]
    cycle_offset = step % 24
    year = 2025 + cycle_offset // 12
    month = cycle_offset % 12 + 1
    billing_cycle = f"{year}-{month:02d}"

    invoice_date = date(year, month, 10)
    due_date = invoice_date + timedelta(days=client.payment_terms_days)
    base_amount = Decimal(str(240000 + (step % 24) * 5000 + (step // 24) * 12500))
    invoice_id = f"NA-SUITE-{client.code}-{billing_cycle}-INV"
    payment_id = f"NA-SUITE-{client.code}-{billing_cycle}-PAY"

    invoice, _ = Transaction.objects.update_or_create(
        transaction_id=invoice_id,
        defaults={'client': client, 'transaction_type': 'Invoice', 'transaction_date': invoice_date, 'due_date': due_date, 'amount_inr': base_amount, 'reference': f'PO-{client.code}-{billing_cycle}', 'description': f'NeverAgain incremental billing cycle {billing_cycle}'},
    )
    payment_amount = base_amount * (Decimal('0.55') if client.risk_level == 'High Risk' else (Decimal('0.80') if client.risk_level == 'Medium Risk' else Decimal('0.95')))
    payment, _ = Transaction.objects.update_or_create(
        transaction_id=payment_id,
        defaults={'client': client, 'transaction_type': 'Payment', 'transaction_date': min(date.today(), due_date - timedelta(days=5)), 'due_date': None, 'amount_inr': payment_amount.quantize(Decimal('1')), 'reference': f'UTR-{client.code}-{billing_cycle}', 'description': f'NeverAgain incremental settlement for {billing_cycle}'},
    )

    ai_validation = GroqDecisionAdvisor().validate_billing_cycle({
        'clientName': client.name,
        'clientRiskLevel': client.risk_level,
        'billingCycle': billing_cycle,
        'invoiceId': invoice.transaction_id,
        'invoiceAmount': float(base_amount),
        'paymentId': payment.transaction_id,
        'paymentAmount': float(payment.amount_inr),
        'paymentReference': payment.reference,
        'observation': f'Billing cycle {billing_cycle} was indexed with invoice and payment activity.',
        'lesson': f'NeverAgain observed {client.risk_level} payment behavior for {billing_cycle}.',
    })
    ai_verified = bool(ai_validation.get('verified'))

    memory = {
        'id': f"NA-INDEX-{client.code}-{billing_cycle}",
        'clientName': client.name,
        'situation': f"Billing cycle {billing_cycle} was indexed with invoice and payment activity.",
        'decision': f"Invoice {invoice.transaction_id} and payment {payment.transaction_id} loaded incrementally.",
        'outcome': f"Invoice ₹{base_amount:,.0f}; settlement ₹{payment.amount_inr:,.0f}.",
        'lessonLearned': ai_validation.get('lesson') or f"NeverAgain observed {client.risk_level} payment behavior for {billing_cycle}.",
        'isVerified': ai_verified,
    }
    namespace = getattr(settings, 'HINDSIGHT_NAMESPACE', 'NeverAgain')
    hindsight_result = HindsightClient().retain(namespace, memory)
    recalled = HindsightClient().recall(namespace, client.name, f"Incremental billing cycle {billing_cycle} payment behavior", [])

    event = HindsightIndexEvent.objects.create(
        run=run,
        client=client,
        billing_cycle=billing_cycle,
        status='Indexed' if hindsight_result.get('retained') else 'Indexed locally',
        invoices_indexed=1,
        payments_indexed=1,
        hindsight_result=hindsight_result,
        recall_result={'results': recalled[:3]},
        ai_validation_result=ai_validation,
    )
    run.status = 'Running'
    run.completed_steps += 1
    if run.completed_steps >= run.total_steps:
        run.status = 'Completed'
        run.completed_at = timezone.now()
    run.save(update_fields=['status', 'completed_steps', 'completed_at'])

    return Response(test_suite_event_payload(run, event))


def create_cycle_interactions(client, billing_cycle, invoice, payment, ai_validation):
    verified = bool(ai_validation.get('verified'))
    interactions = [
        (
            f'Invoice issued · {billing_cycle}',
            f'{client.name} received invoice {invoice.transaction_id} for ₹{invoice.amount_inr:,.0f}; it was assigned the billing-cycle review record.',
        ),
        (
            f'Settlement follow-up · {billing_cycle}',
            f'NeverAgain checked payment reference {payment.reference} and followed up for UTR, PO, or UAT evidence before promotion to verified memory.' if not verified else
            f'NeverAgain validated payment reference {payment.reference} and reconciliation evidence for the billing cycle.',
        ),
        (
            f'Settlement reconciled · {billing_cycle}',
            f'Invoice settlement is ₹{payment.amount_inr:,.0f} against ₹{invoice.amount_inr:,.0f}; AI status: {"verified" if verified else "needs evidence"}.',
        ),
    ]
    for title, summary in interactions:
        ClientInteraction.objects.get_or_create(
            client=client,
            billing_cycle=billing_cycle,
            title=title,
            defaults={'summary': summary},
        )


@api_view(['GET'])
def data_loading_status(request):
    clients = []
    for client in ClientAccount.objects.filter(country='India').order_by('code'):
        cycles = []
        transactions = client.transactions.all()
        loaded_cycles = sorted({row.transaction_date.strftime('%Y-%m') for row in transactions.filter(transaction_id__startswith='NA-SUITE-')})
        for year in (2025, 2026):
            for month in range(1, 13):
                cycle = f'{year}-{month:02d}'
                cycles.append({
                    'billingCycle': cycle,
                    'loaded': cycle in loaded_cycles,
                    'invoiceCount': client.transactions.filter(transaction_type='Invoice', transaction_date__year=year, transaction_date__month=month).count(),
                    'paymentCount': client.transactions.filter(transaction_type='Payment', transaction_date__year=year, transaction_date__month=month).count(),
                })
        clients.append({
            'clientId': client.client_id,
            'clientCode': client.code,
            'clientName': client.name,
            'riskLevel': client.risk_level,
            'loadedCycles': len(loaded_cycles),
            'transactionCount': client.transactions.count(),
            'observationCount': client.observations.count(),
            'interactionCount': client.interactions.count(),
            'decisionCount': DecisionRecord.objects.filter(client_id=client.client_id).count(),
            'outcomeCount': OutcomeRecord.objects.filter(related_decision__contains=client.name).count(),
            'learningCount': client.learning_records.count(),
            'hindsightEventCount': client.index_events.count(),
            'hindsightSyncedCount': client.index_events.filter(status__startswith='Synced').count(),
            'cycles': cycles,
        })

    latest_events = HindsightIndexEvent.objects.select_related('client').order_by('-created_at')[:20]
    return Response({
        'status': 'Ready' if clients else 'No clients loaded',
        'clientCount': len(clients),
        'totalLoadedCycles': sum(c['loadedCycles'] for c in clients),
        'hindsight': {
            'status': 'Configured' if getattr(settings, 'HINDSIGHT_API_KEY', '') else 'Local fallback',
            'namespace': getattr(settings, 'HINDSIGHT_NAMESPACE', 'NeverAgain'),
            'indexedEvents': HindsightIndexEvent.objects.count(),
            'syncedEvents': HindsightIndexEvent.objects.filter(status__startswith='Synced').count(),
            'localFallbackEvents': HindsightIndexEvent.objects.exclude(status__startswith='Synced').count(),
            'observationCount': ClientObservation.objects.count(),
            'interactionCount': ClientInteraction.objects.count(),
            'decisionCount': DecisionRecord.objects.count(),
            'outcomeCount': OutcomeRecord.objects.count(),
            'learningCount': LearningRecord.objects.count(),
            'aiValidatedEvents': HindsightIndexEvent.objects.filter(ai_validation_result__verified=True).count(),
            'latest': [{
                'clientName': event.client.name,
                'billingCycle': event.billing_cycle,
                'status': event.status,
                'hindsight': event.hindsight_result,
                'recall': event.recall_result,
                'aiValidation': event.ai_validation_result,
            } for event in latest_events],
        },
        'clients': clients,
    })


@api_view(['POST'])
def load_billing_cycle(request):
    client_id = str(request.data.get('clientId', '')).strip()
    billing_cycle = str(request.data.get('billingCycle', '')).strip()
    try:
        client = ClientAccount.objects.get(client_id=client_id)
    except ClientAccount.DoesNotExist:
        return Response({'detail': 'NeverAgain client was not found.'}, status=404)
    try:
        year_text, month_text = billing_cycle.split('-')
        year = int(year_text)
        month = int(month_text)
        invoice_date = date(year, month, 10)
    except (ValueError, AttributeError):
        return Response({'detail': 'Billing cycle must use YYYY-MM.'}, status=400)

    due_date = invoice_date + timedelta(days=client.payment_terms_days)
    invoice_id = f'NA-SUITE-{client.code}-{billing_cycle}-INV'
    if client.transactions.filter(transaction_id=invoice_id).exists():
        return Response({'detail': f'{billing_cycle} is already loaded for {client.name}.', 'alreadyLoaded': True, 'billingCycle': billing_cycle}, status=409)
    existing_invoice = client.transactions.filter(transaction_type='Invoice', transaction_date__year=year, transaction_date__month=month).first()
    base_amount = existing_invoice.amount_inr if existing_invoice else Decimal(str(240000 + (month * 5000) + (year - 2025) * 60000))
    payment_id = f'NA-SUITE-{client.code}-{billing_cycle}-PAY'

    invoice, _ = Transaction.objects.update_or_create(
        transaction_id=invoice_id,
        defaults={'client': client, 'transaction_type': 'Invoice', 'transaction_date': invoice_date, 'due_date': due_date, 'amount_inr': base_amount, 'reference': f'PO-{client.code}-{billing_cycle}', 'description': f'NeverAgain incremental billing cycle {billing_cycle}'},
    )
    payment_ratio = Decimal('0.55') if client.risk_level == 'High Risk' else (Decimal('0.80') if client.risk_level == 'Medium Risk' else Decimal('0.95'))
    payment_amount = (base_amount * payment_ratio).quantize(Decimal('1'))
    payment, _ = Transaction.objects.update_or_create(
        transaction_id=payment_id,
        defaults={'client': client, 'transaction_type': 'Payment', 'transaction_date': min(date.today(), due_date - timedelta(days=5)), 'due_date': None, 'amount_inr': payment_amount, 'reference': f'UTR-{client.code}-{billing_cycle}', 'description': f'NeverAgain incremental settlement for {billing_cycle}'},
    )

    ai_validation = GroqDecisionAdvisor().validate_billing_cycle({
        'clientName': client.name,
        'clientRiskLevel': client.risk_level,
        'billingCycle': billing_cycle,
        'invoiceId': invoice.transaction_id,
        'invoiceAmount': float(base_amount),
        'paymentId': payment.transaction_id,
        'paymentAmount': float(payment.amount_inr),
        'paymentReference': payment.reference,
        'observation': f'{client.name} loaded invoice and settlement activity for {billing_cycle}.',
        'lesson': f'NeverAgain observed {client.risk_level} payment behavior and a settlement ratio of {payment.amount_inr / base_amount:.2f}.',
    })
    ai_verified = bool(ai_validation.get('verified'))

    validated_observation = ai_validation.get('observation') or f'{client.name} loaded invoice and settlement activity for {billing_cycle}.'
    validated_lesson = ai_validation.get('lesson') or f'NeverAgain observed {client.risk_level} payment behavior and a settlement ratio of {payment.amount_inr / base_amount:.2f}.'

    ClientObservation.objects.update_or_create(
        client=client, billing_cycle=billing_cycle,
        defaults={'observation': validated_observation, 'is_verified': ai_verified},
    )
    create_cycle_interactions(client, billing_cycle, invoice, payment, ai_validation)
    decision_id = f'NA-CYCLE-{client.code}-{billing_cycle}'
    DecisionRecord.objects.update_or_create(
        decision_id=decision_id,
        defaults={'client_id': client.client_id, 'decision_type': 'Review billing cycle', 'choice': 'Monitor settlement', 'proposed_amount_inr': base_amount},
    )
    OutcomeRecord.objects.update_or_create(
        memory_id=f'NA-OUTCOME-{client.code}-{billing_cycle}',
        defaults={'related_decision': f'{decision_id} — {client.name}', 'actual_outcome': f'Settlement loaded: ₹{payment.amount_inr:,.0f}', 'amount_recovered_inr': payment.amount_inr, 'is_verified': ai_verified, 'supporting_evidence': f"{payment.reference} · AI: {ai_validation.get('reason', 'Validated locally')}", 'outcome_description': f"Billing cycle {billing_cycle} invoice and payment reconciliation; confidence {float(ai_validation.get('confidence') or 0):.0%}."},
    )
    LearningRecord.objects.update_or_create(
        client=client, billing_cycle=billing_cycle,
        defaults={'lesson': validated_lesson, 'is_verified': ai_verified},
    )

    memory = {
        'id': f'NA-INDEX-{client.code}-{billing_cycle}',
        'clientName': client.name,
        'situation': f'Billing cycle {billing_cycle} was loaded with invoice and payment activity.',
        'decision': f'Invoice {invoice.transaction_id} and payment {payment.transaction_id} loaded.',
        'outcome': f'Invoice ₹{base_amount:,.0f}; settlement ₹{payment.amount_inr:,.0f}.',
        'lessonLearned': validated_lesson,
        'isVerified': ai_verified,
    }
    namespace = getattr(settings, 'HINDSIGHT_NAMESPACE', 'NeverAgain')
    hindsight_result = HindsightClient().retain(namespace, memory)
    recalled = HindsightClient().recall(namespace, client.name, f'Billing cycle {billing_cycle} payment behavior and outstanding invoices', [])

    run = TestSuiteRun.objects.order_by('-started_at').first()
    if not run:
        run = TestSuiteRun.objects.create(run_id=f'NA-LOAD-{uuid.uuid4().hex[:8].upper()}', status='Ready', total_steps=24)
    event = HindsightIndexEvent.objects.create(
        run=run,
        client=client,
        billing_cycle=billing_cycle,
        status='Synced' if hindsight_result.get('retained') else 'Database loaded; Hindsight local fallback',
        invoices_indexed=1,
        payments_indexed=1,
        hindsight_result=hindsight_result,
        recall_result={'results': recalled[:3]},
        ai_validation_result=ai_validation,
    )
    run.status = 'Loading'
    run.completed_steps = HindsightIndexEvent.objects.filter(run=run).count()
    run.save(update_fields=['status', 'completed_steps'])

    status_response = data_loading_status(getattr(request, '_request', request))
    return Response({
        'loaded': True,
        'clientName': client.name,
        'billingCycle': billing_cycle,
        'invoiceId': invoice.transaction_id,
        'paymentId': payment.transaction_id,
        'hindsightStatus': event.status,
        'aiValidation': ai_validation,
        'hindsight': hindsight_result,
        'recall': {'results': recalled[:3]},
        'status': status_response.data,
    })


@api_view(['POST'])
def load_all_billing_cycles(request):
    client_id = str(request.data.get('clientId', '')).strip()
    try:
        client = ClientAccount.objects.get(client_id=client_id)
    except ClientAccount.DoesNotExist:
        return Response({'detail': 'NeverAgain client was not found.'}, status=404)

    run = TestSuiteRun.objects.order_by('-started_at').first()
    if not run:
        run = TestSuiteRun.objects.create(run_id=f'NA-FULL-{uuid.uuid4().hex[:8].upper()}', status='Ready', total_steps=24)

    loaded = 0
    skipped = 0
    namespace = getattr(settings, 'HINDSIGHT_NAMESPACE', 'NeverAgain')

    for year in (2025, 2026):
        for month in range(1, 13):
            billing_cycle = f'{year}-{month:02d}'
            invoice_id = f'NA-SUITE-{client.code}-{billing_cycle}-INV'
            payment_id = f'NA-SUITE-{client.code}-{billing_cycle}-PAY'
            if client.transactions.filter(transaction_id=invoice_id).exists():
                skipped += 1
                continue

            invoice_date = date(year, month, 10)
            due_date = invoice_date + timedelta(days=client.payment_terms_days)
            base_amount = Decimal(str(240000 + (month * 5000) + (year - 2025) * 60000))
            invoice = Transaction.objects.create(
                transaction_id=invoice_id, client=client, transaction_type='Invoice',
                transaction_date=invoice_date, due_date=due_date, amount_inr=base_amount,
                reference=f'PO-{client.code}-{billing_cycle}', description=f'NeverAgain incremental billing cycle {billing_cycle}',
            )
            payment_ratio = Decimal('0.55') if client.risk_level == 'High Risk' else (Decimal('0.80') if client.risk_level == 'Medium Risk' else Decimal('0.95'))
            payment_amount = (base_amount * payment_ratio).quantize(Decimal('1'))
            payment = Transaction.objects.create(
                transaction_id=payment_id, client=client, transaction_type='Payment',
                transaction_date=min(date.today(), due_date - timedelta(days=5)), amount_inr=payment_amount,
                reference=f'UTR-{client.code}-{billing_cycle}', description=f'NeverAgain incremental settlement for {billing_cycle}',
            )

            ai_validation = GroqDecisionAdvisor().validate_billing_cycle({
                'clientName': client.name,
                'clientRiskLevel': client.risk_level,
                'billingCycle': billing_cycle,
                'invoiceId': invoice.transaction_id,
                'invoiceAmount': float(base_amount),
                'paymentId': payment.transaction_id,
                'paymentAmount': float(payment.amount_inr),
                'paymentReference': payment.reference,
                'observation': f'{client.name} loaded full-cycle invoice and settlement activity for {billing_cycle}.',
                'lesson': f'NeverAgain observed {client.risk_level} payment behavior and a settlement ratio of {payment.amount_inr / base_amount:.2f}.',
            })
            ai_verified = bool(ai_validation.get('verified'))
            validated_observation = ai_validation.get('observation') or f'{client.name} loaded full-cycle invoice and settlement activity for {billing_cycle}.'
            validated_lesson = ai_validation.get('lesson') or f'NeverAgain observed {client.risk_level} payment behavior and a settlement ratio of {payment.amount_inr / base_amount:.2f}.'

            ClientObservation.objects.update_or_create(client=client, billing_cycle=billing_cycle, defaults={'observation': validated_observation, 'is_verified': ai_verified})
            create_cycle_interactions(client, billing_cycle, invoice, payment, ai_validation)
            decision_id = f'NA-CYCLE-{client.code}-{billing_cycle}'
            DecisionRecord.objects.update_or_create(decision_id=decision_id, defaults={'client_id': client.client_id, 'decision_type': 'Review billing cycle', 'choice': 'Monitor settlement', 'proposed_amount_inr': base_amount})
            OutcomeRecord.objects.update_or_create(memory_id=f'NA-OUTCOME-{client.code}-{billing_cycle}', defaults={'related_decision': f'{decision_id} — {client.name}', 'actual_outcome': f'Settlement loaded: ₹{payment.amount_inr:,.0f}', 'amount_recovered_inr': payment.amount_inr, 'is_verified': ai_verified, 'supporting_evidence': f"{payment.reference} · AI: {ai_validation.get('reason', 'Validated locally')}", 'outcome_description': f"Billing cycle {billing_cycle} invoice and payment reconciliation; confidence {float(ai_validation.get('confidence') or 0):.0%}."})
            LearningRecord.objects.update_or_create(client=client, billing_cycle=billing_cycle, defaults={'lesson': validated_lesson, 'is_verified': ai_verified})

            memory = {'id': f'NA-FULL-{client.code}-{billing_cycle}', 'clientName': client.name, 'situation': f'Billing cycle {billing_cycle} was loaded in the full NeverAgain cycle action.', 'decision': f'Invoice {invoice.transaction_id} and payment {payment.transaction_id} loaded.', 'outcome': f'Invoice ₹{base_amount:,.0f}; settlement ₹{payment.amount_inr:,.0f}.', 'lessonLearned': f'NeverAgain observed {client.risk_level} payment behavior for {billing_cycle}.', 'isVerified': client.risk_level != 'High Risk'}
            hindsight_result = HindsightClient().retain(namespace, memory)
            recalled = HindsightClient().recall(namespace, client.name, f'Billing cycle {billing_cycle} full-cycle payment behavior', [])
            event, _ = HindsightIndexEvent.objects.get_or_create(run=run, client=client, billing_cycle=billing_cycle, defaults={'status': 'Synced' if hindsight_result.get('retained') else 'Database loaded; Hindsight local fallback', 'invoices_indexed': 1, 'payments_indexed': 1, 'hindsight_result': hindsight_result, 'recall_result': {'results': recalled[:3]}, 'ai_validation_result': ai_validation})
            loaded += 1

    run.completed_steps = HindsightIndexEvent.objects.filter(run=run).count()
    run.status = 'Completed'
    run.save(update_fields=['status', 'completed_steps'])
    status_response = data_loading_status(getattr(request, '_request', request))
    return Response({'loaded': True, 'clientName': client.name, 'loadedCycles': loaded, 'skippedCycles': skipped, 'status': status_response.data})


@api_view(['GET'])
def test_suite_status(request):
    run = TestSuiteRun.objects.order_by('-started_at').first()
    if not run:
        return Response({'runId': None, 'status': 'Not started', 'totalSteps': 0, 'completedSteps': 0, 'progressPct': 0, 'latestEvent': None, 'events': []})
    event = HindsightIndexEvent.objects.filter(run=run).order_by('-created_at').first()
    return Response(test_suite_event_payload(run, event))


@api_view(['POST'])
def reset_neveragain(request):
    call_command('seed_realistic_data', clear=True)
    snapshot = get_state()
    snapshot.state = {}
    snapshot.save(update_fields=['state', 'updated_at'])
    return Response({'status': 'NeverAgain data reset and restored', 'clients': ClientAccount.objects.count()})


@api_view(['GET'])
def integration_status(request):
    groq_ready = bool(getattr(settings, 'GROQ_API_KEY', ''))
    hindsight_ready = bool(getattr(settings, 'HINDSIGHT_API_KEY', '')) and bool(getattr(settings, 'HINDSIGHT_API_URL', ''))
    return Response({
        'groq': {'status': 'configured' if groq_ready else 'missing-key', 'model': getattr(settings, 'GROQ_MODEL', '')},
        'hindsight': {'status': 'configured' if hindsight_ready else 'missing-key', 'namespace': getattr(settings, 'HINDSIGHT_NAMESPACE', '')},
    })


@api_view(['GET'])
def list_clients(request):
    data = []
    for client in ClientAccount.objects.order_by('-created_at'):
        transactions = client.transactions.order_by('-transaction_date')
        invoices = transactions.filter(transaction_type='Invoice')
        payments = transactions.filter(transaction_type='Payment')
        invoiced = sum((row.amount_inr for row in invoices), Decimal('0'))
        collected = sum((row.amount_inr for row in payments), Decimal('0'))
        outstanding = sum((row.amount_inr for row in invoices), Decimal('0')) - collected
        data.append({
            'clientId': client.client_id,
            'code': client.code,
            'name': client.name,
            'industry': client.industry,
            'country': client.country,
            'creditLimitInr': float(client.credit_limit_inr),
            'paymentTermsDays': client.payment_terms_days,
            'riskLevel': client.risk_level,
            'active': client.active,
            'totalInvoicedInr': float(invoiced),
            'totalCollectedInr': float(collected),
            'outstandingInr': max(0.0, float(outstanding)),
            'transactionCount': transactions.count(),
        })
    return Response(data)


@api_view(['POST'])
def onboard_client(request):
    payload = request.data
    name = str(payload.get('name', '')).strip()
    code = str(payload.get('code', '')).strip().upper()
    if not name:
        return Response({'detail': 'Client name is required.'}, status=400)
    if not code:
        code = f"CL-{uuid.uuid4().hex[:6].upper()}"
    if ClientAccount.objects.filter(code=code).exists():
        return Response({'detail': 'Client code already exists.'}, status=409)

    client = ClientAccount.objects.create(
        client_id=f"client-{uuid.uuid4().hex[:12]}", code=code, name=name,
        industry=str(payload.get('industry', '')).strip(), country=str(payload.get('country', 'India')).strip() or 'India',
        credit_limit_inr=Decimal(str(payload.get('creditLimitInr') or 0)),
        payment_terms_days=max(0, int(payload.get('paymentTermsDays') or 30)),
        risk_level=str(payload.get('riskLevel') or 'Low Risk'),
    )
    return Response({
        'clientId': client.client_id, 'code': client.code, 'name': client.name,
        'industry': client.industry, 'country': client.country,
        'creditLimitInr': float(client.credit_limit_inr), 'paymentTermsDays': client.payment_terms_days,
        'riskLevel': client.risk_level, 'active': True, 'transactionCount': 0,
    }, status=201)


@api_view(['POST'])
def import_transactions(request):
    client_id = str(request.data.get('clientId', '')).strip()
    try:
        client = ClientAccount.objects.get(client_id=client_id)
    except ClientAccount.DoesNotExist:
        return Response({'detail': 'Client was not found.'}, status=404)

    file = request.FILES.get('file')
    if not file:
        return Response({'detail': 'Transaction CSV is required.'}, status=400)

    reader = csv.DictReader(io.StringIO(file.read().decode('utf-8-sig')))
    required = {'transactionId', 'transactionType', 'transactionDate', 'amountInr'}
    if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
        return Response({'detail': 'CSV must include transactionId, transactionType, transactionDate and amountInr.'}, status=400)

    today = date.today()
    oldest_allowed = date(today.year - 2, today.month, today.day)
    preview = []
    accepted = rejected = duplicate = invalid = 0
    seen = set()

    for index, row in enumerate(reader, start=1):
        transaction_id = str(row.get('transactionId', '')).strip()
        kind = str(row.get('transactionType', '')).strip().title()
        date_text = str(row.get('transactionDate', '')).strip()
        due_text = str(row.get('dueDate', '')).strip()
        try:
            amount = Decimal(str(row.get('amountInr', '0')).replace(',', '').replace('₹', '').strip())
        except Exception:
            amount = Decimal('0')

        try:
            transaction_date = date.fromisoformat(date_text)
            date_valid = oldest_allowed <= transaction_date <= today
        except Exception:
            transaction_date = None
            date_valid = False
        due_date_value = None
        if due_text:
            try:
                due_date_value = date.fromisoformat(due_text)
            except Exception:
                pass

        valid_kind = kind in ('Invoice', 'Payment', 'Credit', 'Adjustment')
        in_file_duplicate = bool(transaction_id and transaction_id in seen)
        invalid_row = not transaction_id or not valid_kind or not date_valid or amount <= 0 or in_file_duplicate
        seen.add(transaction_id)

        if invalid_row:
            rejected += 1
            reason = 'Duplicate transaction ID' if in_file_duplicate else 'Invalid ID, type, amount, or date outside last 2 years'
            preview.append({'row': index, 'transactionId': transaction_id or f'ROW-{index}', 'transactionType': kind, 'transactionDate': date_text, 'dueDate': due_text, 'amountInr': float(amount), 'status': 'Rejected', 'reason': reason})
        elif transaction_id in [t.transaction_id for t in client.transactions.all()]:
            duplicate += 1
            rejected += 1
            preview.append({'row': index, 'transactionId': transaction_id, 'transactionType': kind, 'transactionDate': date_text, 'dueDate': due_text, 'amountInr': float(amount), 'status': 'Rejected', 'reason': 'Duplicate transaction ID'})
        else:
            accepted += 1
            Transaction.objects.create(
                transaction_id=transaction_id, client=client, transaction_type=kind,
                transaction_date=transaction_date, due_date=due_date_value,
                amount_inr=amount, reference=str(row.get('reference', '')).strip(),
                description=str(row.get('description', '')).strip(),
            )
            preview.append({'row': index, 'transactionId': transaction_id, 'transactionType': kind, 'transactionDate': date_text, 'dueDate': due_text, 'amountInr': float(amount), 'status': 'Accepted', 'reason': 'Saved to database'})

    batch = ImportBatch.objects.create(
        batch_id=f"IMP-{uuid.uuid4().hex[:10].upper()}", client=client,
        file_name=file.name, total_rows=accepted + rejected,
        accepted_rows=accepted, rejected_rows=rejected,
        status='Completed' if rejected == 0 else 'Completed With Rejections',
    )
    return Response({
        'batchId': batch.batch_id, 'clientId': client.client_id,
        'fileName': file.name, 'totalRows': accepted + rejected,
        'acceptedRows': accepted, 'rejectedRows': rejected,
        'preview': preview[:50],
    })
