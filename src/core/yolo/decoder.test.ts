import { describe, expect, it } from 'vitest';
import { RECYCLE_CLASS_NAMES } from '@/src/core/constants/classes';
import { computeIoU, decodeYoloOutput } from '@/src/core/yolo/decoder';

describe('YOLOv8n Recycling class order & decoder (D:\\Malu)', () => {
  it('preserves strict class order 0: Lata, 1: Carton, 2: Vidrio', () => {
    expect(RECYCLE_CLASS_NAMES).toEqual(['Lata', 'Carton', 'Vidrio']);
  });

  it('decodes standard channels-first [1, 7, N] normalized output and applies class-aware NMS', () => {
    const numAnchors = 4;
    const tensor = new Float32Array(7 * numAnchors);

    const setAnchor = (
      a: number,
      cx: number,
      cy: number,
      w: number,
      h: number,
      s0: number,
      s1: number,
      s2: number
    ) => {
      tensor[0 * numAnchors + a] = cx;
      tensor[1 * numAnchors + a] = cy;
      tensor[2 * numAnchors + a] = w;
      tensor[3 * numAnchors + a] = h;
      tensor[4 * numAnchors + a] = s0;
      tensor[5 * numAnchors + a] = s1;
      tensor[6 * numAnchors + a] = s2;
    };

    // Anchor 0: Lata high confidence
    setAnchor(0, 0.5, 0.5, 0.2, 0.2, 0.94, 0.02, 0.01);
    // Anchor 1: Duplicate overlapping Lata (lower confidence -> suppressed by NMS)
    setAnchor(1, 0.51, 0.5, 0.2, 0.2, 0.72, 0.01, 0.01);
    // Anchor 2: Overlapping Carton at similar spot (different class -> kept!)
    setAnchor(2, 0.5, 0.5, 0.2, 0.2, 0.05, 0.85, 0.02);
    // Anchor 3: Low-confidence Vidrio below threshold -> filtered out
    setAnchor(3, 0.2, 0.2, 0.1, 0.1, 0.01, 0.02, 0.12);

    const detections = decodeYoloOutput(tensor, {
      outputShape: [1, 7, numAnchors],
      inputSize: 640,
      confidenceThreshold: 0.45,
      iouThreshold: 0.45,
    });

    expect(detections).toHaveLength(2);
    expect(detections[0].classId).toBe(0);
    expect(detections[0].className).toBe('Lata');
    expect(detections[0].confidence).toBeCloseTo(0.94, 2);
    expect(detections[0].box.x).toBeCloseTo(0.4, 2);
    expect(detections[0].box.y).toBeCloseTo(0.4, 2);

    expect(detections[1].classId).toBe(1);
    expect(detections[1].className).toBe('Carton');
    expect(detections[1].confidence).toBeCloseTo(0.85, 2);
  });

  it('decodes transposed [1, N, 7] pixel-space coordinates and normalizes them to [0, 1]', () => {
    const tensor = new Float32Array([
      // Anchor 0: Vidrio at center (320, 320), size (160, 160) in 640px space
      320, 320, 160, 160, 0.01, 0.02, 0.88,
      // Anchor 1: background
      100, 100, 50, 50, 0.05, 0.05, 0.05,
    ]);

    const detections = decodeYoloOutput(tensor, {
      outputShape: [1, 2, 7],
      inputSize: 640,
      confidenceThreshold: 0.45,
      iouThreshold: 0.45,
    });

    expect(detections).toHaveLength(1);
    expect(detections[0].classId).toBe(2);
    expect(detections[0].className).toBe('Vidrio');
    expect(detections[0].box.x).toBeCloseTo(0.375, 3);
    expect(detections[0].box.y).toBeCloseTo(0.375, 3);
    expect(detections[0].box.width).toBeCloseTo(0.25, 3);
    expect(detections[0].box.height).toBeCloseTo(0.25, 3);
  });

  it('decodes end-to-end NMS [1, N, 6] export format', () => {
    const tensor = new Float32Array([
      64, 128, 320, 384, 0.91, 1, // Carton in pixel coords
      0, 0, 0, 0, 0.05, 0,        // Below threshold
    ]);

    const detections = decodeYoloOutput(tensor, {
      outputShape: [1, 2, 6],
      inputSize: 640,
      confidenceThreshold: 0.45,
      iouThreshold: 0.45,
    });

    expect(detections).toHaveLength(1);
    expect(detections[0].className).toBe('Carton');
    expect(detections[0].box.x).toBeCloseTo(0.1, 3);
    expect(detections[0].box.y).toBeCloseTo(0.2, 3);
    expect(detections[0].box.width).toBeCloseTo(0.4, 3);
    expect(detections[0].box.height).toBeCloseTo(0.4, 3);
  });

  it('computes accurate IoU', () => {
    const a = { x: 0, y: 0, width: 0.5, height: 0.5 };
    const b = { x: 0.25, y: 0, width: 0.5, height: 0.5 };
    expect(computeIoU(a, b)).toBeCloseTo(1 / 3, 4);
  });
});
