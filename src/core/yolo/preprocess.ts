export type PixelLayout = 'rgba' | 'bgra' | 'rgb';
export type InputQuantization = 'float32' | 'uint8' | 'int8';

export interface PreprocessOptions {
  sourceWidth: number;
  sourceHeight: number;
  sourceBytesPerRow?: number;
  sourceLayout: PixelLayout;
  targetSize: number;
  quantization?: InputQuantization;
}

/**
 * Resizes an RGB/RGBA/BGRA camera pixel buffer into a square YOLO11n NHWC input tensor.
 * Supports float32 ([0, 1]), uint8 ([0, 255]), and int8 ([-128, 127]) models.
 * Designed to execute synchronously inside a VisionCamera worklet without GC churn
 * when an optional pre-allocated output buffer is provided.
 */
export function preprocessRgbFrameToTensor(
  sourceBuffer: ArrayBuffer,
  options: PreprocessOptions,
  reusableFloat32?: Float32Array
): ArrayBuffer {
  'worklet';
  const {
    sourceWidth,
    sourceHeight,
    sourceLayout,
    targetSize,
    quantization = 'float32',
  } = options;

  const src = new Uint8Array(sourceBuffer);
  const channels = sourceLayout === 'rgb' ? 3 : 4;
  const rowStride = options.sourceBytesPerRow ?? sourceWidth * channels;
  const isBgra = sourceLayout === 'bgra';
  const totalElements = targetSize * targetSize * 3;

  const scaleX = sourceWidth / targetSize;
  const scaleY = sourceHeight / targetSize;

  if (quantization === 'uint8') {
    const out = new Uint8Array(totalElements);
    let dstIdx = 0;
    for (let y = 0; y < targetSize; y++) {
      const srcY = Math.min(sourceHeight - 1, Math.floor(y * scaleY));
      const rowOffset = srcY * rowStride;
      for (let x = 0; x < targetSize; x++) {
        const srcX = Math.min(sourceWidth - 1, Math.floor(x * scaleX));
        const srcIdx = rowOffset + srcX * channels;
        if (isBgra) {
          out[dstIdx++] = src[srcIdx + 2];
          out[dstIdx++] = src[srcIdx + 1];
          out[dstIdx++] = src[srcIdx];
        } else {
          out[dstIdx++] = src[srcIdx];
          out[dstIdx++] = src[srcIdx + 1];
          out[dstIdx++] = src[srcIdx + 2];
        }
      }
    }
    return out.buffer;
  }

  if (quantization === 'int8') {
    const out = new Int8Array(totalElements);
    let dstIdx = 0;
    for (let y = 0; y < targetSize; y++) {
      const srcY = Math.min(sourceHeight - 1, Math.floor(y * scaleY));
      const rowOffset = srcY * rowStride;
      for (let x = 0; x < targetSize; x++) {
        const srcX = Math.min(sourceWidth - 1, Math.floor(x * scaleX));
        const srcIdx = rowOffset + srcX * channels;
        if (isBgra) {
          out[dstIdx++] = src[srcIdx + 2] - 128;
          out[dstIdx++] = src[srcIdx + 1] - 128;
          out[dstIdx++] = src[srcIdx] - 128;
        } else {
          out[dstIdx++] = src[srcIdx] - 128;
          out[dstIdx++] = src[srcIdx + 1] - 128;
          out[dstIdx++] = src[srcIdx + 2] - 128;
        }
      }
    }
    return out.buffer;
  }

  const out =
    reusableFloat32 && reusableFloat32.length === totalElements
      ? reusableFloat32
      : new Float32Array(totalElements);

  const inv255 = 1 / 255;
  let dstIdx = 0;
  for (let y = 0; y < targetSize; y++) {
    const srcY = Math.min(sourceHeight - 1, Math.floor(y * scaleY));
    const rowOffset = srcY * rowStride;
    for (let x = 0; x < targetSize; x++) {
      const srcX = Math.min(sourceWidth - 1, Math.floor(x * scaleX));
      const srcIdx = rowOffset + srcX * channels;
      if (isBgra) {
        out[dstIdx++] = src[srcIdx + 2] * inv255;
        out[dstIdx++] = src[srcIdx + 1] * inv255;
        out[dstIdx++] = src[srcIdx] * inv255;
      } else {
        out[dstIdx++] = src[srcIdx] * inv255;
        out[dstIdx++] = src[srcIdx + 1] * inv255;
        out[dstIdx++] = src[srcIdx + 2] * inv255;
      }
    }
  }

  return out.buffer as ArrayBuffer;
}
