import { Platform } from 'react-native';
import type {
  CreateSessionInput,
  DetectionEventRecord,
  InspectionSession,
} from '@/src/domain/entities/detection';
import type { ISessionRepository } from '@/src/domain/repositories/sessionRepository';
import { getDatabase } from '@/src/data/database/sqliteClient';
import { InMemorySessionRepository } from '@/src/data/repositories/inMemorySessionRepository';

export { InMemorySessionRepository };

interface SessionRow {
  id: string;
  name: string;
  started_at: number;
  ended_at: number;
  duration_sec: number;
  avg_fps: number;
  peak_total: number;
  gallina_count: number;
  gallo_count: number;
  pollo_count: number;
  total_count: number;
  avg_confidence: number;
  model_name: string;
  notes: string;
  synced: number;
}

interface EventRow {
  id: number;
  session_id: string;
  timestamp: number;
  gallina_count: number;
  gallo_count: number;
  pollo_count: number;
  total_count: number;
  avg_confidence: number;
  fps: number;
}

function generateSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ses_${Date.now()}_${rand}`;
}

function mapRowToSession(row: SessionRow): InspectionSession {
  return {
    id: row.id,
    name: row.name,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSec: row.duration_sec,
    avgFps: row.avg_fps,
    peakTotal: row.peak_total,
    counts: {
      Gallina: row.gallina_count,
      Gallo: row.gallo_count,
      Pollo: row.pollo_count,
      total: row.total_count,
    },
    avgConfidence: row.avg_confidence,
    modelName: row.model_name,
    notes: row.notes,
    synced: row.synced === 1,
  };
}

function mapRowToEvent(row: EventRow): DetectionEventRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    timestamp: row.timestamp,
    gallinaCount: row.gallina_count,
    galloCount: row.gallo_count,
    polloCount: row.pollo_count,
    totalCount: row.total_count,
    avgConfidence: row.avg_confidence,
    fps: row.fps,
  };
}

export class SQLiteSessionRepository implements ISessionRepository {
  async listSessions(): Promise<InspectionSession[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<SessionRow>(
      'SELECT * FROM sessions ORDER BY started_at DESC'
    );
    return rows.map(mapRowToSession);
  }

  async getSessionById(id: string): Promise<InspectionSession | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<SessionRow>(
      'SELECT * FROM sessions WHERE id = ?',
      [id]
    );
    return row ? mapRowToSession(row) : null;
  }

  async getSessionEvents(sessionId: string): Promise<DetectionEventRecord[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<EventRow>(
      'SELECT * FROM detection_events WHERE session_id = ? ORDER BY timestamp ASC',
      [sessionId]
    );
    return rows.map(mapRowToEvent);
  }

  async createSession(input: CreateSessionInput): Promise<InspectionSession> {
    const db = await getDatabase();
    const id = generateSessionId();
    const durationSec = Math.max(1, Math.round((input.endedAt - input.startedAt) / 1000));
    const notes = input.notes ?? '';

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO sessions (
          id, name, started_at, ended_at, duration_sec, avg_fps, peak_total,
          gallina_count, gallo_count, pollo_count, total_count,
          avg_confidence, model_name, notes, synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          id,
          input.name,
          input.startedAt,
          input.endedAt,
          durationSec,
          input.avgFps,
          input.peakTotal,
          input.counts.Gallina,
          input.counts.Gallo,
          input.counts.Pollo,
          input.counts.total,
          input.avgConfidence,
          input.modelName,
          notes,
        ]
      );

      for (const sample of input.events) {
        await db.runAsync(
          `INSERT INTO detection_events (
            session_id, timestamp, gallina_count, gallo_count, pollo_count,
            total_count, avg_confidence, fps
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            sample.timestamp,
            sample.counts.Gallina,
            sample.counts.Gallo,
            sample.counts.Pollo,
            sample.counts.total,
            sample.avgConfidence,
            sample.fps,
          ]
        );
      }
    });

    return {
      id,
      name: input.name,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      durationSec,
      avgFps: input.avgFps,
      peakTotal: input.peakTotal,
      counts: { ...input.counts },
      avgConfidence: input.avgConfidence,
      modelName: input.modelName,
      notes,
      synced: false,
    };
  }

  async deleteSession(id: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM sessions WHERE id = ?', [id]);
  }

  async markSessionsSynced(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await getDatabase();
    const placeholders = ids.map(() => '?').join(', ');
    await db.runAsync(
      `UPDATE sessions SET synced = 1 WHERE id IN (${placeholders})`,
      [...ids]
    );
  }

  async clearAll(): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM detection_events');
      await db.runAsync('DELETE FROM sessions');
    });
  }
}

let sharedRepo: ISessionRepository | null = null;

export function getSessionRepository(): ISessionRepository {
  if (!sharedRepo) {
    sharedRepo =
      Platform.OS === 'web'
        ? new InMemorySessionRepository()
        : new SQLiteSessionRepository();
  }
  return sharedRepo;
}
