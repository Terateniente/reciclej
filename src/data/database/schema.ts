export const DATABASE_NAME = 'ecovision_reciclaje.db';

export const CREATE_TABLES_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  avg_fps REAL NOT NULL DEFAULT 0,
  peak_total INTEGER NOT NULL DEFAULT 0,
  lata_count INTEGER NOT NULL DEFAULT 0,
  carton_count INTEGER NOT NULL DEFAULT 0,
  vidrio_count INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  avg_confidence REAL NOT NULL DEFAULT 0,
  model_name TEXT NOT NULL DEFAULT 'reciclaje.tflite',
  notes TEXT NOT NULL DEFAULT '',
  synced INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS detection_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  timestamp INTEGER NOT NULL,
  lata_count INTEGER NOT NULL DEFAULT 0,
  carton_count INTEGER NOT NULL DEFAULT 0,
  vidrio_count INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  avg_confidence REAL NOT NULL DEFAULT 0,
  fps REAL NOT NULL DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_session_id ON detection_events(session_id, timestamp ASC);
`;
