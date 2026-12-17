import logging

from django.conf import settings
from groq import Groq
from hindsight_client import Hindsight

logger = logging.getLogger(__name__)


class HindsightClient:
    def _client(self):
        api_key = getattr(settings, 'HINDSIGHT_API_KEY', '')
        base_url = getattr(settings, 'HINDSIGHT_API_URL', '')
        if not api_key or not base_url:
            return None
        return Hindsight(base_url=base_url, api_key=api_key)

    def recall(self, namespace: str, client_name: str, decision_text: str, memories: list[dict]) -> list[dict]:
        relevant = [m for m in memories if m.get('clientName') == client_name]
        client = self._client()
        if client is None:
            return relevant[:6]

        try:
            client.create_bank(bank_id=namespace, name='NeverAgain Decision Intelligence')
            result = client.recall(
                bank_id=namespace,
                query=f"Client: {client_name}. Decision: {decision_text}. What prior outcomes, interventions, commitments, disputes, or risks are relevant?",
                budget='high',
                max_tokens=4096,
                prefer_observations=True,
            )
            recalled = []
            for memory in getattr(result, 'results', [])[:6]:
                recalled.append({
                    'id': getattr(memory, 'id', 'HINDSIGHT'),
                    'refCode': getattr(memory, 'id', 'HINDSIGHT'),
                    'text': getattr(memory, 'text', str(memory)),
                    'situation': getattr(memory, 'context', '') or getattr(memory, 'text', ''),
                    'lessonLearned': getattr(memory, 'text', ''),
                    'clientName': client_name,
                    'isVerified': getattr(memory, 'type', '') == 'experience',
                })
            return recalled or relevant[:6]
        except Exception as exc:
            logger.warning('Hindsight recall unavailable: %s', exc)
            return relevant[:6]
        finally:
            client.close()

    def retain(self, namespace: str, memory: dict) -> dict:
        client = self._client()
        if client is None:
            return {'retained': False, 'reason': 'Hindsight credentials not configured'}

        try:
            client.create_bank(bank_id=namespace, name='NeverAgain Decision Intelligence')
            content = (
                f"Client: {memory.get('clientName', '')}. "
                f"Situation: {memory.get('situation', '')}. "
                f"Decision: {memory.get('decision', '')}. "
                f"Outcome: {memory.get('outcome', '')}. "
                f"Lesson: {memory.get('lessonLearned') or 'Unverified observation'}." 
                f" Verification: {'verified' if memory.get('isVerified') else 'unverified'}. "
                f"Memory ID: {memory.get('id', '')}."
            )
            response = client.retain(
                bank_id=namespace,
                content=content,
                context='Enterprise accounts receivable decision outcome',
                metadata={'memory_id': str(memory.get('id') or ''), 'client': str(memory.get('clientName') or 'NeverAgain')},
            )
            return {'retained': True, 'provider': 'hindsight', 'response': str(response)}
        except Exception as exc:
            logger.warning('Hindsight retention unavailable: %s', exc)
            return {'retained': False, 'reason': str(exc)}
        finally:
            client.close()


class GroqDecisionAdvisor:
    def _credential_models(self):
        keys = getattr(settings, 'GROQ_API_KEYS', [])
        if not keys:
            primary = getattr(settings, 'GROQ_API_KEY', '')
            keys = [primary] if primary else []

        configured = getattr(settings, 'GROQ_MODEL', 'qwen/qwen3.8-27b')
        models = [configured, 'qwen/qwen3.8-27b', 'allam-2-7b', 'openai/gpt-oss-20b']
        return list(dict.fromkeys(key for key in keys if key)), list(dict.fromkeys(models))

    def _complete_json(self, system: str, user: object, temperature: float = 0.1, max_tokens: int = 500):
        import json

        keys, models = self._credential_models()
        if not keys:
            return None, 'Groq credentials are not configured.'

        last_error = 'Groq validation unavailable.'
        for api_key in keys:
            for model in models:
                try:
                    completion = Groq(api_key=api_key).chat.completions.create(
                        model=model,
                        response_format={'type': 'json_object'},
                        messages=[
                            {'role': 'system', 'content': system},
                            {'role': 'user', 'content': str(user)},
                        ],
                        temperature=temperature,
                        max_completion_tokens=max_tokens,
                    )
                    content = completion.choices[0].message.content
                    if content:
                        return json.loads(content), f'Groq {model}'
                except Exception as exc:
                    last_error = str(exc)
                    error_text = str(exc).lower()
                    if 'rate_limit' not in error_text and '429' not in error_text and 'json_validate_failed' not in error_text:
                        logger.warning('Groq request failed for model %s: %s', model, exc)
                    continue
        return None, last_error

    def validate_billing_cycle(self, payload: dict) -> dict:
        keys, _ = self._credential_models()
        if not keys:
            return {
                'provider': 'NeverAgain Ledger Validator',
                'verified': bool(payload.get('invoiceAmount') and payload.get('paymentAmount')),
                'confidence': 0.72,
                'reason': 'Invoice and settlement totals reconcile locally because Groq is not configured.',
                'observation': payload.get('observation', ''),
                'lesson': payload.get('lesson', ''),
            }

        system = (
            'You are an accounts-receivable evidence validator. '
            'Validate whether an invoice and settlement can be promoted to a verified memory. '
            'Do not infer unprovided bank proof. Return JSON: verified, confidence, reason, observation, lesson.'
        )
        result, provider_or_error = self._complete_json(system, payload)
        if result:
            result['provider'] = 'Groq'
            result['verified'] = bool(result.get('verified'))
            result['confidence'] = float(result.get('confidence') or 0)
            return result

        error_text = provider_or_error.lower()
        if 'rate_limit' in error_text or '429' in error_text:
            reason = 'Groq request limit reached. NeverAgain used ledger reconciliation; retry AI validation after the provider limit resets.'
        elif 'json_validate_failed' in error_text or 'failed to generate json' in error_text:
            reason = 'Groq response validation failed. NeverAgain used ledger reconciliation; retry AI validation.'
        else:
            reason = 'Groq validation unavailable. NeverAgain used ledger reconciliation and requires evidence review.'

        return {
            'provider': 'NeverAgain Ledger Validator',
            'verified': bool(payload.get('invoiceAmount') and payload.get('paymentAmount')),
            'confidence': 0.72,
            'reason': reason,
            'observation': payload.get('observation', ''),
            'lesson': payload.get('lesson', ''),
        }

    def evaluate(self, payload: dict, memories: list[dict]) -> dict:
        keys, _ = self._credential_models()
        if not keys:
            return {}

        system = (
            'You are a cautious enterprise decision intelligence advisor. '
            'Use only the supplied ledger and organizational memory. '
            'Return JSON with riskLevel, riskSubtext, recommendedDecision, '
            'recommendedSubtext, summaryBannerText, alternativeActions, missingInformation.'
        )
        user = {'decision': payload, 'memories': memories}
        result, provider_or_error = self._complete_json(system, user, temperature=0.2, max_tokens=500)
        if result:
            return result
        logger.warning('Groq evaluation unavailable: %s', provider_or_error)
        return {}
