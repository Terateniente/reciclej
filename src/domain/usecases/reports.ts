import { RECYCLE_CLASSES } from '@/src/core/constants/classes';
import type {
  InspectionSession,
  RecycleCounts,
} from '@/src/domain/entities/detection';
import { createEmptyCounts } from '@/src/domain/entities/detection';

export interface DailyTrendPoint {
  dateKey: string;
  label: string;
  Lata: number;
  Carton: number;
  Vidrio: number;
  total: number;
}

export interface DashboardStats {
  totalSessions: number;
  unsyncedSessions: number;
  totals: RecycleCounts;
  percentages: {
    Lata: number;
    Carton: number;
    Vidrio: number;
  };
  co2SavedGrams: number;
  avgFps: number;
  avgConfidence: number;
  peakTotal: number;
  dailyTrend: DailyTrendPoint[];
}

export interface SessionSyncSummary {
  session_id: string;
  name: string;
  started_at: string;
  ended_at: string;
  duration_sec: number;
  avg_fps: number;
  avg_confidence: number;
  peak_total: number;
  counts: {
    lata: number;
    carton: number;
    vidrio: number;
    total: number;
  };
  model_name: string;
  notes: string;
}

export function aggregateDashboardStats(
  sessions: readonly InspectionSession[]
): DashboardStats {
  const totals = createEmptyCounts();
  let fpsSum = 0;
  let confSum = 0;
  let peakTotal = 0;
  let unsyncedSessions = 0;

  const byDay = new Map<string, DailyTrendPoint>();

  for (const s of sessions) {
    totals.Lata += s.counts.Lata;
    totals.Carton += s.counts.Carton;
    totals.Vidrio += s.counts.Vidrio;
    totals.total += s.counts.total;
    fpsSum += s.avgFps;
    confSum += s.avgConfidence;
    if (s.peakTotal > peakTotal) peakTotal = s.peakTotal;
    if (!s.synced) unsyncedSessions++;

    const date = new Date(s.startedAt);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const dateKey = `${yyyy}-${mm}-${dd}`;
    const label = `${dd}/${mm}`;

    const existing = byDay.get(dateKey) ?? {
      dateKey,
      label,
      Lata: 0,
      Carton: 0,
      Vidrio: 0,
      total: 0,
    };

    existing.Lata += s.counts.Lata;
    existing.Carton += s.counts.Carton;
    existing.Vidrio += s.counts.Vidrio;
    existing.total += s.counts.total;
    byDay.set(dateKey, existing);
  }

  const count = sessions.length;
  const denom = totals.total > 0 ? totals.total : 1;

  const co2SavedGrams =
    totals.Lata * RECYCLE_CLASSES[0].co2GramsPerUnit +
    totals.Carton * RECYCLE_CLASSES[1].co2GramsPerUnit +
    totals.Vidrio * RECYCLE_CLASSES[2].co2GramsPerUnit;

  const dailyTrend = Array.from(byDay.values())
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .slice(-7);

  return {
    totalSessions: count,
    unsyncedSessions,
    totals,
    percentages: {
      Lata: totals.total > 0 ? (totals.Lata / denom) * 100 : 0,
      Carton: totals.total > 0 ? (totals.Carton / denom) * 100 : 0,
      Vidrio: totals.total > 0 ? (totals.Vidrio / denom) * 100 : 0,
    },
    co2SavedGrams,
    avgFps: count > 0 ? fpsSum / count : 0,
    avgConfidence: count > 0 ? confSum / count : 0,
    peakTotal,
    dailyTrend,
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC-4180 UTF-8 CSV (with BOM for Excel) of recycling sessions.
 */
export function buildSessionsCsv(sessions: readonly InspectionSession[]): string {
  const headers = [
    'ID',
    'Sesion',
    'Inicio_ISO',
    'Fin_ISO',
    'Duracion_seg',
    'Lata_TachoAmarillo',
    'Carton_TachoAzul',
    'Vidrio_TachoVerde',
    'Total_Reciclado',
    'Pico_EnEscena',
    'Confianza_Prom',
    'FPS_Prom',
    'Modelo',
    'Sincronizado',
    'Notas',
  ];

  const lines = [headers.join(',')];

  for (const s of sessions) {
    const row = [
      s.id,
      s.name,
      new Date(s.startedAt).toISOString(),
      new Date(s.endedAt).toISOString(),
      s.durationSec,
      s.counts.Lata,
      s.counts.Carton,
      s.counts.Vidrio,
      s.counts.total,
      s.peakTotal,
      s.avgConfidence.toFixed(3),
      s.avgFps.toFixed(1),
      s.modelName,
      s.synced ? 'SI' : 'NO',
      s.notes,
    ].map(escapeCsvCell);

    lines.push(row.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSessionsReportHtml(
  sessions: readonly InspectionSession[],
  stats: DashboardStats,
  generatedAt: Date = new Date()
): string {
  const dateStr = generatedAt.toLocaleString('es-ES');
  const co2Kg = (stats.co2SavedGrams / 1000).toFixed(2);

  const rowsHtml = sessions
    .map(
      (s) => `
      <tr>
        <td>${escapeHtml(s.name)}</td>
        <td>${escapeHtml(new Date(s.startedAt).toLocaleString('es-ES'))}</td>
        <td class="num">${s.durationSec}s</td>
        <td class="num c-lata">${s.counts.Lata}</td>
        <td class="num c-carton">${s.counts.Carton}</td>
        <td class="num c-vidrio">${s.counts.Vidrio}</td>
        <td class="num"><strong>${s.counts.total}</strong></td>
        <td class="num">${(s.avgConfidence * 100).toFixed(0)}%</td>
        <td class="num">${s.avgFps.toFixed(1)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Reporte EcoVisión - Clasificador Inteligente de Reciclaje</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 28px; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
    h1 { margin: 0 0 4px 0; font-size: 22px; color: #0f172a; }
    .subtitle { color: #475569; font-size: 12px; }
    .kpi-grid { display: flex; gap: 10px; margin-bottom: 22px; }
    .kpi { flex: 1; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
    .kpi-label { font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px; }
    .kpi-value { font-size: 22px; font-weight: 800; margin-top: 4px; }
    .c-lata { color: #ca8a04; }
    .c-carton { color: #0284c7; }
    .c-vidrio { color: #059669; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align: left; }
    th { background: #0f172a; color: #ffffff; font-weight: 600; }
    td.num, th.num { text-align: right; }
    footer { margin-top: 24px; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  </style>
</head>
<body>
  <header>
    <h1>EcoVisión — Reporte de Clasificación de Reciclaje (YOLOv8n)</h1>
    <div class="subtitle">Generado localmente el ${escapeHtml(dateStr)} · Inferencia 100% offline · CO₂ evitado est.: ${co2Kg} kg</div>
  </header>

  <section class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Sesiones</div>
      <div class="kpi-value">${stats.totalSessions}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Latas · Tacho Amarillo</div>
      <div class="kpi-value c-lata">${stats.totals.Lata}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Cartón · Tacho Azul</div>
      <div class="kpi-value c-carton">${stats.totals.Carton}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Vidrio · Tacho Verde</div>
      <div class="kpi-value c-vidrio">${stats.totals.Vidrio}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Reciclado</div>
      <div class="kpi-value">${stats.totals.total}</div>
    </div>
  </section>

  <table>
    <thead>
      <tr>
        <th>Sesión</th>
        <th>Fecha</th>
        <th class="num">Duración</th>
        <th class="num">Lata</th>
        <th class="num">Cartón</th>
        <th class="num">Vidrio</th>
        <th class="num">Total</th>
        <th class="num">Conf.</th>
        <th class="num">FPS</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="9">Sin sesiones registradas.</td></tr>'}
    </tbody>
  </table>

  <footer>
    EcoVisión · Clasificador Inteligente de Reciclaje (D:\\Malu) · Clases: 0=Lata (Amarillo), 1=Cartón (Azul), 2=Vidrio (Verde).
  </footer>
</body>
</html>`;
}

export function buildSyncPayload(
  sessions: readonly InspectionSession[]
): { sessions: SessionSyncSummary[] } {
  return {
    sessions: sessions
      .filter((s) => !s.synced)
      .map((s) => ({
        session_id: s.id,
        name: s.name,
        started_at: new Date(s.startedAt).toISOString(),
        ended_at: new Date(s.endedAt).toISOString(),
        duration_sec: s.durationSec,
        avg_fps: Number(s.avgFps.toFixed(2)),
        avg_confidence: Number(s.avgConfidence.toFixed(4)),
        peak_total: s.peakTotal,
        counts: {
          lata: s.counts.Lata,
          carton: s.counts.Carton,
          vidrio: s.counts.Vidrio,
          total: s.counts.total,
        },
        model_name: s.modelName,
        notes: s.notes,
      })),
  };
}
