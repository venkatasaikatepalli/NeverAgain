from django.core.management import call_command
from django.test import TestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from .models import ClientAccount

from .models import ClientAccount


class RealisticDataTests(TestCase):
    def test_realistic_seeder_is_idempotent_and_populates_360_degree_records(self):
        call_command('seed_realistic_data', clear=True)
        call_command('seed_realistic_data')
        from .models import ClientAccount, Transaction, DecisionRecord, OutcomeRecord
        self.assertEqual(ClientAccount.objects.count(), 6)
        self.assertEqual(Transaction.objects.count(), 288)
        self.assertGreater(DecisionRecord.objects.count(), 0)
        self.assertGreater(OutcomeRecord.objects.count(), 0)


class IndiaOnboardingTests(TestCase):
    def test_create_india_client_and_duplicate_code_is_rejected(self):
        first = self.client.post('/api/clients/onboard/', {
            'name': 'NeverAgain Steel Systems', 'code': 'CL-IN-QE-001',
            'industry': 'Engineering', 'country': 'India',
            'creditLimitInr': 1000000, 'paymentTermsDays': 30, 'riskLevel': 'Medium Risk',
        }, format='json')
        duplicate = self.client.post('/api/clients/onboard/', {
            'name': 'Duplicate NeverAgain Entity', 'code': 'CL-IN-QE-001',
            'industry': 'Engineering', 'country': 'India',
        }, format='json')
        self.assertEqual(first.status_code, 201)
        self.assertEqual(duplicate.status_code, 409)

    def test_valid_india_transaction_csv_is_saved_and_listed(self):
        from .models import ClientAccount
        client = ClientAccount.objects.create(client_id='client-neveragain-qe', code='CL-IN-QE-002', name='NeverAgain Flow Components')
        csv = b'transactionId,transactionType,transactionDate,dueDate,amountInr,reference,description\nINV-NA-001,Invoice,2026-10-01,2026-10-31,125000,PO-NA-001,NeverAgain October invoice\nPAY-NA-001,Payment,2026-10-20,,120000,UTR-NA-001,NeverAgain settlement\n'
        upload = SimpleUploadedFile('NeverAgain_transactions.csv', csv, content_type='text/csv')
        response = self.client.post('/api/transactions/import/', {'clientId': client.client_id, 'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['acceptedRows'], 2)
        self.assertEqual(response.data['rejectedRows'], 0)

    def test_transaction_import_rejects_duplicate_and_outdated_dates(self):
        from .models import ClientAccount
        client = ClientAccount.objects.create(client_id='client-neveragain-qe-2', code='CL-IN-QE-003', name='NeverAgain Ceramics')
        csv = b'transactionId,transactionType,transactionDate,dueDate,amountInr,reference,description\nINV-NA-DUP,Invoice,2026-10-01,2026-10-31,125000,PO-NA-DUP,NeverAgain invoice\nINV-NA-DUP,Invoice,2026-10-02,2026-11-01,130000,PO-NA-DUP,Duplicate NeverAgain invoice\nINV-NA-OLD,Invoice,2023-10-01,2023-10-31,100000,PO-NA-OLD,Outdated NeverAgain invoice\n'
        upload = SimpleUploadedFile('NeverAgain_validation.csv', csv, content_type='text/csv')
        response = self.client.post('/api/transactions/import/', {'clientId': client.client_id, 'file': upload}, format='multipart')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['acceptedRows'], 1)
        self.assertEqual(response.data['rejectedRows'], 2)


class IncrementalLoadingTests(TestCase):
    def test_explicit_cycle_loading_updates_database_and_status(self):
        call_command('seed_realistic_data', clear=True)
        client = ClientAccount.objects.filter(client_id='client-tata-steel-ind').first()
        response = self.client.post('/api/loading/cycle/', {'clientId': client.client_id, 'billingCycle': '2025-03'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['loaded'])
        self.assertEqual(response.data['billingCycle'], '2025-03')
        status = self.client.get('/api/loading/status/')
        self.assertEqual(status.status_code, 200)
        loaded_client = next(item for item in status.data['clients'] if item['clientId'] == client.client_id)
        march = next(item for item in loaded_client['cycles'] if item['billingCycle'] == '2025-03')
        self.assertTrue(march['loaded'])


class IncrementalTestSuiteTests(TestCase):
    def test_suite_starts_and_indexes_one_cycle(self):
        call_command('seed_realistic_data', clear=True)
        start = self.client.post('/api/test-suite/start/', {}, format='json')
        self.assertEqual(start.status_code, 200)
        self.assertEqual(start.data['totalSteps'], 144)
        next_step = self.client.post('/api/test-suite/next/', {}, format='json')
        self.assertEqual(next_step.status_code, 200)
        self.assertEqual(next_step.data['completedSteps'], 1)
        self.assertEqual(next_step.data['latestEvent']['billingCycle'], '2025-01')
        self.assertEqual(next_step.data['latestEvent']['invoicesIndexed'], 1)
        self.assertEqual(next_step.data['latestEvent']['paymentsIndexed'], 1)


class DataLoadingApiTests(TestCase):
    def setUp(self):
        call_command('seed_realistic_data', clear=True)
        self.client = APIClient()

    def test_full_cycle_load_and_selected_cycle_idempotency(self):
        client = ClientAccount.objects.get(code='CL-IND-101')
        response = self.client.post('/api/loading/cycle/full/', {'clientId': client.client_id}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['loadedCycles'], 24)

        status = self.client.get('/api/loading/status/')
        selected = next(item for item in status.data['clients'] if item['clientId'] == client.client_id)
        self.assertEqual(selected['loadedCycles'], 24)
        self.assertEqual(selected['observationCount'], 24)
        self.assertEqual(selected['interactionCount'], 24)
        self.assertEqual(selected['learningCount'], 24)

        duplicate = self.client.post('/api/loading/cycle/', {'clientId': client.client_id, 'billingCycle': '2025-01'}, format='json')
        self.assertEqual(duplicate.status_code, 409)
        self.assertTrue(duplicate.data['alreadyLoaded'])


class AICycleMemoryTests(TestCase):
    def test_cycle_load_creates_ai_validated_decision_outcome_learning_and_event(self):
        call_command('seed_realistic_data', clear=True)
        from .models import ClientAccount, DecisionRecord, OutcomeRecord, LearningRecord, HindsightIndexEvent

        client = ClientAccount.objects.get(code='CL-IND-101')
        response = APIClient().post('/api/loading/cycle/', {
            'clientId': client.client_id,
            'billingCycle': '2025-03',
        }, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('aiValidation', response.data)
        self.assertTrue(DecisionRecord.objects.filter(client_id=client.client_id, decision_id__startswith='NA-CYCLE-').exists())
        self.assertTrue(OutcomeRecord.objects.filter(memory_id__startswith='NA-OUTCOME-CL-IND-101').exists())
        self.assertTrue(LearningRecord.objects.filter(client=client, billing_cycle='2025-03').exists())
        event = HindsightIndexEvent.objects.filter(client=client, billing_cycle='2025-03').first()
        self.assertIsNotNone(event)
        self.assertTrue(event.ai_validation_result)


class WorkspaceApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_seeded_db_clients_are_in_workspace_response(self):
        call_command('seed_realistic_data', clear=True)
        response = self.client.get('/api/workspace/')
        self.assertEqual(response.status_code, 200)
        ids = {client['id'] for client in response.data['clients']}
        self.assertIn('client-tata-steel-ind', ids)
        self.assertIn('client-nova-plastics', ids)

    def test_workspace_round_trip(self):
        response = self.client.post('/api/workspace/', {'clients': [], 'settings': {}}, format='json')
        self.assertEqual(response.status_code, 200)
        response = self.client.get('/api/workspace/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['clients'], [])

    def test_decision_evaluation_returns_both_modes(self):
        self.client.post('/api/workspace/', {
            'clients': [{'id': 'vertex-solutions', 'name': 'Vertex Solutions', 'riskLevel': 'High Risk', 'avgDelayDays': 34, 'outstandingInr': 620000, 'overdueInr': 380000, 'paymentTrend': 'Worsening', 'dnaObservations': [], 'invoices': []}],
            'memories': [],
            'settings': {'cfoReviewThresholdInr': 500000, 'highRiskDelayTriggerDays': 25},
        }, format='json')
        response = self.client.post('/api/decisions/evaluate/', {'clientId': 'vertex-solutions', 'decisionType': 'Extend client credit', 'proposedAmountInr': 350000, 'description': 'Test credit decision'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('dataOnly', response.data)
        self.assertIn('hindsightMemory', response.data)

    def test_outcome_recording_creates_verified_memory(self):
        self.client.post('/api/workspace/', {
            'clients': [{'id': 'vertex-solutions', 'name': 'Vertex Solutions', 'outstandingInr': 620000, 'overdueInr': 380000, 'totalCollectedInr': 860000}],
            'memories': [], 'pendingDecisions': [], 'settings': {}, 'lessonsLearnedCount': 0,
        }, format='json')
        response = self.client.post('/api/outcomes/record/', {'relatedDecisionLabel': 'DEC-2026-094 — Vertex Solutions (Extend credit)', 'actualOutcome': 'Recovered in full', 'amountRecoveredInr': 210000, 'financialImpact': '+₹2.1L cashflow', 'verificationStatus': 'Verified (Bank / Ledger)', 'outcomeDescription': 'Settled after UAT pack', 'supportingEvidence': 'UTR-123'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['memoryId'].startswith('EXP-'))
