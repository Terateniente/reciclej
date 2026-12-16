import type { ModelSource } from 'react-native-fast-tflite';

/**
 * Bundled YOLO11n LiteRT / TFLite model source.
 *
 * Once you export `best.pt` to `assets/models/aves.tflite` using `scripts/yolo/export_tflite.py`,
 * replace `null` below with:
 *
 *   export const BUNDLED_MODEL_SOURCE: ModelSource | null = require('@/assets/models/aves.tflite');
 *
 * Alternatively, you can import any `.tflite` file directly at runtime from the Camera screen
 * without rebuilding the native app.
 */
export const BUNDLED_MODEL_SOURCE: ModelSource | null = null;
