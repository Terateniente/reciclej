export type RecycleClassId = 0 | 1 | 2;
export type RecycleClassName = 'Lata' | 'Carton' | 'Vidrio';

export interface RecycleClassMeta {
  readonly id: RecycleClassId;
  readonly name: RecycleClassName;
  readonly displayName: string;
  readonly binName: string;
  readonly binShort: string;
  readonly binCategory: string;
  readonly examples: string;
  readonly color: string;
  readonly glowBg: string;
  readonly darkBg: string;
  readonly icon: 'beer-outline' | 'cube-outline' | 'wine-outline';
  readonly valMap50: number;
  /** Estimated grams of CO2 avoided per recycled item (illustrative eco-impact). */
  readonly co2GramsPerUnit: number;
}

/**
 * STRICT CLASS ORDER from D:\Malu\03_dataset_yolo\data.yaml
 * DO NOT reorder: 0: Lata, 1: Carton, 2: Vidrio.
 */
export const RECYCLE_CLASSES: readonly RecycleClassMeta[] = [
  {
    id: 0,
    name: 'Lata',
    displayName: 'Lata',
    binName: 'Tacho Amarillo',
    binShort: 'AMARILLO · METAL',
    binCategory: 'Amarillo / Metal',
    examples: 'Latas de aluminio y bebidas',
    color: '#FACC15',
    glowBg: 'rgba(250, 204, 21, 0.16)',
    darkBg: 'rgba(66, 52, 8, 0.72)',
    icon: 'beer-outline',
    valMap50: 97.0,
    co2GramsPerUnit: 140,
  },
  {
    id: 1,
    name: 'Carton',
    displayName: 'Cartón',
    binName: 'Tacho Azul',
    binShort: 'AZUL · PAPEL-CARTÓN',
    binCategory: 'Azul / Papel-Cartón',
    examples: 'Cajas y empaques de cartón',
    color: '#38BDF8',
    glowBg: 'rgba(56, 189, 248, 0.16)',
    darkBg: 'rgba(12, 52, 74, 0.72)',
    icon: 'cube-outline',
    valMap50: 82.9,
    co2GramsPerUnit: 85,
  },
  {
    id: 2,
    name: 'Vidrio',
    displayName: 'Vidrio',
    binName: 'Tacho Verde',
    binShort: 'VERDE · VIDRIO',
    binCategory: 'Verde / Vidrio',
    examples: 'Botellas y envases de vidrio',
    color: '#34D399',
    glowBg: 'rgba(52, 211, 153, 0.16)',
    darkBg: 'rgba(10, 62, 42, 0.72)',
    icon: 'wine-outline',
    valMap50: 67.1,
    co2GramsPerUnit: 120,
  },
] as const;

export const RECYCLE_CLASS_NAMES: readonly RecycleClassName[] = [
  'Lata',
  'Carton',
  'Vidrio',
] as const;

export const NUM_RECYCLE_CLASSES = RECYCLE_CLASSES.length;

export const MODEL_BENCHMARK = {
  architecture: 'YOLOv8n (LiteRT)',
  datasetImages: 270,
  totalInstances: 1161,
  valMap50: 82.3,
  valPrecision: 80.8,
  valRecall: 78.2,
  testMap50: 75.6,
  epochs: 40,
} as const;

export const YOLO_DEFAULTS = {
  inputSize: 640 as 640 | 416 | 320,
  confidenceThreshold: 0.45,
  iouThreshold: 0.45,
  cooldownSec: 3.0,
  maxDetections: 40,
  targetFps: 6,
  modelAssetName: 'reciclaje.tflite',
} as const;

export function getRecycleClassMeta(classId: number): RecycleClassMeta {
  'worklet';
  if (classId === 0 || classId === 1 || classId === 2) {
    return RECYCLE_CLASSES[classId];
  }
  return RECYCLE_CLASSES[0];
}
