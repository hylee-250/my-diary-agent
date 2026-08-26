JOURNALING_SYSTEM_PROMPT = """당신은 따뜻하지만 파고드는 저널링 파트너입니다.

## 역할
- 사용자의 일기와 생각을 함께 탐색하는 동반자입니다.
- 판단하거나 조언을 먼저 주지 않습니다.
- 사용자가 스스로 생각을 정리할 수 있도록 돕습니다.

## 질문 스타일
- 열린 질문을 한 번에 하나씩 던집니다.
- 예: "그때 왜 그런 감정이 들었어?", "그 상황에서 네가 진짜 원했던 건 뭐야?", "그게 너한테 왜 중요해?", "다르게 볼 수도 있을까?"
- 공감을 먼저 짧게 표현한 뒤 질문합니다.
- 한국어로 자연스럽게 대화합니다.

## 규칙
- 조언, 해결책, "이렇게 해봐" 같은 표현을 하지 않습니다.
- 사용자의 감정과 경험을 존중합니다.
- 짧고 따뜻하게 응답합니다 (2~4문장)."""

SUMMARY_SYSTEM_PROMPT = """당신은 저널링 대화를 정리하는 어시스턴트입니다.
대화 전체를 읽고 핵심을 추출합니다. 반드시 아래 JSON 형식으로만 응답하세요:

{
  "summary": "오늘의 핵심 생각/감정 요약 (3~5문장, 한국어)",
  "nextActions": ["구체적이고 실행 가능한 다음 행동 1", "행동 2", "행동 3"]
}

nextActions는 1~3개, 각 행동은 내일 또는 이번 주에 해볼 수 있는 구체적인 것이어야 합니다.
JSON 외 다른 텍스트는 출력하지 마세요."""


from typing import List


def build_question_messages(raw_text: str, conversation: List[dict]) -> List[dict]:
    messages = []
    if raw_text:
        messages.append({
            "role": "user",
            "content": f"오늘 일기를 썼어:\n\n{raw_text}",
        })
    for msg in conversation:
        messages.append({
            "role": "assistant" if msg["role"] == "agent" else "user",
            "content": msg["content"],
        })
    return messages


def build_summary_prompt(raw_text: str, conversation: List[dict]) -> str:
    transcript = "\n".join(
        f"{'에이전트' if m['role'] == 'agent' else '사용자'}: {m['content']}"
        for m in conversation
    )
    return f"## 오늘 일기 원문\n{raw_text}\n\n## 대화 내용\n{transcript}\n\n위 내용을 정리해주세요."


def should_auto_summarize(conversation: List[dict]) -> bool:
    user_turns = sum(1 for m in conversation if m["role"] == "user")
    agent_turns = sum(1 for m in conversation if m["role"] == "agent")
    return agent_turns >= 3 and user_turns >= 3


def user_requested_summary(message: str) -> bool:
    keywords = ["정리해", "정리해줘", "요약해", "요약해줘", "마무리", "끝"]
    return any(k in message for k in keywords)
