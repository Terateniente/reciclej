import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCameraPermission } from 'react-native-vision-camera';
import { POULTRY_CLASSES, type PoultryClassId } from '@/src/core/constants/classes';
import { Palette } from '@/src/core/theme/palette';
import type { Detection } from '@/src/domain/entities/detection';
import { DetectionOverlay } from '@/src/presentation/camera/DetectionOverlay';
import { NativeYoloCamera } from '@/src/presentation/camera/NativeYoloCamera';
import { useYoloModel } from '@/src/presentation/camera/useYoloModel';
import { useAppStore, type ModelInputSize } from '@/src/presentation/store/useAppStore';

function buildSimulatedDetections(tick: number, minConf: number): Detection[] {
  const driftX = Math.sin(tick * 0.28) * 0.04;
  const driftY = Math.cos(tick * 0.22) * 0.03;

  const base: Array<{
    id: string;
    classId: PoultryClassId;
    className: 'Gallina' | 'Gallo' | 'Pollo';
    confidence: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    {
      id: 'sim-0',
      classId: 0,
      className: 'Gallina',
      confidence: 0.91,
      x: 0.1 + driftX,
      y: 0.28 + driftY,
      w: 0.26,
      h: 0.24,
    },
    {
      id: 'sim-1',
      classId: 0,
      className: 'Gallina',
      confidence: 0.84,
      x: 0.44 - driftX * 0.7,
      y: 0.48 - driftY,
      w: 0.24,
      h: 0.22,
    },
    {
      id: 'sim-2',
      classId: 1,
      className: 'Gallo',
      confidence: 0.88,
      x: 0.62 + driftX * 0.5,
      y: 0.2 + driftY * 0.6,
      w: 0.27,
      h: 0.28,
    },
    {
      id: 'sim-3',
      classId: 2,
      className: 'Pollo',
      confidence: 0.78,
      x: 0.22 - driftX * 0.5,
      y: 0.64 + driftY * 0.8,
      w: 0.18,
      h: 0.16,
    },
    {
      id: 'sim-4',
      classId: 2,
      className: 'Pollo',
      confidence: 0.69,
      x: 0.58 + driftX,
      y: 0.68 - driftY * 0.5,
      w: 0.17,
      h: 0.15,
    },
  ];

  return base
    .filter((item) => item.confidence >= minConf)
    .map((item) => ({
      id: item.id,
      classId: item.classId,
      className: item.className,
      confidence: item.confidence,
      box: {
        x: Math.max(0.02, Math.min(0.95 - item.w, item.x)),
        y: Math.max(0.02, Math.min(0.95 - item.h, item.y)),
        width: item.w,
        height: item.h,
      },
    }));
}

export function CameraScreen() {
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );
  const { hasPermission, requestPermission } = useCameraPermission();
  const yoloModel = useYoloModel();

  const settings = useAppStore((s) => s.settings);
  const liveDetections = useAppStore((s) => s.liveDetections);
  const liveCounts = useAppStore((s) => s.liveCounts);
  const currentFps = useAppStore((s) => s.currentFps);
  const inferenceMs = useAppStore((s) => s.inferenceMs);
  const isSimulationMode = useAppStore((s) => s.isSimulationMode);
  const isRecording = useAppStore((s) => s.isRecording);
  const recordingStartedAt = useAppStore((s) => s.recordingStartedAt);
  const recordingPeakCounts = useAppStore((s) => s.recordingPeakCounts);

  const pushFrameResult = useAppStore((s) => s.pushFrameResult);
  const setSimulationMode = useAppStore((s) => s.setSimulationMode);
  const startRecording = useAppStore((s) => s.startRecording);
  const cancelRecording = useAppStore((s) => s.cancelRecording);
  const stopAndSaveRecording = useAppStore((s) => s.stopAndSaveRecording);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  // Auto-enable simulation on Web so the UI can be previewed cleanly
  useEffect(() => {
    if (Platform.OS === 'web' && !isSimulationMode) {
      setSimulationMode(true);
    }
  }, [isSimulationMode, setSimulationMode]);

  // Simulation loop at targetFps when Simulation Mode is active
  useEffect(() => {
    if (!isSimulationMode || !isFocused) return;
    let tick = 0;
    const intervalMs = Math.round(1000 / Math.max(1, settings.targetFps));
    const timer = setInterval(() => {
      tick++;
      const simulated = buildSimulatedDetections(tick, settings.confidenceThreshold);
      pushFrameResult(simulated, settings.targetFps, 24 + (tick % 7));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [
    isSimulationMode,
    isFocused,
    settings.targetFps,
    settings.confidenceThreshold,
    pushFrameResult,
  ]);

  // Live recording timer
  useEffect(() => {
    if (!isRecording || !recordingStartedAt) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - recordingStartedAt) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [isRecording, recordingStartedAt]);

  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setViewport({ width, height });
  }, []);

  const handleImportModel = useCallback(async () => {
    try {
      await yoloModel.importLocalModel();
      setSimulationMode(false);
    } catch (err) {
      Alert.alert(
        'Error al importar modelo',
        err instanceof Error ? err.message : 'Verifica que el archivo sea un .tflite válido.'
      );
    }
  }, [yoloModel, setSimulationMode]);

  const handleConfirmSave = useCallback(async () => {
    try {
      const saved = await stopAndSaveRecording(sessionName, sessionNotes);
      setSaveModalOpen(false);
      setSessionName('');
      setSessionNotes('');
      if (saved) {
        Alert.alert(
          'Sesión guardada en SQLite',
          `${saved.name}: ${saved.counts.Gallina} Gallina(s), ${saved.counts.Gallo} Gallo(s), ${saved.counts.Pollo} Pollo(s).`
        );
      }
    } catch (err) {
      Alert.alert(
        'Error al guardar',
        err instanceof Error ? err.message : 'No se pudo guardar la sesión.'
      );
    }
  }, [sessionName, sessionNotes, stopAndSaveRecording]);

  const showNativeCamera = !isSimulationMode && Platform.OS !== 'web' && hasPermission;

  return (
    <View style={styles.container}>
      {/* Camera / Simulation Viewport */}
      <View style={styles.viewport} onLayout={onViewportLayout}>
        {showNativeCamera ? (
          <NativeYoloCamera
            isActive={isFocused}
            model={yoloModel.model}
            inputSize={settings.inputSize}
            confidenceThreshold={settings.confidenceThreshold}
            iouThreshold={settings.iouThreshold}
            targetFps={settings.targetFps}
            onResult={pushFrameResult}
          />
        ) : isSimulationMode ? (
          <View style={styles.simCanvas}>
            <Text style={styles.simBadge}>MODO SIMULACIÓN YOLO11n</Text>
            <Text style={styles.simHint}>
              Generando detecciones sintéticas para validar cajas, conteos, SQLite y reportes.
            </Text>
          </View>
        ) : (
          <View style={styles.permissionCard}>
            <Ionicons name="videocam-outline" size={44} color={Palette.primary} />
            <Text style={styles.permissionTitle}>Permiso de Cámara Requerido</Text>
            <Text style={styles.permissionText}>
              Avícola Visión ejecuta YOLO11n localmente en tu teléfono sin conexión a internet y no
              guarda fotos ni videos.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={requestPermission}>
              <Text style={styles.primaryBtnText}>Permitir Cámara</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => setSimulationMode(true)}
            >
              <Text style={styles.secondaryBtnText}>Probar en Modo Simulación</Text>
            </Pressable>
          </View>
        )}

        {/* Bounding boxes overlay */}
        <DetectionOverlay
          detections={liveDetections}
          width={viewport.width}
          height={viewport.height}
        />

        {/* Top HUD */}
        <View style={styles.topHud}>
          <View style={styles.telemetryPill}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isSimulationMode
                    ? Palette.warning
                    : yoloModel.status === 'ready'
                      ? Palette.primary
                      : Palette.danger,
                },
              ]}
            />
            <Text style={styles.telemetryText}>
              {isSimulationMode
                ? 'Simulación'
                : yoloModel.status === 'ready'
                  ? `LiteRT · ${yoloModel.delegateLabel}`
                  : yoloModel.status === 'loading'
                    ? 'Cargando .tflite...'
                    : 'Sin modelo .tflite'}
            </Text>
            <Text style={styles.telemetryDivider}>|</Text>
            <Text style={styles.telemetryMetric}>{currentFps.toFixed(1)} FPS</Text>
            <Text style={styles.telemetryDivider}>|</Text>
            <Text style={styles.telemetryMetric}>{inferenceMs} ms</Text>
          </View>

          <View style={styles.hudActions}>
            <Pressable
              style={[
                styles.iconBtn,
                isSimulationMode && styles.iconBtnActive,
              ]}
              onPress={() => setSimulationMode(!isSimulationMode)}
              accessibilityLabel="Alternar modo simulación"
            >
              <Ionicons
                name={isSimulationMode ? 'flask' : 'flask-outline'}
                size={18}
                color={isSimulationMode ? Palette.bg : Palette.text}
              />
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => setSettingsOpen(true)}
              accessibilityLabel="Configurar inferencia YOLO"
            >
              <Ionicons name="options-outline" size={18} color={Palette.text} />
            </Pressable>
          </View>
        </View>

        {/* Missing .tflite helper banner */}
        {!isSimulationMode && yoloModel.status !== 'ready' && Platform.OS !== 'web' && (
          <View style={styles.modelBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modelBannerTitle}>
                {yoloModel.status === 'error'
                  ? 'Error al cargar aves.tflite'
                  : 'Falta importar tu modelo aves.tflite'}
              </Text>
              <Text style={styles.modelBannerSub}>
                {yoloModel.errorMessage ??
                  'Exporta best.pt con scripts/yolo/export_tflite.py e impórtalo aquí o activa el Modo Simulación.'}
              </Text>
            </View>
            <Pressable style={styles.importBtn} onPress={handleImportModel}>
              <Text style={styles.importBtnText}>Importar .tflite</Text>
            </Pressable>
          </View>
        )}

        {/* Active Recording Indicator */}
        {isRecording && (
          <View style={styles.recBanner}>
            <View style={styles.recDot} />
            <Text style={styles.recText}>
              SESIÓN ACTIVA · {elapsedSec}s · Pico: {recordingPeakCounts.total} aves
            </Text>
          </View>
        )}
      </View>

      {/* Bottom Live Counts & Session Controls */}
      <View style={styles.bottomPanel}>
        <View style={styles.countsRow}>
          {POULTRY_CLASSES.map((cls) => {
            const count = liveCounts[cls.name];
            return (
              <View
                key={cls.id}
                style={[styles.countCard, { borderColor: cls.color }]}
              >
                <Text style={[styles.countLabel, { color: cls.color }]}>
                  {cls.id}: {cls.name}
                </Text>
                <Text style={styles.countValue}>{count}</Text>
              </View>
            );
          })}
          <View style={[styles.countCard, styles.totalCard]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.countValue}>{liveCounts.total}</Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          {!isRecording ? (
            <Pressable style={styles.recordBtn} onPress={startRecording}>
              <Ionicons name="radio-button-on" size={20} color={Palette.white} />
              <Text style={styles.recordBtnText}>Iniciar Sesión de Conteo</Text>
            </Pressable>
          ) : (
            <>
              <Pressable style={styles.cancelRecBtn} onPress={cancelRecording}>
                <Ionicons name="close" size={20} color={Palette.text} />
                <Text style={styles.cancelRecText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={styles.saveRecBtn}
                onPress={() => setSaveModalOpen(true)}
              >
                <Ionicons name="save-outline" size={20} color={Palette.bg} />
                <Text style={styles.saveRecText}>Detener y Guardar</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>

      {/* Save Session Modal */}
      <Modal
        visible={saveModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSaveModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Guardar Sesión en SQLite</Text>
            <Text style={styles.modalSubtitle}>
              Pico registrado — Gallina: {recordingPeakCounts.Gallina} · Gallo:{' '}
              {recordingPeakCounts.Gallo} · Pollo: {recordingPeakCounts.Pollo}
            </Text>

            <Text style={styles.inputLabel}>Nombre del galpón o lote</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Galpón Norte — Lote A"
              placeholderTextColor={Palette.textMuted}
              value={sessionName}
              onChangeText={setSessionName}
            />

            <Text style={styles.inputLabel}>Notas (opcional)</Text>
            <TextInput
              style={[styles.input, { height: 72, textAlignVertical: 'top' }]}
              placeholder="Observaciones de iluminación, alimentación..."
              placeholderTextColor={Palette.textMuted}
              multiline
              value={sessionNotes}
              onChangeText={setSessionNotes}
            />

            <Text style={styles.privacyNote}>
              Privacidad: solo se almacenan conteos y métricas; ninguna imagen es guardada.
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setSaveModalOpen(false)}
              >
                <Text style={styles.modalCancelText}>Seguir contando</Text>
              </Pressable>
              <Pressable style={styles.modalSaveBtn} onPress={handleConfirmSave}>
                <Text style={styles.modalSaveText}>Guardar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Inference Settings Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView>
              <Text style={styles.modalTitle}>Parámetros de Inferencia YOLO11n</Text>

              <Text style={styles.inputLabel}>
                Umbral de confianza: {Math.round(settings.confidenceThreshold * 100)}%
              </Text>
              <View style={styles.chipRow}>
                {[0.15, 0.25, 0.35, 0.5].map((val) => (
                  <Pressable
                    key={val}
                    style={[
                      styles.chip,
                      settings.confidenceThreshold === val && styles.chipActive,
                    ]}
                    onPress={() => updateSettings({ confidenceThreshold: val })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        settings.confidenceThreshold === val && styles.chipTextActive,
                      ]}
                    >
                      {val.toFixed(2)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.inputLabel}>
                FPS objetivo (recomendado 5–10 FPS): {settings.targetFps} FPS
              </Text>
              <View style={styles.chipRow}>
                {[5, 6, 8, 10].map((fps) => (
                  <Pressable
                    key={fps}
                    style={[
                      styles.chip,
                      settings.targetFps === fps && styles.chipActive,
                    ]}
                    onPress={() => updateSettings({ targetFps: fps })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        settings.targetFps === fps && styles.chipTextActive,
                      ]}
                    >
                      {fps} FPS
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.inputLabel}>
                Resolución de entrada (imgsz): {settings.inputSize}×{settings.inputSize}
              </Text>
              <View style={styles.chipRow}>
                {([320, 416, 640] as ModelInputSize[]).map((size) => (
                  <Pressable
                    key={size}
                    style={[
                      styles.chip,
                      settings.inputSize === size && styles.chipActive,
                    ]}
                    onPress={() => updateSettings({ inputSize: size })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        settings.inputSize === size && styles.chipTextActive,
                      ]}
                    >
                      {size}px
                    </Text>
                  </Pressable>
                ))}
              </View>

              {Platform.OS !== 'web' && (
                <Pressable
                  style={[styles.secondaryBtn, { marginTop: 14 }]}
                  onPress={handleImportModel}
                >
                  <Text style={styles.secondaryBtnText}>
                    Cargar / Reemplazar archivo .tflite desde el teléfono
                  </Text>
                </Pressable>
              )}

              <Pressable
                style={[styles.modalSaveBtn, { marginTop: 16 }]}
                onPress={() => setSettingsOpen(false)}
              >
                <Text style={styles.modalSaveText}>Listo</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  viewport: {
    flex: 1,
    backgroundColor: '#050811',
    position: 'relative',
    overflow: 'hidden',
  },
  simCanvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#0E1729',
  },
  simBadge: {
    color: Palette.warning,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  simHint: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 300,
  },
  permissionCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  permissionTitle: {
    color: Palette.text,
    fontSize: 18,
    fontWeight: '700',
  },
  permissionText: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  primaryBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 6,
  },
  primaryBtnText: {
    color: Palette.bg,
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
  },
  topHud: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  telemetryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(11, 17, 32, 0.84)',
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  telemetryText: {
    color: Palette.text,
    fontSize: 11,
    fontWeight: '700',
  },
  telemetryDivider: {
    color: Palette.textMuted,
    fontSize: 11,
  },
  telemetryMetric: {
    color: Palette.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  hudActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(11, 17, 32, 0.84)',
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: Palette.warning,
    borderColor: Palette.warning,
  },
  modelBanner: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(17, 24, 39, 0.94)',
    borderWidth: 1,
    borderColor: Palette.warning,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modelBannerTitle: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '700',
  },
  modelBannerSub: {
    color: Palette.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  importBtn: {
    backgroundColor: Palette.warning,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  importBtnText: {
    color: Palette.bg,
    fontSize: 12,
    fontWeight: '700',
  },
  recBanner: {
    position: 'absolute',
    top: 56,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 6,
  },
  recDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Palette.white,
  },
  recText: {
    color: Palette.white,
    fontSize: 11,
    fontWeight: '800',
  },
  bottomPanel: {
    backgroundColor: Palette.surface,
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    padding: 12,
    gap: 10,
  },
  countsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  countCard: {
    flex: 1,
    backgroundColor: Palette.surfaceElevated,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  totalCard: {
    borderColor: Palette.border,
  },
  countLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  totalLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Palette.textSecondary,
  },
  countValue: {
    color: Palette.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  recordBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primaryDark,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  recordBtnText: {
    color: Palette.white,
    fontSize: 14,
    fontWeight: '700',
  },
  cancelRecBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  cancelRecText: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '600',
  },
  saveRecBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primary,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  saveRecText: {
    color: Palette.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 18,
    maxHeight: '85%',
  },
  modalTitle: {
    color: Palette.text,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  modalSubtitle: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginBottom: 14,
  },
  inputLabel: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 6,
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
  privacyNote: {
    color: Palette.textMuted,
    fontSize: 11,
    marginTop: 10,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
  },
  modalCancelText: {
    color: Palette.textSecondary,
    fontWeight: '600',
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Palette.primary,
    alignItems: 'center',
  },
  modalSaveText: {
    color: Palette.bg,
    fontWeight: '800',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  chipActive: {
    backgroundColor: Palette.primary,
    borderColor: Palette.primary,
  },
  chipText: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: Palette.bg,
    fontWeight: '800',
  },
});
