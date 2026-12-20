"""
Optional Phase-2 FastAPI backend for EcoVisión (Reciclaje IA).
Receives ONLY aggregated session counts (zero images) and stores them in SQLite.

Run:
  uvicorn scripts.backend.main:app --host 0.0.0.0 --port 8000 --reload
"""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import List

from fastapi import FastAPI
from pydantic import BaseModel, Field

DB_PATH = Path(__file__).parent / "ecovision_server.db"

app = FastAPI(title="EcoVisión Sync API", version="1.0.0")


class CountsPayload(BaseModel):
    lata: int = Field(ge=0)
    carton: int = Field(ge=0)
    vidrio: int = Field(ge=0)
    total: int = Field(ge=0)


class SessionSummaryIn(BaseModel):
    session_id: str
    name: str
    started_at: str
    ended_at: str
    duration_sec: int = Field(ge=0)
    avg_fps: float = Field(ge=0)
    avg_confidence: float = Field(ge=0, le=1)
    peak_total: int = Field(ge=0)
    counts: CountsPayload
    model_name: str
    notes: str = ""


class SyncRequest(BaseModel):
    sessions: List[SessionSummaryIn]


def init_db() -> None:
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS synced_sessions (
                session_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                started_at TEXT NOT NULL,
                ended_at TEXT NOT NULL,
                duration_sec INTEGER NOT NULL,
                avg_fps REAL NOT NULL,
                avg_confidence REAL NOT NULL,
                peak_total INTEGER NOT NULL,
                lata INTEGER NOT NULL,
                carton INTEGER NOT NULL,
                vidrio INTEGER NOT NULL,
                total INTEGER NOT NULL,
                model_name TEXT NOT NULL,
                notes TEXT NOT NULL
            )
            """
        )


init_db()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/v1/sessions/sync")
def sync_sessions(payload: SyncRequest) -> dict[str, int]:
    with sqlite3.connect(DB_PATH) as conn:
        for s in payload.sessions:
            conn.execute(
                """
                INSERT OR REPLACE INTO synced_sessions (
                    session_id, name, started_at, ended_at, duration_sec,
                    avg_fps, avg_confidence, peak_total,
                    lata, carton, vidrio, total, model_name, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    s.session_id,
                    s.name,
                    s.started_at,
                    s.ended_at,
                    s.duration_sec,
                    s.avg_fps,
                    s.avg_confidence,
                    s.peak_total,
                    s.counts.lata,
                    s.counts.carton,
                    s.counts.vidrio,
                    s.counts.total,
                    s.model_name,
                    s.notes,
                ),
            )
    return {"received": len(payload.sessions)}


@app.get("/api/v1/sessions")
def list_sessions() -> list[dict]:
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT * FROM synced_sessions ORDER BY started_at DESC"
        ).fetchall()
    return [dict(row) for row in rows]
