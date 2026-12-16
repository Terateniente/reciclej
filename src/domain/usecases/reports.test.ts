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
    name: 'Galpón "Norte", Lote 1',
    startedAt: Date.UTC(2026, 6, 10, 9, 0, 0),
    endedAt: Date.UTC(2026, 6, 10, 9, 1, 30),
    durationSec: 90,
    avgFps: 8.0,
    peakTotal: 15,
    counts: { Gallina: 10, Gallo: 2, Pollo: 8, total: 20 },
    avgConfidence: 0.85,
    modelName: 'aves.tflite (640px)',
    notes: 'Sin novedades',
    synced: false,
  },
  {
    id: 'ses_2',
    name: 'Galpón Sur',
    startedAt: Date.UTC(2026, 6, 11, 14, 0, 0),
    endedAt: Date.UTC(2026, 6, 11, 14, 2, 0),
    durationSec: 120,
    avgFps: 10.0,
    peakTotal: 30,
    counts: { Gallina: 20, Gallo: 3, Pollo: 7, total: 30 },
    avgConfidence: 0.75,
    modelName: 'aves.tflite (416px)',
    notes: '',
    synced: true,
  },
];

describe('reports & dashboard aggregation', () => {
  it('aggregates KPI totals, percentages, and daily trend', () => {
    const stats = aggregateDashboardStats(sampleSessions);
    expect(stats.totalSessions).toBe(2);
    expect(stats.unsyncedSessions).toBe(1);
    expect(stats.totals).toEqual({ Gallina: 30, Gallo: 5, Pollo: 15, total: 50 });
    expect(stats.percentages.Gallina).toBeCloseTo(60, 1);
    expect(stats.percentages.Gallo).toBeCloseTo(10, 1);
    expect(stats.percentages.Pollo).toBeCloseTo(30, 1);
    expect(stats.avgFps).toBeCloseTo(9.0, 2);
    expect(stats.avgConfidence).toBeCloseTo(0.8, 2);
    expect(stats.peakTotal).toBe(30);
    expect(stats.dailyTrend).toHaveLength(2);
  });

  it('generates RFC-4180 UTF-8 CSV with BOM and escaped quotes/commas', () => {
    const csv = buildSessionsCsv(sampleSessions);
    expect(csv.startsWith('\uFEFFID,Sesion,')).toBe(true);
    expect(csv).toContain('"Galpón ""Norte"", Lote 1"');
    expect(csv).toContain(',10,2,8,20,');
  });

  it('escapes HTML safely in PDF report', () => {
    const stats = aggregateDashboardStats(sampleSessions);
    const html = buildSessionsReportHtml(sampleSessions, stats);
    expect(html).toContain('Avícola Visión — Reporte de Conteo con YOLO11n');
    expect(html).toContain('Galpón &quot;Norte&quot;, Lote 1');
  });

  it('builds privacy-preserving sync payload with only unsynced sessions and zero images', () => {
    const payload = buildSyncPayload(sampleSessions);
    expect(payload.sessions).toHaveLength(1);
    expect(payload.sessions[0].session_id).toBe('ses_1');
    expect(payload.sessions[0].counts).toEqual({
      gallina: 10,
      gallo: 2,
      pollo: 8,
      total: 20,
    });
    expect(JSON.stringify(payload)).not.toContain('image');
  });
});
