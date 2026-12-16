import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MODEL_BENCHMARK, RECYCLE_CLASSES } from '@/src/core/constants/classes';
import { Palette } from '@/src/core/theme/palette';
import { getSessionRepository } from '@/src/data/repositories/sqliteSessionRepository';
import {
  exportSessionsToCsv,
  exportSessionsToPdf,
} from '@/src/data/services/reportExportService';
import { syncSessionsWithBackend } from '@/src/data/services/syncService';
import { useAppStore } from '@/src/presentation/store/useAppStore';

export function ReportsScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const loadSessions = useAppStore((s) => s.loadSessions);

  const [busyAction, setBusyAction] = useState<'csv' | 'pdf' | 'print' | 'sync' | null>(null);
  const unsyncedCount = sessions.filter((s) => !s.synced).length;

  const handleExportCsv = async () => {
    if (sessions.length === 0) {
      Alert.alert('Sin datos', 'Registra al menos una sesión antes de exportar a CSV.');
      return;
    }
    setBusyAction('csv');
    try {
      const res = await exportSessionsToCsv(sessions);
      if (!res.shared) {
        Alert.alert('CSV guardado', `Archivo en: ${res.uri}`);
      }
    } catch (err) {
      Alert.alert('Error CSV', err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPdf = async (mode: 'share' | 'print') => {
    if (sessions.length === 0) {
      Alert.alert('Sin datos', 'Registra al menos una sesión antes de generar el PDF.');
      return;
    }
    setBusyAction(mode === 'print' ? 'print' : 'pdf');
    try {
      await exportSessionsToPdf(sessions, mode);
    } catch (err) {
      Alert.alert('Error PDF', err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSync = async () => {
    setBusyAction('sync');
    try {
      const repo = getSessionRepository();
      const result = await syncSessionsWithBackend(settings.backendUrl, sessions, repo);
      await loadSessions();
      Alert.alert('Sincronización', result.message);
    } catch (err) {
      Alert.alert(
        'Error al sincronizar',
        err instanceof Error ? err.message : 'No se pudo conectar con FastAPI.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Export Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Exportar Reportes de Reciclaje</Text>
        <Text style={styles.cardSub}>
          {sessions.length} sesión(es) locales en SQLite listas para Excel, WhatsApp o informe
          universitario.
        </Text>

        <Pressable
          style={[styles.actionBtn, { backgroundColor: Palette.primary }]}
          disabled={busyAction !== null}
          onPress={() => void handleExportCsv()}
        >
          {busyAction === 'csv' ? (
            <ActivityIndicator color={Palette.bg} />
          ) : (
            <Ionicons name="document-text-outline" size={20} color={Palette.bg} />
          )}
          <Text style={styles.actionBtnDarkText}>Exportar y Compartir CSV</Text>
        </Pressable>

        <View style={styles.rowBtns}>
          <Pressable
            style={[styles.actionBtn, styles.halfBtn, { backgroundColor: Palette.accent }]}
            disabled={busyAction !== null}
            onPress={() => void handleExportPdf('share')}
          >
            {busyAction === 'pdf' ? (
              <ActivityIndicator color={Palette.bg} />
            ) : (
              <Ionicons name="share-outline" size={18} color={Palette.bg} />
            )}
            <Text style={styles.actionBtnDarkText}>PDF / Compartir</Text>
          </Pressable>

          <Pressable
            style={[styles.actionBtn, styles.halfBtn, styles.outlineBtn]}
            disabled={busyAction !== null}
            onPress={() => void handleExportPdf('print')}
          >
            {busyAction === 'print' ? (
              <ActivityIndicator color={Palette.text} />
            ) : (
              <Ionicons name="print-outline" size={18} color={Palette.text} />
            )}
            <Text style={styles.actionBtnLightText}>Imprimir</Text>
          </Pressable>
        </View>
      </View>

      {/* Model Benchmark Card (from D:\Malu) */}
      <View style={styles.card}>
        <View style={styles.modelHeader}>
          <Ionicons name="hardware-chip-outline" size={18} color={Palette.primary} />
          <Text style={styles.cardTitle}>Modelo Integrado (D:\Malu)</Text>
        </View>
        <View style={styles.metricGrid}>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{MODEL_BENCHMARK.valMap50}%</Text>
            <Text style={styles.metricLabel}>Val mAP@50</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{MODEL_BENCHMARK.valPrecision}%</Text>
            <Text style={styles.metricLabel}>Precisión</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{MODEL_BENCHMARK.totalInstances}</Text>
            <Text style={styles.metricLabel}>Instancias</Text>
          </View>
        </View>
        <Text style={styles.checkLine}>
          • Arquitectura: {MODEL_BENCHMARK.architecture} · {MODEL_BENCHMARK.epochs} épocas ·{' '}
          {MODEL_BENCHMARK.datasetImages} imágenes
        </Text>
        <Text style={styles.checkLine}>
          • Clases: {RECYCLE_CLASSES.map((c) => `${c.id}=${c.displayName} (${c.binName.replace('Tacho ', '')})`).join(' · ')}
        </Text>
        <Text style={styles.checkLine}>
          • Inferencia 100% local/offline · Solo permiso de cámara
        </Text>
      </View>

      {/* Optional FastAPI Sync */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sincronización Opcional (FastAPI)</Text>
        <Text style={styles.cardSub}>
          Envía únicamente conteos resumidos ({unsyncedCount} pendientes). Nunca sube imágenes.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="http://192.168.1.50:8000"
          placeholderTextColor={Palette.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={settings.backendUrl}
          onChangeText={(text) => updateSettings({ backendUrl: text })}
        />
        <Pressable
          style={[styles.actionBtn, styles.outlineBtn]}
          disabled={busyAction !== null}
          onPress={() => void handleSync()}
        >
          {busyAction === 'sync' ? (
            <ActivityIndicator color={Palette.primary} />
          ) : (
            <Ionicons name="cloud-upload-outline" size={18} color={Palette.primary} />
          )}
          <Text style={[styles.actionBtnLightText, { color: Palette.primary }]}>
            Sincronizar Resúmenes ({unsyncedCount})
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 12,
  },
  modelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    color: Palette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    backgroundColor: Palette.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingVertical: 10,
    alignItems: 'center',
  },
  metricValue: {
    color: Palette.primary,
    fontSize: 17,
    fontWeight: '900',
  },
  metricLabel: {
    color: Palette.textMuted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  actionBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    gap: 8,
  },
  actionBtnDarkText: {
    color: Palette.bg,
    fontWeight: '900',
    fontSize: 14,
  },
  actionBtnLightText: {
    color: Palette.text,
    fontWeight: '700',
    fontSize: 14,
  },
  rowBtns: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtn: {
    flex: 1,
  },
  outlineBtn: {
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
  },
  input: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: Palette.text,
    fontSize: 14,
  },
  checkLine: {
    color: Palette.textSecondary,
    fontSize: 12,
    lineHeight: 19,
  },
});
