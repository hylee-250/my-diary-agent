from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import ai, db
from .models import AppendRequest, ChatRequest, StartRequest, SummarizeRequest
from .prompts import should_auto_summarize, user_requested_summary

load_dotenv()

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="Daily Journal", lifespan=lifespan)


def today_date() -> str:
    return date.today().isoformat()


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "date": today_date(),
        "storage": "postgres" if db.use_postgres() else "json",
    }


@app.get("/api/entries")
def list_entries():
    return db.get_all_entries()


@app.get("/api/entries/{entry_date}")
def get_entry(entry_date: str):
    entry = db.get_entry_by_date(entry_date)
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    return entry


@app.post("/api/entries/start")
def start_entry(body: StartRequest):
    if not body.rawText.strip():
        raise HTTPException(status_code=400, detail="일기 내용을 입력해주세요.")

    entry_date = body.date or today_date()
    existing = db.get_entry_by_date(entry_date)

    if existing and existing.get("conversation"):
        return {"entry": existing, "agentMessage": existing["conversation"][0]["content"]}

    agent_message = ai.generate_question(body.rawText.strip(), [])
    conversation = [{"role": "agent", "content": agent_message}]

    entry = db.upsert_entry({
        "id": existing["id"] if existing else None,
        "date": entry_date,
        "rawText": body.rawText.strip(),
        "conversation": conversation,
        "summary": existing.get("summary", "") if existing else "",
        "nextActions": existing.get("nextActions", []) if existing else [],
        "createdAt": existing.get("createdAt") if existing else None,
    })

    return {"entry": entry, "agentMessage": agent_message}


@app.post("/api/entries/chat")
def chat(body: ChatRequest):
    if not body.message.strip():
        raise HTTPException(status_code=400, detail="메시지를 입력해주세요.")

    entry_date = body.date or today_date()
    entry = db.get_entry_by_date(entry_date)
    if not entry:
        raise HTTPException(status_code=404, detail="먼저 일기를 작성해주세요.")

    conversation = [*entry["conversation"], {"role": "user", "content": body.message.strip()}]

    if user_requested_summary(body.message.strip()) or should_auto_summarize(conversation):
        result = ai.generate_summary(entry["rawText"], conversation)
        updated = db.upsert_entry({
            **entry,
            "conversation": conversation,
            "summary": result["summary"],
            "nextActions": result["nextActions"],
        })
        return {"entry": updated, "agentMessage": None, "summarized": True}

    agent_message = ai.generate_question(entry["rawText"], conversation)
    conversation.append({"role": "agent", "content": agent_message})

    updated = db.upsert_entry({**entry, "conversation": conversation})
    return {"entry": updated, "agentMessage": agent_message, "summarized": False}


@app.post("/api/entries/summarize")
def summarize(body: SummarizeRequest):
    entry_date = body.date or today_date()
    entry = db.get_entry_by_date(entry_date)
    if not entry:
        raise HTTPException(status_code=404, detail="먼저 일기를 작성해주세요.")
    if not entry.get("conversation"):
        raise HTTPException(status_code=400, detail="대화가 없습니다. 먼저 대화를 나눠주세요.")

    result = ai.generate_summary(entry["rawText"], entry["conversation"])
    updated = db.upsert_entry({
        **entry,
        "summary": result["summary"],
        "nextActions": result["nextActions"],
    })
    return updated


@app.post("/api/entries/append")
def append_entry(body: AppendRequest):
    """오늘 일기 원문에 내용을 이어 붙입니다. 대화/요약은 유지합니다."""
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="추가할 내용을 입력해주세요.")

    entry_date = body.date or today_date()
    entry = db.get_entry_by_date(entry_date)
    if not entry:
        raise HTTPException(status_code=404, detail="먼저 일기를 작성해주세요.")

    addition = body.text.strip()
    merged = f"{entry['rawText'].rstrip()}\n\n---\n\n{addition}"
    # 원문이 바뀌면 이전 요약은 무효 → 다시 정리할 수 있게 비움
    updated = db.upsert_entry({
        **entry,
        "rawText": merged,
        "summary": "",
        "nextActions": [],
    })
    return updated


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")
