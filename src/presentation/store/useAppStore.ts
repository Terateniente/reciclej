import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { YOLO_DEFAULTS } from '@/src/core/constants/classes';
import {
  countDetections,
  createEmptyCounts,
  type Detection,
  type DetectionSample,
  type InspectionSession,
  type PoultryCounts,
} from '@/src/domain/entities/detection';
import { getSessionRepository } from '@/src/data/repositories/sqliteSessionRepository';

export type ModelInputSize = 640 | 416 | 320;

export interface InferenceSettings {
  confidenceThreshold: number;
  iouThreshold: number;
  targetFps: number;
  inputSize: ModelInputSize;
  backendUrl: string;
}

export interface AppState {
  // Model & inference settings
  settings: InferenceSettings;

  // Live camera detection telemetry
  liveDetections: Detection[];
  liveCounts: PoultryCounts;
  currentFps: number;
  inferenceMs: number;
  isSimulationMode: boolean;

  // Active recording session state
  isRecording: boolean;
  recordingStartedAt: number | null;
  recordingSamples: DetectionSample[];
  recordingPeakCounts: PoultryCounts;
  recordingPeakTotal: number;

  // Persisted history
  sessions: InspectionSession[];
  isLoadingSessions: boolean;
  lastError: string | null;
}

export interface AppActions {
  updateSettings: (patch: Partial<InferenceSettings>) => void;
  setSimulationMode: (enabled: boolean) => void;
  pushFrameResult: (detections: Detection[], fps: number, inferenceMs: number) => void;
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

export const useAppStore = create<AppStore>()(
  subscribeWithSelector((set, get) => ({
    settings: {
      confidenceThreshold: YOLO_DEFAULTS.confidenceThreshold,
      iouThreshold: YOLO_DEFAULTS.iouThreshold,
      targetFps: YOLO_DEFAULTS.targetFps,
      inputSize: YOLO_DEFAULTS.inputSize,
      backendUrl: '',
    },

    liveDetections: [],
    liveCounts: createEmptyCounts(),
    currentFps: 0,
    inferenceMs: 0,
    isSimulationMode: false,

    isRecording: false,
    recordingStartedAt: null,
    recordingSamples: [],
    recordingPeakCounts: createEmptyCounts(),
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

      if (!state.isRecording) {
        set({
          liveDetections: detections,
          liveCounts: counts,
          currentFps: fps,
          inferenceMs,
        });
        return;
      }

      const now = Date.now();
      const lastSample = state.recordingSamples[state.recordingSamples.length - 1];
      const shouldAppendSample = !lastSample || now - lastSample.timestamp >= 1000;

      const avgConf = computeAverageConfidence(detections);
      const nextSamples = shouldAppendSample
        ? [
            ...state.recordingSamples,
            { timestamp: now, counts, avgConfidence: avgConf, fps },
          ]
        : state.recordingSamples;

      const peakGallina = Math.max(state.recordingPeakCounts.Gallina, counts.Gallina);
      const peakGallo = Math.max(state.recordingPeakCounts.Gallo, counts.Gallo);
      const peakPollo = Math.max(state.recordingPeakCounts.Pollo, counts.Pollo);
      const nextPeakTotal = Math.max(state.recordingPeakTotal, counts.total);

      set({
        liveDetections: detections,
        liveCounts: counts,
        currentFps: fps,
        inferenceMs,
        recordingSamples: nextSamples,
        recordingPeakCounts: {
          Gallina: peakGallina,
          Gallo: peakGallo,
          Pollo: peakPollo,
          total: peakGallina + peakGallo + peakPollo,
        },
        recordingPeakTotal: nextPeakTotal,
      });
    },

    clearLiveDetections: () =>
      set({
        liveDetections: [],
        liveCounts: createEmptyCounts(),
        currentFps: 0,
        inferenceMs: 0,
      }),

    startRecording: () =>
      set({
        isRecording: true,
        recordingStartedAt: Date.now(),
        recordingSamples: [],
        recordingPeakCounts: createEmptyCounts(),
        recordingPeakTotal: 0,
      }),

    cancelRecording: () =>
      set({
        isRecording: false,
        recordingStartedAt: null,
        recordingSamples: [],
        recordingPeakCounts: createEmptyCounts(),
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

      const sessionTitle =
        name?.trim() ||
        `Galpón ${new Date(state.recordingStartedAt).toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

      const repo = getSessionRepository();
      const saved = await repo.createSession({
        name: sessionTitle,
        startedAt: state.recordingStartedAt,
        endedAt,
        avgFps,
        peakTotal: state.recordingPeakTotal,
        counts: state.recordingPeakCounts,
        avgConfidence,
        modelName: state.isSimulationMode
          ? 'simulador-yolo11n'
          : `${YOLO_DEFAULTS.modelAssetName} (${state.settings.inputSize}px)`,
        notes: notes?.trim() ?? '',
        events: samples,
      });

      set({
        isRecording: false,
        recordingStartedAt: null,
        recordingSamples: [],
        recordingPeakCounts: createEmptyCounts(),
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
          lastError: err instanceof Error ? err.message : 'Error cargando sesiones SQLite',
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
          name: 'Galpón Norte — Mañana',
          startedAt: now - 2 * day,
          endedAt: now - 2 * day + 95_000,
          avgFps: 8.4,
          peakTotal: 19,
          counts: { Gallina: 14, Gallo: 2, Pollo: 6, total: 22 },
          avgConfidence: 0.84,
          modelName: 'aves.tflite (640px)',
          notes: 'Buena iluminación natural.',
          events: [],
        },
        {
          name: 'Galpón Sur — Control',
          startedAt: now - 1 * day,
          endedAt: now - 1 * day + 120_000,
          avgFps: 7.9,
          peakTotal: 25,
          counts: { Gallina: 18, Gallo: 3, Pollo: 9, total: 30 },
          avgConfidence: 0.81,
          modelName: 'aves.tflite (640px)',
          notes: 'Alimentación de la tarde.',
          events: [],
        },
        {
          name: 'Corral Cría — Revisión',
          startedAt: now - 3 * hour,
          endedAt: now - 3 * hour + 64_000,
          avgFps: 9.2,
          peakTotal: 16,
          counts: { Gallina: 5, Gallo: 1, Pollo: 14, total: 20 },
          avgConfidence: 0.87,
          modelName: 'aves.tflite (416px)',
          notes: 'Lote juvenil en crecimiento.',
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
