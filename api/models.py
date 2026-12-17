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
