import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  RECYCLE_CLASS_NAMES,
  YOLO_DEFAULTS,
  type RecycleClassName,
} from '@/src/core/constants/classes';
import {
  countDetections,
  createEmptyCounts,
  type Detection,
  type DetectionSample,
  type InspectionSession,
  type RecycleCounts,
} from '@/src/domain/entities/detection';
import { getSessionRepository } from '@/src/data/repositories/sqliteSessionRepository';

export type ModelInputSize = 640 | 416 | 320;

export interface InferenceSettings {
  confidenceThreshold: number;
  iouThreshold: number;
  cooldownSec: number;
  targetFps: number;
  inputSize: ModelInputSize;
  backendUrl: string;
}

export interface AppState {
  settings: InferenceSettings;

  // Live camera detection telemetry
  liveDetections: Detection[];
  liveCounts: RecycleCounts;
  /** Smart cumulative counts updated per class after cooldownSec (ported from 04_detector_reciclaje.py). */
  accumulatedCounts: RecycleCounts;
  lastClassTriggerMs: Record<RecycleClassName, number>;
  lastDetectedBanner: {
    className: RecycleClassName;
    confidence: number;
    timestamp: number;
  } | null;
  currentFps: number;
  inferenceMs: number;
  isSimulationMode: boolean;

  // Active recording session state
  isRecording: boolean;
  recordingStartedAt: number | null;
  recordingSamples: DetectionSample[];
  recordingPeakTotal: number;

  // Persisted SQLite history
  sessions: InspectionSession[];
  isLoadingSessions: boolean;
  lastError: string | null;
}

export interface AppActions {
  updateSettings: (patch: Partial<InferenceSettings>) => void;
  setSimulationMode: (enabled: boolean) => void;
  pushFrameResult: (detections: Detection[], fps: number, inferenceMs: number) => void;
  resetAccumulatedCounts: () => void;
  clearLiveDetections: () => void;

  startRecording: () => void;
  cancelRecording: () => void;
  stopAndSaveRecording: (name?: string, notes?: string) => Promise<InspectionSession | null>;

  loadSessions: () => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  seedDemoSessions: () => Promise<void>;
  clearError: () => void;
}

export type AppStore = AppState & AppActions;

function computeAverageConfidence(detections: readonly Detection[]): number {
  if (detections.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < detections.length; i++) {
    sum += detections[i].confidence;
  }
  return sum / detections.length;
}

const INITIAL_TRIGGERS: Record<RecycleClassName, number> = {
  Lata: 0,
  Carton: 0,
  Vidrio: 0,
};

export const useAppStore = create<AppStore>()(
  subscribeWithSelector((set, get) => ({
    settings: {
      confidenceThreshold: YOLO_DEFAULTS.confidenceThreshold,
      iouThreshold: YOLO_DEFAULTS.iouThreshold,
      cooldownSec: YOLO_DEFAULTS.cooldownSec,
      targetFps: YOLO_DEFAULTS.targetFps,
      inputSize: YOLO_DEFAULTS.inputSize,
      backendUrl: '',
    },

    liveDetections: [],
    liveCounts: createEmptyCounts(),
    accumulatedCounts: createEmptyCounts(),
    lastClassTriggerMs: { ...INITIAL_TRIGGERS },
    lastDetectedBanner: null,
    currentFps: 0,
    inferenceMs: 0,
    isSimulationMode: false,

    isRecording: false,
    recordingStartedAt: null,
    recordingSamples: [],
    recordingPeakTotal: 0,

    sessions: [],
    isLoadingSessions: false,
    lastError: null,

    updateSettings: (patch) =>
      set((state) => ({
        settings: { ...state.settings, ...patch },
      })),

    setSimulationMode: (enabled) => set({ isSimulationMode: enabled }),

    pushFrameResult: (detections, fps, inferenceMs) => {
      const counts = countDetections(detections);
      const state = get();
      const now = Date.now();
      const cooldownMs = Math.max(500, state.settings.cooldownSec * 1000);

      // Smart per-class cooldown accumulation (exact pattern from D:\Malu\scripts\04_detector_reciclaje.py)
      const nextAccum = { ...state.accumulatedCounts };
      const nextTriggers = { ...state.lastClassTriggerMs };
      let accumChanged = false;

      for (const cls of RECYCLE_CLASS_NAMES) {
        const seen = counts[cls];
        if (seen > 0 && now - nextTriggers[cls] >= cooldownMs) {
          nextTriggers[cls] = now;
          nextAccum[cls] += seen;
          accumChanged = true;
        }
      }
      if (accumChanged) {
        nextAccum.total = nextAccum.Lata + nextAccum.Carton + nextAccum.Vidrio;
      }

      // Highest confidence detection drives the bin guidance banner
      let topDet: Detection | null = null;
      for (let i = 0; i < detections.length; i++) {
        if (!topDet || detections[i].confidence > topDet.confidence) {
          topDet = detections[i];
        }
      }

      const nextBanner = topDet
        ? {
            className: topDet.className,
            confidence: topDet.confidence,
            timestamp: now,
          }
        : state.lastDetectedBanner && now - state.lastDetectedBanner.timestamp < 1500
          ? state.lastDetectedBanner
          : null;

      if (!state.isRecording) {
        set({
          liveDetections: detections,
          liveCounts: counts,
          accumulatedCounts: nextAccum,
          lastClassTriggerMs: nextTriggers,
          lastDetectedBanner: nextBanner,
          currentFps: fps,
          inferenceMs,
        });
        return;
      }

      const lastSample = state.recordingSamples[state.recordingSamples.length - 1];
      const shouldAppendSample = !lastSample || now - lastSample.timestamp >= 1000;
      const avgConf = computeAverageConfidence(detections);

      const nextSamples = shouldAppendSample
        ? [
            ...state.recordingSamples,
            { timestamp: now, counts, avgConfidence: avgConf, fps },
          ]
        : state.recordingSamples;

      set({
        liveDetections: detections,
        liveCounts: counts,
        accumulatedCounts: nextAccum,
        lastClassTriggerMs: nextTriggers,
        lastDetectedBanner: nextBanner,
        currentFps: fps,
        inferenceMs,
        recordingSamples: nextSamples,
        recordingPeakTotal: Math.max(state.recordingPeakTotal, counts.total),
      });
    },

    resetAccumulatedCounts: () =>
      set({
        accumulatedCounts: createEmptyCounts(),
        lastClassTriggerMs: { ...INITIAL_TRIGGERS },
      }),

    clearLiveDetections: () =>
      set({
        liveDetections: [],
        liveCounts: createEmptyCounts(),
        lastDetectedBanner: null,
        currentFps: 0,
        inferenceMs: 0,
      }),

    startRecording: () =>
      set({
        isRecording: true,
        recordingStartedAt: Date.now(),
        recordingSamples: [],
        recordingPeakTotal: 0,
        accumulatedCounts: createEmptyCounts(),
        lastClassTriggerMs: { ...INITIAL_TRIGGERS },
      }),

    cancelRecording: () =>
      set({
        isRecording: false,
        recordingStartedAt: null,
        recordingSamples: [],
        recordingPeakTotal: 0,
      }),

    stopAndSaveRecording: async (name, notes) => {
      const state = get();
      if (!state.isRecording || !state.recordingStartedAt) {
        return null;
      }

      const endedAt = Date.now();
      const samples = state.recordingSamples;
      const avgFps =
        samples.length > 0
          ? samples.reduce((acc, s) => acc + s.fps, 0) / samples.length
          : state.currentFps;

      const nonEmptySamples = samples.filter((s) => s.counts.total > 0);
      const avgConfidence =
        nonEmptySamples.length > 0
          ? nonEmptySamples.reduce((acc, s) => acc + s.avgConfidence, 0) /
            nonEmptySamples.length
          : 0;

      const finalCounts =
        state.accumulatedCounts.total > 0
          ? state.accumulatedCounts
          : state.liveCounts;

      const sessionTitle =
        name?.trim() ||
        `Punto Verde ${new Date(state.recordingStartedAt).toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

      const repo = getSessionRepository();
      const saved = await repo.createSession({
        name: sessionTitle,
        startedAt: state.recordingStartedAt,
        endedAt,
        avgFps,
        peakTotal: Math.max(state.recordingPeakTotal, state.liveCounts.total),
        counts: finalCounts,
        avgConfidence,
        modelName: state.isSimulationMode
          ? 'Simulador YOLOv8n'
          : `reciclaje.tflite (${state.settings.inputSize}px)`,
        notes: notes?.trim() ?? '',
        events: samples,
      });

      set({
        isRecording: false,
        recordingStartedAt: null,
        recordingSamples: [],
        recordingPeakTotal: 0,
        sessions: [saved, ...state.sessions],
      });

      return saved;
    },

    loadSessions: async () => {
      set({ isLoadingSessions: true, lastError: null });
      try {
        const repo = getSessionRepository();
        const sessions = await repo.listSessions();
        set({ sessions, isLoadingSessions: false });
      } catch (err) {
        set({
          isLoadingSessions: false,
          lastError: err instanceof Error ? err.message : 'Error cargando SQLite',
        });
      }
    },

    deleteSession: async (id) => {
      const repo = getSessionRepository();
      await repo.deleteSession(id);
      set((state) => ({
        sessions: state.sessions.filter((s) => s.id !== id),
      }));
    },

    seedDemoSessions: async () => {
      const repo = getSessionRepository();
      const now = Date.now();
      const hour = 3600 * 1000;
      const day = 24 * hour;

      const demos = [
        {
          name: 'Campus Central — Módulo A',
          startedAt: now - 2 * day,
          endedAt: now - 2 * day + 115_000,
          avgFps: 8.6,
          peakTotal: 7,
          counts: { Lata: 14, Carton: 8, Vidrio: 6, total: 28 },
          avgConfidence: 0.89,
          modelName: 'reciclaje.tflite (640px)',
          notes: 'Jornada de clasificación estudiantil.',
          events: [],
        },
        {
          name: 'Cafetería Norte — Tarde',
          startedAt: now - 1 * day,
          endedAt: now - 1 * day + 140_000,
          avgFps: 8.1,
          peakTotal: 9,
          counts: { Lata: 21, Carton: 5, Vidrio: 11, total: 37 },
          avgConfidence: 0.86,
          modelName: 'reciclaje.tflite (640px)',
          notes: 'Alto volumen de latas de aluminio y botellas.',
          events: [],
        },
        {
          name: 'Laboratorio — Punto Eco',
          startedAt: now - 3 * hour,
          endedAt: now - 3 * hour + 75_000,
          avgFps: 9.4,
          peakTotal: 6,
          counts: { Lata: 6, Carton: 12, Vidrio: 4, total: 22 },
          avgConfidence: 0.84,
          modelName: 'reciclaje.tflite (640px)',
          notes: 'Empaques y cajas de suministros.',
          events: [],
        },
      ];

      for (const demo of demos) {
        await repo.createSession(demo);
      }

      const sessions = await repo.listSessions();
      set({ sessions });
    },

    clearError: () => set({ lastError: null }),
  }))
);
