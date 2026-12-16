import { describe, expect, it } from 'vitest';
import { InMemorySessionRepository } from '@/src/data/repositories/inMemorySessionRepository';

describe('SessionRepository CRUD (Recycling)', () => {
  it('creates, lists, retrieves events, marks synced, and deletes sessions', async () => {
    const repo = new InMemorySessionRepository();
    const t0 = Date.now() - 10_000;
    const t1 = Date.now();

    const created = await repo.createSession({
      name: 'Punto Verde Test',
      startedAt: t0,
      endedAt: t1,
      avgFps: 7.5,
      peakTotal: 9,
      counts: { Lata: 5, Carton: 1, Vidrio: 3, total: 9 },
      avgConfidence: 0.88,
      modelName: 'reciclaje.tflite',
      notes: 'Prueba unitaria',
      events: [
        {
          timestamp: t0 + 2000,
          counts: { Lata: 5, Carton: 1, Vidrio: 3, total: 9 },
          avgConfidence: 0.88,
          fps: 7.5,
        },
      ],
    });

    expect(created.synced).toBe(false);
    expect(created.durationSec).toBeGreaterThanOrEqual(9);

    const list = await repo.listSessions();
    expect(list).toHaveLength(1);

    const events = await repo.getSessionEvents(created.id);
    expect(events).toHaveLength(1);
    expect(events[0].lataCount).toBe(5);

    await repo.markSessionsSynced([created.id]);
    const synced = await repo.getSessionById(created.id);
    expect(synced?.synced).toBe(true);

    await repo.deleteSession(created.id);
    expect(await repo.listSessions()).toHaveLength(0);
  });
});
