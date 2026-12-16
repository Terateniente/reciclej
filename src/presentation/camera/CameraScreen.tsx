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
import {
  RECYCLE_CLASSES,
  type RecycleClassId,
  type RecycleClassName,
} from '@/src/core/constants/classes';
import { Palette } from '@/src/core/theme/palette';
import type { Detection } from '@/src/domain/entities/detection';
import { DetectionOverlay } from '@/src/presentation/camera/DetectionOverlay';
import { NativeYoloCamera } from '@/src/presentation/camera/NativeYoloCamera';
import { useYoloModel } from '@/src/presentation/camera/useYoloModel';
import { useAppStore, type ModelInputSize } from '@/src/presentation/store/useAppStore';

function buildSimulatedDetections(tick: number, minConf: number): Detection[] {
  const dx = Math.sin(tick * 0.28) * 0.04;
  const dy = Math.cos(tick * 0.22) * 0.03;

  const base: Array<{
    id: string;
    classId: RecycleClassId;
    className: RecycleClassName;
    confidence: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    {
      id: 'sim-lata',
      classId: 0,
      className: 'Lata',
      confidence: 0.96,
      x: 0.1 + dx,
      y: 0.28 + dy,
      w: 0.25,
      h: 0.28,
    },
    {
      id: 'sim-carton',
      classId: 1,
      className: 'Carton',
      confidence: 0.87,
      x: 0.42 - dx * 0.6,
      y: 0.42 - dy,
      w: 0.34,
      h: 0.25,
    },
    {
      id: 'sim-vidrio',
      classId: 2,
      className: 'Vidrio',
      confidence: 0.79,
      x: 0.65 + dx * 0.5,
      y: 0.18 + dy * 0.6,
      w: 0.22,
      h: 0.34,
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
        x: Math.max(0.03, Math.min(0.94 - item.w, item.x)),
        y: Math.max(0.06, Math.min(0.88 - item.h, item.y)),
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
  const accumulatedCounts = useAppStore((s) => s.accumulatedCounts);
  const lastClassTriggerMs = useAppStore((s) => s.lastClassTriggerMs);
  const lastDetectedBanner = useAppStore((s) => s.lastDetectedBanner);
  const currentFps = useAppStore((s) => s.currentFps);
  const inferenceMs = useAppStore((s) => s.inferenceMs);
  const isSimulationMode = useAppStore((s) => s.isSimulationMode);
  const isRecording = useAppStore((s) => s.isRecording);
  const recordingStartedAt = useAppStore((s) => s.recordingStartedAt);

  const pushFrameResult = useAppStore((s) => s.pushFrameResult);
  const setSimulationMode = useAppStore((s) => s.setSimulationMode);
  const resetAccumulatedCounts = useAppStore((s) => s.resetAccumulatedCounts);
  const startRecording = useAppStore((s) => s.startRecording);
  const cancelRecording = useAppStore((s) => s.cancelRecording);
  const stopAndSaveRecording = useAppStore((s) => s.stopAndSaveRecording);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  useEffect(() => {
    if (Platform.OS === 'web' && !isSimulationMode) {
      setSimulationMode(true);
    }
  }, [isSimulationMode, setSimulationMode]);

  // Cooldown bar refresh timer
  useEffect(() => {
    if (!isFocused) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (isRecording && recordingStartedAt) {
        setElapsedSec(Math.floor((t - recordingStartedAt) / 1000));
      } else {
        setElapsedSec(0);
      }
    }, 250);
    return () => clearInterval(id);
  }, [isFocused, isRecording, recordingStartedAt]);

  // Simulation loop at targetFps
  useEffect(() => {
    if (!isSimulationMode || !isFocused) return;
    let tick = 0;
    const intervalMs = Math.round(1000 / Math.max(1, settings.targetFps));
    const timer = setInterval(() => {
      tick++;
      const simulated = buildSimulatedDetections(tick, settings.confidenceThreshold);
      pushFrameResult(simulated, settings.targetFps, 19 + (tick % 8));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [
    isSimulationMode,
    isFocused,
    settings.targetFps,
    settings.confidenceThreshold,
    pushFrameResult,
  ]);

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
          'Sesión registrada',
          `${saved.name}: ${saved.counts.Lata} Lata(s) · ${saved.counts.Carton} Cartón · ${saved.counts.Vidrio} Vidrio.`
        );
      }
    } catch (err) {
      Alert.alert(
        'Error al guardar',
        err instanceof Error ? err.message : 'No se pudo guardar en SQLite.'
      );
    }
  }, [sessionName, sessionNotes, stopAndSaveRecording]);

  const handleFrameResult = useCallback(
    (detections: Detection[], fps: number, ms: number) => {
      setFrameError(null);
      pushFrameResult(detections, fps, ms);
    },
    [pushFrameResult]
  );

  const showNativeCamera = !isSimulationMode && Platform.OS !== 'web' && hasPermission;
  const activeBannerMeta = lastDetectedBanner
    ? RECYCLE_CLASSES.find((c) => c.name === lastDetectedBanner.className) ?? null
    : null;
  const cooldownMs = Math.max(500, settings.cooldownSec * 1000);

  return (
    <View style={styles.container}>
      {/* Live Camera / Simulation Viewport */}
      <View style={styles.viewport} onLayout={onViewportLayout}>
        {showNativeCamera ? (
          <NativeYoloCamera
            isActive={isFocused}
            model={yoloModel.model}
            inputSize={settings.inputSize}
            confidenceThreshold={settings.confidenceThreshold}
            iouThreshold={settings.iouThreshold}
            targetFps={settings.targetFps}
            onResult={handleFrameResult}
            onFrameError={setFrameError}
          />
        ) : isSimulationMode ? (
          <View style={styles.simCanvas}>
            <View style={styles.simPill}>
              <Ionicons name="sparkles" size={14} color={Palette.warning} />
              <Text style={styles.simBadge}>MODO SIMULACIÓN YOLOv8n</Text>
            </View>
            <Text style={styles.simHint}>
              Mostrando detección sintética de Lata, Cartón y Vidrio para probar cajas, cooldown y
              reportes.
            </Text>
          </View>
        ) : (
          <View style={styles.permissionCard}>
            <View style={styles.permissionIconWrap}>
              <Ionicons name="scan-outline" size={38} color={Palette.primary} />
            </View>
            <Text style={styles.permissionTitle}>Activa la Cámara IA</Text>
            <Text style={styles.permissionText}>
              EcoVisión clasifica Latas, Cartón y Vidrio en tiempo real 100% offline con tu modelo
              YOLOv8n y te indica el tacho exacto.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={requestPermission}>
              <Ionicons name="camera-outline" size={18} color={Palette.bg} />
              <Text style={styles.primaryBtnText}>Permitir Cámara</Text>
            </Pressable>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() => setSimulationMode(true)}
            >
              <Text style={styles.secondaryBtnText}>Probar Modo Simulación</Text>
            </Pressable>
          </View>
        )}

        {/* Modern corner-reticle bounding boxes */}
        <DetectionOverlay
          detections={liveDetections}
          width={viewport.width}
          height={viewport.height}
        />

        {/* Top Floating Glass HUD */}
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
                  ? `YOLOv8n · ${yoloModel.delegateLabel}`
                  : yoloModel.status === 'loading'
                    ? 'Cargando IA...'
                    : 'Sin modelo'}
            </Text>
            <Text style={styles.telemetryDivider}>·</Text>
            <Text style={styles.telemetryMetric}>{currentFps.toFixed(1)} FPS</Text>
            <Text style={styles.telemetryDivider}>·</Text>
            <Text style={styles.telemetryMetric}>{inferenceMs}ms</Text>
          </View>

          <View style={styles.hudActions}>
            <Pressable
              style={styles.iconBtn}
              onPress={resetAccumulatedCounts}
              accessibilityLabel="Reiniciar contadores"
            >
              <Ionicons name="refresh-outline" size={18} color={Palette.text} />
            </Pressable>
            <Pressable
              style={[styles.iconBtn, isSimulationMode && styles.iconBtnActive]}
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
              accessibilityLabel="Ajustes de inferencia"
            >
              <Ionicons name="options-outline" size={18} color={Palette.text} />
            </Pressable>
          </View>
        </View>

        {/* Active Recording Pill */}
        {isRecording && (
          <View style={styles.recBanner}>
            <View style={styles.recDot} />
            <Text style={styles.recText}>
              GRABANDO · {elapsedSec}s · {accumulatedCounts.total} reciclados
            </Text>
          </View>
        )}

        {/* Dynamic Recycling Bin Guidance Banner */}
        {activeBannerMeta && (
          <View
            style={[
              styles.binGuidanceBanner,
              {
                borderColor: activeBannerMeta.color,
                backgroundColor: activeBannerMeta.darkBg,
              },
            ]}
          >
            <View
              style={[
                styles.binIconBadge,
                { backgroundColor: activeBannerMeta.color },
              ]}
            >
              <Ionicons name={activeBannerMeta.icon} size={18} color={Palette.bg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.binGuidanceOverline}>
                DEPOSITAR {activeBannerMeta.displayName.toUpperCase()} EN
              </Text>
              <Text style={[styles.binGuidanceTitle, { color: activeBannerMeta.color }]}>
                {activeBannerMeta.binName.toUpperCase()} ({activeBannerMeta.binShort.split('·')[1]?.trim()})
              </Text>
            </View>
            <View style={styles.confBadge}>
              <Text style={styles.confBadgeText}>
                {Math.round((lastDetectedBanner?.confidence ?? 0) * 100)}%
              </Text>
            </View>
          </View>
        )}

        {/* Frame processor diagnostic pill (only shown if worklet throws) */}
        {frameError && !isSimulationMode && (
          <View style={styles.modelBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modelBannerTitle} numberOfLines={1}>
                Diagnóstico de inferencia
              </Text>
              <Text style={styles.modelBannerSub} numberOfLines={2}>
                {frameError}
              </Text>
            </View>
            <Pressable style={styles.importBtn} onPress={() => setFrameError(null)}>
              <Text style={styles.importBtnText}>OK</Text>
            </Pressable>
          </View>
        )}

        {/* Missing / Error Model Banner (compact, never obscures permission screen) */}
        {!isSimulationMode &&
          hasPermission &&
          yoloModel.status !== 'ready' &&
          yoloModel.status !== 'loading' &&
          Platform.OS !== 'web' && (
            <View style={styles.modelBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modelBannerTitle} numberOfLines={1}>
                  {yoloModel.status === 'error'
                    ? 'Error cargando reciclaje.tflite'
                    : 'Importar modelo .tflite'}
                </Text>
                <Text style={styles.modelBannerSub} numberOfLines={3}>
                  {yoloModel.errorMessage ??
                    'Selecciona reciclaje.tflite o activa el modo simulación.'}
                </Text>
              </View>
              <Pressable style={styles.importBtn} onPress={handleImportModel}>
                <Text style={styles.importBtnText}>Importar</Text>
              </Pressable>
            </View>
          )}
      </View>

      {/* Bottom Eco Monitoring Deck */}
      <View style={styles.bottomDeck}>
        {/* 3 Recycling Bin Cards with Live Cooldown Progress */}
        <View style={styles.countsRow}>
          {RECYCLE_CLASSES.map((cls) => {
            const inScene = liveCounts[cls.name];
            const accum = accumulatedCounts[cls.name];
            const lastTs = lastClassTriggerMs[cls.name];
            const progress =
              lastTs === 0 ? 1 : Math.min(1, Math.max(0, (nowMs - lastTs) / cooldownMs));
            const isActive = inScene > 0;

            return (
              <View
                key={cls.id}
                style={[
                  styles.binCard,
                  {
                    borderColor: isActive ? cls.color : Palette.border,
                    backgroundColor: isActive ? cls.darkBg : Palette.surfaceElevated,
                  },
                ]}
              >
                <View style={styles.binCardHeader}>
                  <Ionicons name={cls.icon} size={14} color={cls.color} />
                  <Text style={[styles.binCardName, { color: cls.color }]} numberOfLines={1}>
                    {cls.displayName}
                  </Text>
                </View>

                <View style={styles.binNumbersRow}>
                  <Text style={styles.binAccum}>{accum}</Text>
                  <Text style={styles.binInScene}>+{inScene}</Text>
                </View>

                <Text style={styles.binSubLabel} numberOfLines={1}>
                  {cls.binName.replace('Tacho ', '')}
                </Text>

                {/* Cooldown bar */}
                <View style={styles.cooldownTrack}>
                  <View
                    style={[
                      styles.cooldownFill,
                      {
                        width: `${Math.round(progress * 100)}%`,
                        backgroundColor: progress >= 1 ? cls.color : Palette.textMuted,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>

        {/* Thumb-Zone Session Action Row */}
        <View style={styles.controlsRow}>
          {!isRecording ? (
            <Pressable style={styles.recordBtn} onPress={startRecording}>
              <Ionicons name="leaf" size={18} color={Palette.bg} />
              <Text style={styles.recordBtnText}>
                Iniciar Sesión · {accumulatedCounts.total} acumulados
              </Text>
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
                <Ionicons name="checkmark-circle" size={20} color={Palette.bg} />
                <Text style={styles.saveRecText}>Guardar Sesión</Text>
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
            <Text style={styles.modalTitle}>Guardar Sesión de Reciclaje</Text>
            <Text style={styles.modalSubtitle}>
              Lata: {accumulatedCounts.Lata} · Cartón: {accumulatedCounts.Carton} · Vidrio:{' '}
              {accumulatedCounts.Vidrio} (Total: {accumulatedCounts.total})
            </Text>

            <Text style={styles.inputLabel}>Ubicación o Punto Verde</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Cafetería Central · Módulo 2"
              placeholderTextColor={Palette.textMuted}
              value={sessionName}
              onChangeText={setSessionName}
            />

            <Text style={styles.inputLabel}>Notas (opcional)</Text>
            <TextInput
              style={[styles.input, { height: 72, textAlignVertical: 'top' }]}
              placeholder="Observaciones de iluminación o volumen..."
              placeholderTextColor={Palette.textMuted}
              multiline
              value={sessionNotes}
              onChangeText={setSessionNotes}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setSaveModalOpen(false)}
              >
                <Text style={styles.modalCancelText}>Seguir</Text>
              </Pressable>
              <Pressable style={styles.modalSaveBtn} onPress={handleConfirmSave}>
                <Text style={styles.modalSaveText}>Guardar en SQLite</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Settings Sheet Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView>
              <Text style={styles.modalTitle}>Ajustes del Detector YOLOv8n</Text>

              <Text style={styles.inputLabel}>
                Confianza mínima: {Math.round(settings.confidenceThreshold * 100)}%
              </Text>
              <View style={styles.chipRow}>
                {[0.25, 0.35, 0.45, 0.6].map((val) => (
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
                Cooldown anti-duplicados: {settings.cooldownSec.toFixed(1)} s
              </Text>
              <View style={styles.chipRow}>
                {[1.5, 3.0, 5.0].map((sec) => (
                  <Pressable
                    key={sec}
                    style={[
                      styles.chip,
                      settings.cooldownSec === sec && styles.chipActive,
                    ]}
                    onPress={() => updateSettings({ cooldownSec: sec })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        settings.cooldownSec === sec && styles.chipTextActive,
                      ]}
                    >
                      {sec.toFixed(1)}s
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.inputLabel}>
                Velocidad objetivo: {settings.targetFps} FPS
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
                  style={[styles.secondaryBtn, { marginTop: 16 }]}
                  onPress={handleImportModel}
                >
                  <Text style={styles.secondaryBtnText}>
                    Importar otro modelo .tflite desde el teléfono
                  </Text>
                </Pressable>
              )}

              <Pressable
                style={[styles.modalSaveBtn, { marginTop: 16 }]}
                onPress={() => setSettingsOpen(false)}
              >
                <Text style={styles.modalSaveText}>Aplicar y Cerrar</Text>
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
    backgroundColor: '#04070E',
    position: 'relative',
    overflow: 'hidden',
  },
  simCanvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#0A1222',
  },
  simPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(250, 204, 21, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.35)',
    marginBottom: 10,
  },
  simBadge: {
    color: Palette.warning,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  simHint: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 300,
  },
  permissionCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 12,
  },
  permissionIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permissionTitle: {
    color: Palette.text,
    fontSize: 20,
    fontWeight: '800',
  },
  permissionText: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 310,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 6,
  },
  primaryBtnText: {
    color: Palette.bg,
    fontWeight: '800',
    fontSize: 15,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    backgroundColor: Palette.surfaceElevated,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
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
    backgroundColor: Palette.surfaceGlass,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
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
    fontWeight: '800',
  },
  telemetryDivider: {
    color: Palette.textMuted,
    fontSize: 11,
  },
  telemetryMetric: {
    color: Palette.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  hudActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Palette.surfaceGlass,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: Palette.warning,
    borderColor: Palette.warning,
  },
  recBanner: {
    position: 'absolute',
    top: 58,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(225, 29, 72, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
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
    letterSpacing: 0.4,
  },
  binGuidanceBanner: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  binIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  binGuidanceOverline: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  binGuidanceTitle: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 1,
  },
  confBadge: {
    backgroundColor: 'rgba(7, 11, 20, 0.7)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  confBadgeText: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '800',
  },
  modelBanner: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(14, 21, 37, 0.95)',
    borderWidth: 1,
    borderColor: Palette.warning,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modelBannerTitle: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '800',
  },
  modelBannerSub: {
    color: Palette.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  importBtn: {
    backgroundColor: Palette.warning,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  importBtnText: {
    color: Palette.bg,
    fontSize: 12,
    fontWeight: '800',
  },
  bottomDeck: {
    backgroundColor: Palette.surface,
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
  },
  countsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  binCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 4,
  },
  binCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  binCardName: {
    fontSize: 12,
    fontWeight: '800',
  },
  binNumbersRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  binAccum: {
    color: Palette.text,
    fontSize: 22,
    fontWeight: '900',
  },
  binInScene: {
    color: Palette.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  binSubLabel: {
    color: Palette.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  cooldownTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
    overflow: 'hidden',
    marginTop: 2,
  },
  cooldownFill: {
    height: '100%',
    borderRadius: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  recordBtn: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 14,
    gap: 8,
  },
  recordBtnText: {
    color: Palette.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  cancelRecBtn: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    borderRadius: 14,
    gap: 6,
  },
  cancelRecText: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '700',
  },
  saveRecBtn: {
    flex: 1.6,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primary,
    borderRadius: 14,
    gap: 6,
  },
  saveRecText: {
    color: Palette.bg,
    fontSize: 14,
    fontWeight: '900',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    padding: 20,
    maxHeight: '85%',
  },
  modalTitle: {
    color: Palette.text,
    fontSize: 18,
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
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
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
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  modalCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Palette.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: Palette.textSecondary,
    fontWeight: '700',
  },
  modalSaveBtn: {
    flex: 1.4,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    color: Palette.bg,
    fontWeight: '900',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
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
    fontWeight: '700',
  },
  chipTextActive: {
    color: Palette.bg,
    fontWeight: '900',
  },
});
