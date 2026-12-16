import {
  NUM_POULTRY_CLASSES,
  POULTRY_CLASS_NAMES,
  type PoultryClassId,
} from '@/src/core/constants/classes';
import type { BoundingBox, Detection } from '@/src/domain/entities/detection';

export type TypedArrayOutput = Float32Array | Int8Array | Uint8Array;

export interface YoloDecodeOptions {
  /** Output tensor shape reported by TFLite, e.g. [1, 7, 8400], [1, 8400, 7], or [1, 300, 6]. */
  outputShape: readonly number[];
  /** Model input side in pixels (e.g. 640, 416, or 320). */
  inputSize: number;
  confidenceThreshold: number;
  iouThreshold: number;
  maxDetections?: number;
  /** Optional quantization params for int8/uint8 output tensors. */
  quantizationScale?: number;
  quantizationZeroPoint?: number;
}

function clamp01(value: number): number {
  'worklet';
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  'worklet';
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;

  const interX1 = Math.max(a.x, b.x);
  const interY1 = Math.max(a.y, b.y);
  const interX2 = Math.min(ax2, bx2);
  const interY2 = Math.min(ay2, by2);

  const interW = Math.max(0, interX2 - interX1);
  const interH = Math.max(0, interY2 - interY1);
  const interArea = interW * interH;

  if (interArea <= 0) return 0;

  const areaA = a.width * a.height;
  const areaB = b.width * b.height;
  const unionArea = areaA + areaB - interArea;

  return unionArea > 0 ? interArea / unionArea : 0;
}

/**
 * Class-aware Non-Maximum Suppression (NMS).
 */
export function applyNms(
  candidates: Detection[],
  iouThreshold: number,
  maxDetections: number
): Detection[] {
  'worklet';
  if (candidates.length <= 1) {
    return candidates.slice(0, maxDetections);
  }

  candidates.sort((a, b) => b.confidence - a.confidence);

  const selected: Detection[] = [];
  const suppressed = new Uint8Array(candidates.length);

  for (let i = 0; i < candidates.length; i++) {
    if (suppressed[i] === 1) continue;
    const current = candidates[i];
    selected.push(current);

    if (selected.length >= maxDetections) break;

    for (let j = i + 1; j < candidates.length; j++) {
      if (suppressed[j] === 1) continue;
      if (candidates[j].classId !== current.classId) continue;

      if (computeIoU(current.box, candidates[j].box) > iouThreshold) {
        suppressed[j] = 1;
      }
    }
  }

  return selected;
}

/**
 * Decodes Ultralytics YOLO11n TFLite output tensors into normalized Detection objects.
 *
 * Supported output shapes:
 * - [1, 4 + numClasses, numAnchors] -> standard Ultralytics YOLO11 export (e.g. [1, 7, 8400])
 * - [1, numAnchors, 4 + numClasses] -> transposed export (e.g. [1, 8400, 7])
 * - [1, maxDetections, 6]           -> end-to-end NMS export [x1, y1, x2, y2, score, classId]
 */
export function decodeYolo11Output(
  rawData: TypedArrayOutput,
  options: YoloDecodeOptions
): Detection[] {
  'worklet';
  const {
    outputShape,
    inputSize,
    confidenceThreshold,
    iouThreshold,
    maxDetections = 50,
    quantizationScale,
    quantizationZeroPoint = 0,
  } = options;

  if (outputShape.length < 2 || rawData.length === 0) {
    return [];
  }

  const readVal = (idx: number): number => {
    const v = rawData[idx];
    if (quantizationScale !== undefined) {
      return (v - quantizationZeroPoint) * quantizationScale;
    }
    return v;
  };

  const dim1 = outputShape.length === 3 ? outputShape[1] : outputShape[0];
  const dim2 = outputShape.length === 3 ? outputShape[2] : outputShape[1];
  const expectedChannels = 4 + NUM_POULTRY_CLASSES; // 7 (cx, cy, w, h, Gallina, Gallo, Pollo)

  // Case 1: End-to-end NMS export [1, N, 6] -> [x1, y1, x2, y2, conf, classId]
  if (dim2 === 6 && dim1 !== expectedChannels) {
    const results: Detection[] = [];
    for (let i = 0; i < dim1; i++) {
      const base = i * 6;
      const confidence = readVal(base + 4);
      if (confidence < confidenceThreshold) continue;

      const classIdRaw = Math.round(readVal(base + 5));
      if (classIdRaw < 0 || classIdRaw >= NUM_POULTRY_CLASSES) continue;

      let x1 = readVal(base);
      let y1 = readVal(base + 1);
      let x2 = readVal(base + 2);
      let y2 = readVal(base + 3);

      const isPixelSpace = Math.max(Math.abs(x2), Math.abs(y2)) > 2;
      if (isPixelSpace && inputSize > 0) {
        x1 /= inputSize;
        y1 /= inputSize;
        x2 /= inputSize;
        y2 /= inputSize;
      }

      const cx1 = clamp01(Math.min(x1, x2));
      const cy1 = clamp01(Math.min(y1, y2));
      const cx2 = clamp01(Math.max(x1, x2));
      const cy2 = clamp01(Math.max(y1, y2));
      const width = cx2 - cx1;
      const height = cy2 - cy1;

      if (width <= 0.002 || height <= 0.002) continue;

      const classId = classIdRaw as PoultryClassId;
      results.push({
        id: `det-${classId}-${i}`,
        classId,
        className: POULTRY_CLASS_NAMES[classId],
        confidence,
        box: { x: cx1, y: cy1, width, height },
      });

      if (results.length >= maxDetections) break;
    }
    return results;
  }

  // Case 2: Standard [1, 7, 8400] (channels-first) vs Transposed [1, 8400, 7] (anchors-first)
  const isChannelsFirst = dim1 === expectedChannels || (dim1 < dim2 && dim1 >= 5);
  const numChannels = isChannelsFirst ? dim1 : dim2;
  const numAnchors = isChannelsFirst ? dim2 : dim1;
  const numClasses = Math.min(NUM_POULTRY_CLASSES, numChannels - 4);

  if (numClasses <= 0 || numAnchors <= 0) {
    return [];
  }

  const candidates: Detection[] = [];

  for (let a = 0; a < numAnchors; a++) {
    let bestClass = -1;
    let bestScore = confidenceThreshold;

    for (let c = 0; c < numClasses; c++) {
      const scoreIdx = isChannelsFirst ? (4 + c) * numAnchors + a : a * numChannels + (4 + c);
      const score = readVal(scoreIdx);
      if (score >= bestScore) {
        bestScore = score;
        bestClass = c;
      }
    }

    if (bestClass < 0) continue;

    let cx = readVal(isChannelsFirst ? a : a * numChannels);
    let cy = readVal(isChannelsFirst ? numAnchors + a : a * numChannels + 1);
    let w = readVal(isChannelsFirst ? 2 * numAnchors + a : a * numChannels + 2);
    let h = readVal(isChannelsFirst ? 3 * numAnchors + a : a * numChannels + 3);

    // Ultralytics TFLite exports typically normalize coords to [0..1],
    // while some exports keep pixel coordinates [0..inputSize].
    const isPixelSpace = Math.max(Math.abs(cx), Math.abs(cy), Math.abs(w), Math.abs(h)) > 2;
    if (isPixelSpace && inputSize > 0) {
      cx /= inputSize;
      cy /= inputSize;
      w /= inputSize;
      h /= inputSize;
    }

    const x1 = clamp01(cx - w / 2);
    const y1 = clamp01(cy - h / 2);
    const x2 = clamp01(cx + w / 2);
    const y2 = clamp01(cy + h / 2);
    const boxWidth = x2 - x1;
    const boxHeight = y2 - y1;

    if (boxWidth <= 0.002 || boxHeight <= 0.002) continue;

    const classId = bestClass as PoultryClassId;
    candidates.push({
      id: `det-${classId}-${a}`,
      classId,
      className: POULTRY_CLASS_NAMES[classId],
      confidence: bestScore,
      box: {
        x: x1,
        y: y1,
        width: boxWidth,
        height: boxHeight,
      },
    });
  }

  return applyNms(candidates, iouThreshold, maxDetections);
}
