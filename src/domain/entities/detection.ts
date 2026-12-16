import type { RecycleClassId, RecycleClassName } from '@/src/core/constants/classes';

/** Normalized bounding box coordinates in [0, 1] relative to the model input frame. */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Detection {
  id: string;
  classId: RecycleClassId;
  className: RecycleClassName;
  confidence: number;
  box: BoundingBox;
}

export interface RecycleCounts {
  Lata: number;
  Carton: number;
  Vidrio: number;
  total: number;
}

export interface DetectionSample {
  timestamp: number;
  counts: RecycleCounts;
  avgConfidence: number;
  fps: number;
}

export interface InspectionSession {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  avgFps: number;
  peakTotal: number;
  counts: RecycleCounts;
  avgConfidence: number;
  modelName: string;
  notes: string;
  synced: boolean;
}

export interface DetectionEventRecord {
  id?: number;
  sessionId: string;
  timestamp: number;
  lataCount: number;
  cartonCount: number;
  vidrioCount: number;
  totalCount: number;
  avgConfidence: number;
  fps: number;
}

export interface CreateSessionInput {
  name: string;
  startedAt: number;
  endedAt: number;
  avgFps: number;
  peakTotal: number;
  counts: RecycleCounts;
  avgConfidence: number;
  modelName: string;
  notes?: string;
  events: DetectionSample[];
}

export function createEmptyCounts(): RecycleCounts {
  'worklet';
  return {
    Lata: 0,
    Carton: 0,
    Vidrio: 0,
    total: 0,
  };
}

export function countDetections(detections: readonly Detection[]): RecycleCounts {
  'worklet';
  let lata = 0;
  let carton = 0;
  let vidrio = 0;

  for (let i = 0; i < detections.length; i++) {
    const classId = detections[i].classId;
    if (classId === 0) lata++;
    else if (classId === 1) carton++;
    else if (classId === 2) vidrio++;
  }

  return {
    Lata: lata,
    Carton: carton,
    Vidrio: vidrio,
    total: lata + carton + vidrio,
  };
}
