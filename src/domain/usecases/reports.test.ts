import { describe, expect, it } from 'vitest';
import type { InspectionSession } from '@/src/domain/entities/detection';
import {
  aggregateDashboardStats,
  buildSessionsCsv,
  buildSessionsReportHtml,
  buildSyncPayload,
} from '@/src/domain/usecases/reports';

const sampleSessions: InspectionSession[] = [
  {
    id: 'ses_1',
    name: 'Punto Verde "Central", Módulo 1',
    startedAt: Date.UTC(2026, 6, 10, 9, 0, 0),
    endedAt: Date.UTC(2026, 6, 10, 9, 1, 30),
    durationSec: 90,
    avgFps: 8.0,
    peakTotal: 6,
    counts: { Lata: 10, Carton: 5, Vidrio: 5, total: 20 },
    avgConfidence: 0.88,
    modelName: 'reciclaje.tflite (640px)',
    notes: 'Jornada mañana',
    synced: false,
  },
  {
    id: 'ses_2',
    name: 'Cafetería Norte',
    startedAt: Date.UTC(2026, 6, 11, 14, 0, 0),
    endedAt: Date.UTC(2026, 6, 11, 14, 2, 0),
    durationSec: 120,
    avgFps: 10.0,
    peakTotal: 9,
    counts: { Lata: 20, Carton: 5, Vidrio: 5, total: 30 },
    avgConfidence: 0.8,
    modelName: 'reciclaje.tflite (640px)',
    notes: '',
    synced: true,
  },
];

describe('EcoVisión recycling reports & dashboard aggregation', () => {
  it('aggregates KPI totals, CO2 impact, percentages, and daily trend', () => {
    const stats = aggregateDashboardStats(sampleSessions);
    expect(stats.totalSessions).toBe(2);
    expect(stats.unsyncedSessions).toBe(1);
    expect(stats.totals).toEqual({ Lata: 30, Carton: 10, Vidrio: 10, total: 50 });
    expect(stats.percentages.Lata).toBeCloseTo(60, 1);
    expect(stats.percentages.Carton).toBeCloseTo(20, 1);
    expect(stats.percentages.Vidrio).toBeCloseTo(20, 1);
    expect(stats.co2SavedGrams).toBe(30 * 140 + 10 * 85 + 10 * 120);
    expect(stats.avgFps).toBeCloseTo(9.0, 2);
    expect(stats.peakTotal).toBe(9);
    expect(stats.dailyTrend).toHaveLength(2);
  });

  it('generates RFC-4180 UTF-8 CSV with BOM and bin columns', () => {
    const csv = buildSessionsCsv(sampleSessions);
    expect(csv.startsWith('\uFEFFID,Sesion,')).toBe(true);
    expect(csv).toContain('Lata_TachoAmarillo,Carton_TachoAzul,Vidrio_TachoVerde');
    expect(csv).toContain('"Punto Verde ""Central"", Módulo 1"');
  });

  it('escapes HTML safely in PDF report', () => {
    const stats = aggregateDashboardStats(sampleSessions);
    const html = buildSessionsReportHtml(sampleSessions, stats);
    expect(html).toContain('EcoVisión — Reporte de Clasificación de Reciclaje');
    expect(html).toContain('Punto Verde &quot;Central&quot;, Módulo 1');
  });

  it('builds privacy-preserving sync payload with only unsynced sessions and zero images', () => {
    const payload = buildSyncPayload(sampleSessions);
    expect(payload.sessions).toHaveLength(1);
    expect(payload.sessions[0].session_id).toBe('ses_1');
    expect(payload.sessions[0].counts).toEqual({
      lata: 10,
      carton: 5,
      vidrio: 5,
      total: 20,
    });
    expect(JSON.stringify(payload)).not.toContain('image');
  });
});
