import type { ModelSource } from 'react-native-fast-tflite';

/**
 * Bundled YOLOv8n LiteRT / TFLite recycling classifier exported from:
 *   D:\Malu\runs\detect\reciclaje\weights\best.pt
 *
 * Input:  [1, 640, 640, 3] float32 (RGB normalized [0, 1])
 * Output: [1, 7, 8400]     float32 (cx, cy, w, h, Lata, Carton, Vidrio)
 */
export const BUNDLED_MODEL_SOURCE: ModelSource = require('@/assets/models/reciclaje.tflite');
