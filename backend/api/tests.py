from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient


class RealisticDataTests(TestCase):
    def test_realistic_seeder_is_idempotent_and_populates_360_degree_records(self):
        call_command('seed_realistic_data', clear=True)
        call_command('seed_realistic_data')
        from .models import ClientAccount, Transaction, DecisionRecord, OutcomeRecord
        self.assertEqual(ClientAccount.objects.count(), 6)
        self.assertEqual(Transaction.objects.count(), 288)
        self.assertGreater(DecisionRecord.objects.count(), 0)
        self.assertGreater(OutcomeRecord.objects.count(), 0)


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
