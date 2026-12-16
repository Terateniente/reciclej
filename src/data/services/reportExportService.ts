import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { InspectionSession } from '@/src/domain/entities/detection';
import {
  aggregateDashboardStats,
  buildSessionsCsv,
  buildSessionsReportHtml,
} from '@/src/domain/usecases/reports';

function timestampSlug(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '_',
    pad(date.getHours()),
    pad(date.getMinutes()),
  ].join('');
}

export async function exportSessionsToCsv(
  sessions: readonly InspectionSession[]
): Promise<{ uri: string; shared: boolean }> {
  const csv = buildSessionsCsv(sessions);
  const filename = `avicola_vision_${timestampSlug()}.csv`;

  if (Platform.OS === 'web') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    return { uri: filename, shared: true };
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(csv);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Compartir reporte CSV de Avícola Visión',
      UTI: 'public.comma-separated-values-text',
    });
  }

  return { uri: file.uri, shared: canShare };
}

export async function exportSessionsToPdf(
  sessions: readonly InspectionSession[],
  action: 'share' | 'print' = 'share'
): Promise<{ uri: string | null; completed: boolean }> {
  const stats = aggregateDashboardStats(sessions);
  const html = buildSessionsReportHtml(sessions, stats);

  if (action === 'print' || Platform.OS === 'web') {
    await Print.printAsync({ html });
    return { uri: null, completed: true };
  }

  const { uri } = await Print.printToFileAsync({ html });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Compartir reporte PDF de Avícola Visión',
      UTI: 'com.adobe.pdf',
    });
  }

  return { uri, completed: canShare };
}
