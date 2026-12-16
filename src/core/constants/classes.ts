export type PoultryClassId = 0 | 1 | 2;
export type PoultryClassName = 'Gallina' | 'Gallo' | 'Pollo';

export interface PoultryClassMeta {
  readonly id: PoultryClassId;
  readonly name: PoultryClassName;
  readonly color: string;
  readonly badgeBg: string;
  readonly shortLabel: string;
}

/**
 * STRICT CLASS ORDER from YOLO11n training (data.yaml).
 * DO NOT reorder: 0: Gallina, 1: Gallo, 2: Pollo.
 */
export const POULTRY_CLASSES: readonly PoultryClassMeta[] = [
  {
    id: 0,
    name: 'Gallina',
    color: '#10B981',
    badgeBg: 'rgba(16, 185, 129, 0.16)',
    shortLabel: 'GAL',
  },
  {
    id: 1,
    name: 'Gallo',
    color: '#F59E0B',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    shortLabel: 'GLO',
  },
  {
    id: 2,
    name: 'Pollo',
    color: '#3B82F6',
    badgeBg: 'rgba(59, 130, 246, 0.16)',
    shortLabel: 'POL',
  },
] as const;

export const POULTRY_CLASS_NAMES: readonly PoultryClassName[] = [
  'Gallina',
  'Gallo',
  'Pollo',
] as const;

export const NUM_POULTRY_CLASSES = POULTRY_CLASSES.length;

export const YOLO_DEFAULTS = {
  inputSize: 640 as 640 | 416 | 320,
  confidenceThreshold: 0.25,
  iouThreshold: 0.45,
  maxDetections: 50,
  targetFps: 6,
  modelAssetName: 'aves.tflite',
} as const;

export function getPoultryClassMeta(classId: number): PoultryClassMeta {
  'worklet';
  if (classId === 0 || classId === 1 || classId === 2) {
    return POULTRY_CLASSES[classId];
  }
  return POULTRY_CLASSES[0];
}
