from datetime import date, timedelta
from decimal import Decimal
import calendar

from django.core.management.base import BaseCommand
from django.db import transaction

from api.models import ClientAccount, DecisionRecord, ImportBatch, OutcomeRecord, Transaction, WorkspaceSnapshot


class Command(BaseCommand):
    help = 'Seed realistic Indian manufacturing client and two-year transaction data.'

    def add_arguments(self, parser):
        parser.add_argument('--clear', action='store_true', help='Clear seeded client, transaction, decision, outcome, and import records first.')

    @transaction.atomic
    def handle(self, *args, **options):
        if options['clear']:
            ImportBatch.objects.all().delete()
            Transaction.objects.all().delete()
            DecisionRecord.objects.all().delete()
            OutcomeRecord.objects.all().delete()
            WorkspaceSnapshot.objects.all().delete()
            ClientAccount.objects.all().delete()

        clients = [
            ('TATA-STEEL-IND', 'CL-IND-101', 'Tata Steel Advanced Materials Pvt Ltd', 'Specialty Steel Manufacturing', 'India', 5000000, 30, 'Medium Risk'),
            ('BHARAT-GEAR', 'CL-IND-102', 'Bharat Heavy Gear Works Ltd', 'Automotive Components', 'India', 3500000, 45, 'High Risk'),
            ('MAHA-PACK', 'CL-IND-103', 'Maharashtra Precision Packaging Pvt Ltd', 'Industrial Packaging', 'India', 2200000, 30, 'Low Risk'),
            ('GUJ-CERAMIC', 'CL-IND-104', 'Gujarat Ceramic Systems Ltd', 'Ceramic Manufacturing', 'India', 1800000, 30, 'Medium Risk'),
            ('CHENNAI-PUMP', 'CL-IND-105', 'Chennai Flow Pumps India Pvt Ltd', 'Industrial Pumps', 'India', 4200000, 45, 'Low Risk'),
            ('NOVA-PLASTICS', 'CL-IND-106', 'Nova Polymers & Mouldings LLP', 'Polymer Manufacturing', 'India', 2750000, 30, 'High Risk'),
        ]

        seeded = []
        today = date.today()
        for index, (client_id, code, name, industry, country, credit_limit, terms, risk) in enumerate(clients):
            account, _ = ClientAccount.objects.update_or_create(
                client_id=f'client-{client_id.lower()}',
                defaults={
                    'code': code,
                    'name': name,
                    'industry': industry,
                    'country': country,
                    'credit_limit_inr': Decimal(str(credit_limit)),
                    'payment_terms_days': terms,
                    'risk_level': risk,
                    'active': True,
                },
            )

            total_invoices = 0
            total_payments = 0
            for month_offset in range(24, 0, -1):
                year = today.year
                month = today.month - month_offset
                while month <= 0:
                    month += 12
                    year -= 1
                month_last_day = calendar.monthrange(year, month)[1]
                invoice_date = date(year, month, min(10 + index, month_last_day))

                invoice_amount = Decimal(str((240000 + index * 55000 + month_offset * 1200)))
                invoice_id = f'INV-{code}-{year}{month:02d}-001'
                total_invoices += invoice_amount
                Transaction.objects.update_or_create(
                    transaction_id=invoice_id,
                    defaults={
                        'client': account,
                        'transaction_type': 'Invoice',
                        'transaction_date': invoice_date,
                        'due_date': invoice_date + timedelta(days=terms),
                        'amount_inr': invoice_amount,
                        'reference': f'PO-{code}-{year}{month:02d}',
                        'description': f'Monthly manufacturing order and delivery invoice for {month}/{year}',
                    },
                )

                if risk == 'High Risk' and month_offset % 5 == 0:
                    payment_ratio = Decimal('0.55')
                elif risk == 'Medium Risk' and month_offset % 4 == 0:
                    payment_ratio = Decimal('0.75')
                else:
                    payment_ratio = Decimal('0.95')

                payment_amount = (invoice_amount * payment_ratio).quantize(Decimal('1'))
                payment_date = min(today, invoice_date + timedelta(days=terms - 5 + (index % 12)))
                payment_id = f'PAY-{code}-{year}{month:02d}-001'
                total_payments += payment_amount
                Transaction.objects.update_or_create(
                    transaction_id=payment_id,
                    defaults={
                        'client': account,
                        'transaction_type': 'Payment',
                        'transaction_date': payment_date,
                        'due_date': None,
                        'amount_inr': payment_amount,
                        'reference': f'UTR{code}{year}{month:02d}',
                        'description': f'NEFT payment for invoice {invoice_id}',
                    },
                )

            for kind, amount, month_offset, outcome in [
                ('successful', Decimal('310000'), 3, 'Recovered in full after signed UAT pack'),
                ('disputed', Decimal('185000'), 8, 'Invoice held pending PO amendment'),
            ]:
                decision_id = f'DEC-{code}-{month_offset:03d}'
                verified = kind == 'successful'
                DecisionRecord.objects.update_or_create(
                    decision_id=decision_id,
                    defaults={
                        'client_id': account.client_id,
                        'decision_type': 'Prioritize invoice collection' if kind == 'successful' else 'Resolve billing dispute',
                        'choice': 'Approve with Conditions' if kind == 'successful' else 'Hold for Review',
                        'proposed_amount_inr': amount,
                    },
                )
                OutcomeRecord.objects.update_or_create(
                    memory_id=f"{'EXP' if verified else 'OBS'}-{code}-{month_offset:03d}",
                    defaults={
                        'related_decision': f'{decision_id} — {name}',
                        'actual_outcome': outcome,
                        'amount_recovered_inr': amount if verified else Decimal('0'),
                        'is_verified': verified,
                        'supporting_evidence': f'UTR-IND-{code}-{month_offset}' if verified else 'Pending PO and ledger proof',
                        'outcome_description': outcome,
                    },
                )

            ImportBatch.objects.update_or_create(
                batch_id=f'IMP-SEED-{code}',
                defaults={
                    'client': account,
                    'file_name': f'{code}_24_month_transaction_history.csv',
                    'total_rows': 48,
                    'accepted_rows': 48,
                    'rejected_rows': 0,
                    'status': 'Completed',
                },
            )
            seeded.append((account.name, code, 48))

        self.stdout.write(self.style.SUCCESS(f'Seeded {len(seeded)} Indian manufacturing clients with 24 months of invoice and payment history.'))
        for name, code, rows in seeded:
            self.stdout.write(f'  {code}: {name} — {rows} transactions')
