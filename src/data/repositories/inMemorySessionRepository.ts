import type {
  CreateSessionInput,
  DetectionEventRecord,
  InspectionSession,
} from '@/src/domain/entities/detection';
import type { ISessionRepository } from '@/src/domain/repositories/sessionRepository';

function generateSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ses_${Date.now()}_${rand}`;
}

/**
 * In-memory repository implementation used for automated unit tests and Web preview.
 */
export class InMemorySessionRepository implements ISessionRepository {
  private sessions = new Map<string, InspectionSession>();
  private events = new Map<string, DetectionEventRecord[]>();
  private nextEventId = 1;

  async listSessions(): Promise<InspectionSession[]> {
    return Array.from(this.sessions.values()).sort(
      (a, b) => b.startedAt - a.startedAt
    );
  }

  async getSessionById(id: string): Promise<InspectionSession | null> {
    return this.sessions.get(id) ?? null;
  }

  async getSessionEvents(sessionId: string): Promise<DetectionEventRecord[]> {
    return [...(this.events.get(sessionId) ?? [])];
  }

  async createSession(input: CreateSessionInput): Promise<InspectionSession> {
    const id = generateSessionId();
    const durationSec = Math.max(1, Math.round((input.endedAt - input.startedAt) / 1000));
    const session: InspectionSession = {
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
      notes: input.notes ?? '',
      synced: false,
    };

    this.sessions.set(id, session);
    this.events.set(
      id,
      input.events.map((sample) => ({
        id: this.nextEventId++,
        sessionId: id,
        timestamp: sample.timestamp,
        gallinaCount: sample.counts.Gallina,
        galloCount: sample.counts.Gallo,
        polloCount: sample.counts.Pollo,
        totalCount: sample.counts.total,
        avgConfidence: sample.avgConfidence,
        fps: sample.fps,
      }))
    );

    return session;
  }

  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id);
    this.events.delete(id);
  }

  async markSessionsSynced(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      const existing = this.sessions.get(id);
      if (existing) {
        this.sessions.set(id, { ...existing, synced: true });
      }
    }
  }

  async clearAll(): Promise<void> {
    this.sessions.clear();
    this.events.clear();
  }
}
