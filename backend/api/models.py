from django.db import models


class WorkspaceSnapshot(models.Model):
    key = models.CharField(max_length=64, unique=True, default='default')
    state = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)


class DecisionRecord(models.Model):
    decision_id = models.CharField(max_length=64, unique=True)
    client_id = models.CharField(max_length=64)
    decision_type = models.CharField(max_length=128)
    choice = models.CharField(max_length=64)
    proposed_amount_inr = models.DecimalField(max_digits=14, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)


class OutcomeRecord(models.Model):
    memory_id = models.CharField(max_length=64, unique=True)
    related_decision = models.CharField(max_length=255)
    actual_outcome = models.CharField(max_length=128)
    amount_recovered_inr = models.DecimalField(max_digits=14, decimal_places=2)
    is_verified = models.BooleanField(default=False)
    supporting_evidence = models.TextField(blank=True)
    outcome_description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ClientAccount(models.Model):
    RISK_CHOICES = [('Low Risk', 'Low Risk'), ('Medium Risk', 'Medium Risk'), ('High Risk', 'High Risk')]
    client_id = models.CharField(max_length=64, unique=True)
    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=255)
    industry = models.CharField(max_length=128, blank=True)
    country = models.CharField(max_length=128, default='India')
    credit_limit_inr = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    payment_terms_days = models.PositiveIntegerField(default=30)
    risk_level = models.CharField(max_length=16, choices=RISK_CHOICES, default='Low Risk')
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Transaction(models.Model):
    TYPE_CHOICES = [('Invoice', 'Invoice'), ('Payment', 'Payment'), ('Credit', 'Credit'), ('Adjustment', 'Adjustment')]
    transaction_id = models.CharField(max_length=64, unique=True)
    client = models.ForeignKey(ClientAccount, on_delete=models.CASCADE, related_name='transactions')
    transaction_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    transaction_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    amount_inr = models.DecimalField(max_digits=14, decimal_places=2)
    reference = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ImportBatch(models.Model):
    batch_id = models.CharField(max_length=64, unique=True)
    client = models.ForeignKey(ClientAccount, on_delete=models.CASCADE, related_name='import_batches')
    file_name = models.CharField(max_length=255)
    total_rows = models.PositiveIntegerField(default=0)
    accepted_rows = models.PositiveIntegerField(default=0)
    rejected_rows = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=32, default='Staged')
    created_at = models.DateTimeField(auto_now_add=True)
