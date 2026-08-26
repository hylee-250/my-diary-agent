# 매일 일기 + 생각 정리

매일 일기를 쓰고, AI 에이전트와 대화하며 생각을 정리한 뒤 다음 행동까지 도출하는 웹 앱입니다.

## 기능

- **일기 작성**: 오늘 있었던 일과 생각을 자유롭게 입력
- **대화형 탐색**: 에이전트가 조언 없이 명확화 질문 1~3턴 진행
- **자동 정리**: 핵심 생각/감정 요약 + 구체적 다음 행동 1~3개
- **날짜별 저장**: Neon Postgres(배포) 또는 로컬 JSON
- **어디서나 접속**: CloudType 배포 시 노트북·스마트폰 공용

## 로컬 시작하기

### 1. 의존성 설치 ([uv](https://docs.astral.sh/uv/) 필요)

```bash
cd daily-journal
uv sync
```

### 2. 환경 변수 설정

```bash
cp .env.example .env
```

| 변수 | 설명 |
|------|------|
| `ANTHROPIC_API_KEY` | Claude API 키 (필수) |
| `ANTHROPIC_MODEL` | 기본 `claude-haiku-4-5` |
| `DATABASE_URL` | Neon 연결 문자열. **비우면** 로컬 JSON 사용 |
| `PORT` | 기본 `8000` |

### 3. 서버 실행

```bash
uv run python run.py
```

http://localhost:8000

## CloudType + Neon 배포

### A. Neon DB 만들기

1. [console.neon.tech](https://console.neon.tech)에서 프로젝트 생성
2. **Connection string** 복사 (예: `postgresql://...@ep-xxx.neon.tech/neondb?sslmode=require`)
3. 로컬에서 Neon을 쓰려면 `.env`의 `DATABASE_URL`에 붙여넣기
4. (선택) 기존 로컬 JSON을 Neon으로 옮기기:

```bash
uv run python scripts/migrate_json_to_neon.py
```

앱 시작 시 `diary_entries` 테이블은 자동 생성됩니다.

### B. GitHub에 푸시

CloudType은 GitHub 저장소를 연동합니다. 원격 저장소를 만들고 푸시하세요.  
(`.env`는 gitignore라 올라가지 않습니다.)

### C. CloudType 배포

1. [cloudtype.io](https://cloudtype.io) 로그인 → 새 배포
2. 템플릿: **Dockerfile** 선택
3. GitHub 저장소 / 브랜치 선택
4. 설정:
   - **Port**: `8000`
   - **Dockerfile path**: `Dockerfile` (기본값)
5. **Environment variables**에 아래를 추가:

| Name | Value |
|------|--------|
| `ANTHROPIC_API_KEY` | Anthropic API 키 |
| `ANTHROPIC_MODEL` | `claude-haiku-4-5` |
| `DATABASE_URL` | Neon 연결 문자열 |

6. **배포하기** 클릭

배포 URL(예: `https://....cloudtype.app`)로 노트북·폰에서 접속하면 됩니다.

> CloudType 무료 티어는 일정 시간 후 슬립될 수 있습니다. 대시보드에서 다시 켜 주면 됩니다.

## 사용 방법

1. 오늘 일기를 텍스트박스에 작성합니다.
2. **대화 시작** → 에이전트가 첫 질문을 던집니다.
3. 3~4턴 대화 후 "정리해줘" 또는 **오늘 정리 보기**
4. 사이드바에서 지난 일기 확인

## 기술 스택

- **백엔드**: Python + FastAPI
- **프론트**: HTML / CSS / JavaScript
- **패키지**: uv (로컬) / pip + requirements.txt (Docker)
- **DB**: Neon Postgres (`DATABASE_URL`) / JSON fallback
- **호스팅**: CloudType (Dockerfile)
- **AI**: Claude Haiku 4.5

## 프로젝트 구조

```
daily-journal/
├── app/
│   ├── main.py
│   ├── db.py          # Neon / JSON 저장
│   ├── ai.py
│   ├── prompts.py
│   └── models.py
├── static/
├── scripts/
│   └── migrate_json_to_neon.py
├── Dockerfile
├── requirements.txt
├── pyproject.toml
└── run.py
```

## 저장 모드

| `DATABASE_URL` | 저장소 |
|----------------|--------|
| 설정됨 | Neon Postgres |
| 비어 있음 | `data/entries.json` (로컬 전용) |
# my-diary-agent
