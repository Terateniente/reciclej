import type { PoultryClassId, PoultryClassName } from '@/src/core/constants/classes';

/** Normalized bounding box coordinates in [0, 1] relative to the model input frame. */
export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Detection {
  id: string;
  classId: PoultryClassId;
  className: PoultryClassName;
  confidence: number;
  box: BoundingBox;
}

export interface PoultryCounts {
  Gallina: number;
  Gallo: number;
  Pollo: number;
  total: number;
}

export interface DetectionSample {
  timestamp: number;
  counts: PoultryCounts;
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
  counts: PoultryCounts;
  avgConfidence: number;
  modelName: string;
  notes: string;
  synced: boolean;
}

export interface DetectionEventRecord {
  id?: number;
  sessionId: string;
  timestamp: number;
  gallinaCount: number;
  galloCount: number;
  polloCount: number;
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
  counts: PoultryCounts;
  avgConfidence: number;
  modelName: string;
  notes?: string;
  events: DetectionSample[];
}

export function createEmptyCounts(): PoultryCounts {
  'worklet';
  return {
    Gallina: 0,
    Gallo: 0,
    Pollo: 0,
    total: 0,
  };
}

export function countDetections(detections: readonly Detection[]): PoultryCounts {
  'worklet';
  let gallina = 0;
  let gallo = 0;
  let pollo = 0;

  for (let i = 0; i < detections.length; i++) {
    const classId = detections[i].classId;
    if (classId === 0) gallina++;
    else if (classId === 1) gallo++;
    else if (classId === 2) pollo++;
  }

  return {
    Gallina: gallina,
    Gallo: gallo,
    Pollo: pollo,
    total: gallina + gallo + pollo,
  };
}
