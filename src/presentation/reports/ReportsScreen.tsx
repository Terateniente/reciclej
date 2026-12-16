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
import { POULTRY_CLASSES } from '@/src/core/constants/classes';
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
      Alert.alert('Sin datos', 'Graba al menos una sesión antes de exportar a CSV.');
      return;
    }
    setBusyAction('csv');
    try {
      const res = await exportSessionsToCsv(sessions);
      if (!res.shared) {
        Alert.alert('CSV generado', `Archivo guardado en: ${res.uri}`);
      }
    } catch (err) {
      Alert.alert('Error exportando CSV', err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPdf = async (mode: 'share' | 'print') => {
    if (sessions.length === 0) {
      Alert.alert('Sin datos', 'Graba al menos una sesión antes de generar el PDF.');
      return;
    }
    setBusyAction(mode === 'print' ? 'print' : 'pdf');
    try {
      await exportSessionsToPdf(sessions, mode);
    } catch (err) {
      Alert.alert('Error generando PDF', err instanceof Error ? err.message : 'Error desconocido');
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
        err instanceof Error ? err.message : 'No se pudo conectar con el servidor FastAPI.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Export Local Reports */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Exportar Reportes Locales</Text>
        <Text style={styles.cardSub}>
          {sessions.length} sesión(es) listas en SQLite. Compatible con Excel, WhatsApp y correo.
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
            style={[styles.actionBtn, styles.halfBtn, { backgroundColor: Palette.info }]}
            disabled={busyAction !== null}
            onPress={() => void handleExportPdf('share')}
          >
            {busyAction === 'pdf' ? (
              <ActivityIndicator color={Palette.white} />
            ) : (
              <Ionicons name="share-outline" size={18} color={Palette.white} />
            )}
            <Text style={styles.actionBtnLightText}>PDF / Compartir</Text>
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

      {/* Optional Phase-2 FastAPI Sync */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sincronización Opcional (FastAPI)</Text>
        <Text style={styles.cardSub}>
          Envía únicamente resúmenes numéricos ({unsyncedCount} pendientes). Nunca se suben
          imágenes ni videos.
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

      {/* Architecture & Class Integrity Check */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Verificación de Modelo y Privacidad</Text>
        <Text style={styles.checkLine}>• Inferencia: 100% local/offline (LiteRT / CoreML)</Text>
        <Text style={styles.checkLine}>
          • Permisos: solo CAMERA (sin almacenamiento de imágenes)
        </Text>
        <Text style={styles.checkLine}>
          • Clases fijas: {POULTRY_CLASSES.map((c) => `${c.id}=${c.name}`).join(' · ')}
        </Text>
        <Text style={styles.checkLine}>
          • Configuración actual: imgsz={settings.inputSize}, conf=
          {settings.confidenceThreshold.toFixed(2)}, {settings.targetFps} FPS
        </Text>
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
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
  },
  cardSub: {
    color: Palette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  actionBtnDarkText: {
    color: Palette.bg,
    fontWeight: '800',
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
    borderColor: Palette.border,
  },
  input: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Palette.text,
    fontSize: 14,
  },
  checkLine: {
    color: Palette.textSecondary,
    fontSize: 12,
    lineHeight: 19,
  },
});
