#!/usr/bin/env python3
"""로컬 JSON(data/entries.json) → Neon Postgres 마이그레이션."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

load_dotenv(ROOT / ".env")

from app import db  # noqa: E402


def main() -> None:
    if not db.use_postgres():
        print("DATABASE_URL이 없습니다. .env에 Neon 연결 문자열을 넣으세요.")
        sys.exit(1)

    json_path = ROOT / "data" / "entries.json"
    if not json_path.exists():
        print(f"파일 없음: {json_path}")
        sys.exit(1)

    entries = json.loads(json_path.read_text(encoding="utf-8"))
    if not entries:
        print("마이그레이션할 일기가 없습니다.")
        return

    db.init_db()
    for entry in entries:
        db.upsert_entry(entry)
        print(f"  ✓ {entry.get('date')}")

    print(f"완료: {len(entries)}건 → Neon")


if __name__ == "__main__":
    main()
