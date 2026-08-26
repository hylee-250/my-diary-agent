import json
import os
import re

import anthropic

from .prompts import (
    JOURNALING_SYSTEM_PROMPT,
    SUMMARY_SYSTEM_PROMPT,
    build_question_messages,
    build_summary_prompt,
)

from typing import List, Optional

_client: Optional[anthropic.Anthropic] = None


def _get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            raise ValueError("ANTHROPIC_API_KEY가 설정되지 않았습니다. .env 파일을 확인하세요.")
        _client = anthropic.Anthropic(api_key=api_key)
    return _client


def _get_model() -> str:
    return os.getenv("ANTHROPIC_MODEL", "claude-haiku-4-5")


def generate_question(raw_text: str, conversation: List[dict]) -> str:
    client = _get_client()
    messages = build_question_messages(raw_text, conversation)

    response = client.messages.create(
        model=_get_model(),
        max_tokens=300,
        system=JOURNALING_SYSTEM_PROMPT,
        messages=messages,
    )
    return response.content[0].text.strip()


def generate_summary(raw_text: str, conversation: List[dict]) -> dict:
    client = _get_client()
    prompt = build_summary_prompt(raw_text, conversation)

    response = client.messages.create(
        model=_get_model(),
        max_tokens=600,
        system=SUMMARY_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": prompt}],
    )

    text = response.content[0].text.strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if not match:
        raise ValueError("요약 JSON을 파싱할 수 없습니다.")
    parsed = json.loads(match.group())

    return {
        "summary": parsed.get("summary", ""),
        "nextActions": parsed.get("nextActions", []) if isinstance(parsed.get("nextActions"), list) else [],
    }
