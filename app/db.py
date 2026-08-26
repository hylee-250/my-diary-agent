import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Json

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "entries.json"

_schema_ready = False


def _database_url() -> Optional[str]:
    url = os.getenv("DATABASE_URL", "").strip()
    return url or None


def use_postgres() -> bool:
    return _database_url() is not None


def _connect():
    url = _database_url()
    if not url:
        raise RuntimeError("DATABASE_URL이 설정되지 않았습니다.")
    # Neon은 SSL 필요. 연결 문자열에 sslmode가 없으면 require 추가
    if "sslmode=" not in url:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}sslmode=require"
    return psycopg.connect(url, row_factory=dict_row)


def init_db() -> None:
    """앱 시작 시 테이블 생성. DATABASE_URL이 없으면 JSON 모드."""
    global _schema_ready
    if not use_postgres():
        _ensure_data_file()
        return

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS diary_entries (
                    id TEXT PRIMARY KEY,
                    date TEXT NOT NULL UNIQUE,
                    raw_text TEXT NOT NULL DEFAULT '',
                    conversation JSONB NOT NULL DEFAULT '[]'::jsonb,
                    summary TEXT NOT NULL DEFAULT '',
                    next_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
                    created_at TIMESTAMPTZ NOT NULL,
                    updated_at TIMESTAMPTZ NOT NULL
                )
                """
            )
        conn.commit()
    _schema_ready = True


def _row_to_entry(row: dict) -> dict:
    conversation = row["conversation"]
    next_actions = row["next_actions"]
    if isinstance(conversation, str):
        conversation = json.loads(conversation)
    if isinstance(next_actions, str):
        next_actions = json.loads(next_actions)

    created = row["created_at"]
    updated = row["updated_at"]
    return {
        "id": row["id"],
        "date": row["date"],
        "rawText": row["raw_text"],
        "conversation": conversation or [],
        "summary": row["summary"] or "",
        "nextActions": next_actions or [],
        "createdAt": created.isoformat() if hasattr(created, "isoformat") else created,
        "updatedAt": updated.isoformat() if hasattr(updated, "isoformat") else updated,
    }


# --- JSON fallback (로컬, DATABASE_URL 없을 때) ---

def _ensure_data_file() -> None:
    DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    if not DATA_PATH.exists():
        DATA_PATH.write_text("[]", encoding="utf-8")


def _load_all_json() -> List[dict]:
    _ensure_data_file()
    try:
        return json.loads(DATA_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return []


def _save_all_json(entries: List[dict]) -> None:
    _ensure_data_file()
    DATA_PATH.write_text(json.dumps(entries, ensure_ascii=False, indent=2), encoding="utf-8")


# --- Public API ---

def get_entry_by_date(date: str) -> Optional[dict]:
    if not use_postgres():
        return next((e for e in _load_all_json() if e["date"] == date), None)

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM diary_entries WHERE date = %s", (date,))
            row = cur.fetchone()
    return _row_to_entry(row) if row else None


def get_all_entries() -> List[dict]:
    if not use_postgres():
        return sorted(_load_all_json(), key=lambda e: e["date"], reverse=True)

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM diary_entries ORDER BY date DESC")
            rows = cur.fetchall()
    return [_row_to_entry(r) for r in rows]


def upsert_entry(entry: dict) -> dict:
    if not use_postgres():
        return _upsert_json(entry)

    now = datetime.now(timezone.utc)
    entry_id = entry.get("id") or str(uuid.uuid4())
    created_at = entry.get("createdAt") or now.isoformat()

    with _connect() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO diary_entries (
                    id, date, raw_text, conversation, summary, next_actions, created_at, updated_at
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s::timestamptz, %s
                )
                ON CONFLICT (date) DO UPDATE SET
                    raw_text = EXCLUDED.raw_text,
                    conversation = EXCLUDED.conversation,
                    summary = EXCLUDED.summary,
                    next_actions = EXCLUDED.next_actions,
                    updated_at = EXCLUDED.updated_at
                RETURNING *
                """,
                (
                    entry_id,
                    entry["date"],
                    entry["rawText"],
                    Json(entry["conversation"]),
                    entry.get("summary", ""),
                    Json(entry.get("nextActions", [])),
                    created_at,
                    now,
                ),
            )
            row = cur.fetchone()
        conn.commit()

    assert row is not None
    return _row_to_entry(row)


def _upsert_json(entry: dict) -> dict:
    entries = _load_all_json()
    now = datetime.now(timezone.utc).isoformat()
    idx = next((i for i, e in enumerate(entries) if e["date"] == entry["date"]), -1)

    if idx >= 0:
        entries[idx] = {
            **entries[idx],
            "rawText": entry["rawText"],
            "conversation": entry["conversation"],
            "summary": entry.get("summary", ""),
            "nextActions": entry.get("nextActions", []),
            "updatedAt": now,
        }
    else:
        entries.append({
            "id": entry.get("id") or str(uuid.uuid4()),
            "date": entry["date"],
            "rawText": entry["rawText"],
            "conversation": entry["conversation"],
            "summary": entry.get("summary", ""),
            "nextActions": entry.get("nextActions", []),
            "createdAt": entry.get("createdAt") or now,
            "updatedAt": now,
        })

    _save_all_json(entries)
    result = get_entry_by_date(entry["date"])
    assert result is not None
    return result
