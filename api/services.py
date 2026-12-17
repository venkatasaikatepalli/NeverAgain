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
                metadata={'memory_id': memory.get('id', ''), 'client': memory.get('clientName', '')},
            )
            return {'retained': True, 'provider': 'hindsight', 'response': str(response)}
        except Exception as exc:
            logger.warning('Hindsight retention unavailable: %s', exc)
            return {'retained': False, 'reason': str(exc)}
        finally:
            client.close()


class GroqDecisionAdvisor:
    def evaluate(self, payload: dict, memories: list[dict]) -> dict:
        api_key = getattr(settings, 'GROQ_API_KEY', '')
        if not api_key:
            return {}

        system = (
            'You are a cautious enterprise decision intelligence advisor. '
            'Use only the supplied ledger and organizational memory. '
            'Return JSON with riskLevel, riskSubtext, recommendedDecision, '
            'recommendedSubtext, summaryBannerText, alternativeActions, missingInformation.'
        )
        user = {
            'decision': payload,
            'memories': memories,
        }
        try:
            client = Groq(api_key=api_key)
            completion = client.chat.completions.create(
                model=getattr(settings, 'GROQ_MODEL', 'openai/gpt-oss-120b'),
                response_format={'type': 'json_object'},
                messages=[
                    {'role': 'system', 'content': system},
                    {'role': 'user', 'content': str(user)},
                ],
                temperature=0.2,
            )
            import json
            content = completion.choices[0].message.content
            return json.loads(content)
        except Exception as exc:
            logger.warning('Groq evaluation unavailable: %s', exc)
            return {}
