import { describe, expect, it } from 'vitest';
import { preprocessRgbFrameToTensor } from '@/src/core/yolo/preprocess';

describe('preprocessRgbFrameToTensor', () => {
  it('converts BGRA buffer into normalized RGB float32 tensor', () => {
    // 2x2 BGRA image where every pixel is B=0, G=127, R=255, A=255
    const bgra = new Uint8Array([
      0, 127, 255, 255,   0, 127, 255, 255,
      0, 127, 255, 255,   0, 127, 255, 255,
    ]);

    const resultBuffer = preprocessRgbFrameToTensor(bgra.buffer, {
      sourceWidth: 2,
      sourceHeight: 2,
      sourceLayout: 'bgra',
      targetSize: 1,
      quantization: 'float32',
    });

    const out = new Float32Array(resultBuffer);
    expect(out.length).toBe(3);
    expect(out[0]).toBeCloseTo(1.0, 3);      // R
    expect(out[1]).toBeCloseTo(127 / 255, 3); // G
    expect(out[2]).toBeCloseTo(0.0, 3);      // B
  });

  it('supports uint8 quantized output tensors', () => {
    const rgba = new Uint8Array([10, 20, 30, 255]);
    const buf = preprocessRgbFrameToTensor(rgba.buffer, {
      sourceWidth: 1,
      sourceHeight: 1,
      sourceLayout: 'rgba',
      targetSize: 1,
      quantization: 'uint8',
    });

    expect(Array.from(new Uint8Array(buf))).toEqual([10, 20, 30]);
  });
});
