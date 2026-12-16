import type {
  CreateSessionInput,
  DetectionEventRecord,
  InspectionSession,
} from '@/src/domain/entities/detection';

export interface ISessionRepository {
  listSessions(): Promise<InspectionSession[]>;
  getSessionById(id: string): Promise<InspectionSession | null>;
  getSessionEvents(sessionId: string): Promise<DetectionEventRecord[]>;
  createSession(input: CreateSessionInput): Promise<InspectionSession>;
  deleteSession(id: string): Promise<void>;
  markSessionsSynced(ids: readonly string[]): Promise<void>;
  clearAll(): Promise<void>;
}
