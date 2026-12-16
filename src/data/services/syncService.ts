import type { InspectionSession } from '@/src/domain/entities/detection';
import type { ISessionRepository } from '@/src/domain/repositories/sessionRepository';
import { buildSyncPayload } from '@/src/domain/usecases/reports';

export interface SyncResult {
  syncedCount: number;
  message: string;
}

/**
 * Optional Phase-2 synchronization: sends ONLY aggregated session counts/stats
 * to a FastAPI server. Never transmits images or video frames.
 */
export async function syncSessionsWithBackend(
  baseUrl: string,
  sessions: readonly InspectionSession[],
  repository: ISessionRepository
): Promise<SyncResult> {
  const cleanedUrl = baseUrl.trim().replace(/\/+$/, '');
  if (!cleanedUrl) {
    throw new Error('Configura primero la URL del servidor FastAPI (ej. http://192.168.1.50:8000).');
  }

  const payload = buildSyncPayload(sessions);
  if (payload.sessions.length === 0) {
    return {
      syncedCount: 0,
      message: 'Todas las sesiones locales ya están sincronizadas.',
    };
  }

  const response = await fetch(`${cleanedUrl}/api/v1/sessions/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`El servidor respondió con código HTTP ${response.status}.`);
  }

  const syncedIds = payload.sessions.map((s) => s.session_id);
  await repository.markSessionsSynced(syncedIds);

  return {
    syncedCount: syncedIds.length,
    message: `${syncedIds.length} sesión(es) sincronizada(s) correctamente.`,
  };
}
