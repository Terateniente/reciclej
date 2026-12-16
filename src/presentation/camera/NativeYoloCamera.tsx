import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NitroModules } from 'react-native-nitro-modules';
import {
  Camera,
  useCameraDevice,
  useFrameOutput,
} from 'react-native-vision-camera';
import type { TfliteModel } from 'react-native-fast-tflite';
import { createSynchronizable, scheduleOnRN } from 'react-native-worklets';
import { Palette } from '@/src/core/theme/palette';
import { decodeYoloOutput } from '@/src/core/yolo/decoder';
import {
  preprocessRgbFrameToTensor,
  type InputQuantization,
  type PixelLayout,
} from '@/src/core/yolo/preprocess';
import type { Detection } from '@/src/domain/entities/detection';
import type { ModelInputSize } from '@/src/presentation/store/useAppStore';

interface NativeYoloCameraProps {
  isActive: boolean;
  model: TfliteModel | null;
  inputSize: ModelInputSize;
  confidenceThreshold: number;
  iouThreshold: number;
  targetFps: number;
  onResult: (detections: Detection[], fps: number, inferenceMs: number) => void;
  onFrameError?: (message: string) => void;
}

export function NativeYoloCamera({
  isActive,
  model,
  inputSize,
  confidenceThreshold,
  iouThreshold,
  targetFps,
  onResult,
  onFrameError,
}: NativeYoloCameraProps) {
  const device = useCameraDevice('back');
  const lastProcessedMs = useMemo(() => createSynchronizable(0), []);
  const lastErrorMs = useMemo(() => createSynchronizable(0), []);

  // Box the Nitro HybridObject so react-native-worklets can transfer it safely
  // onto the dedicated VisionCamera Frame Processor runtime thread.
  const boxedModel = useMemo(
    () => (model != null ? NitroModules.box(model) : null),
    [model]
  );

  const modelMeta = useMemo(() => {
    if (!model) return null;
    const inputTensor = model.inputs[0];
    const outputTensor = model.outputs[0];

    const inputDtype: InputQuantization =
      inputTensor?.dataType === 'uint8'
        ? 'uint8'
        : inputTensor?.dataType === 'int8'
          ? 'int8'
          : 'float32';

    const resolvedInputSize =
      inputTensor?.shape && inputTensor.shape.length >= 3 && inputTensor.shape[1] > 0
        ? inputTensor.shape[1]
        : inputSize;

    return {
      inputDtype,
      resolvedInputSize,
      outputShape: outputTensor?.shape ?? [1, 7, 8400],
      outputDtype: outputTensor?.dataType ?? 'float32',
    };
  }, [model, inputSize]);

  const handleFrame = useCallback(
    (frame: Parameters<NonNullable<Parameters<typeof useFrameOutput>[0]['onFrame']>>[0]) => {
      'worklet';
      try {
        if (!boxedModel || !modelMeta) {
          return;
        }

        const now = Date.now();
        const minIntervalMs = Math.max(1000 / Math.max(1, targetFps), 80);
        const prev = lastProcessedMs.getDirty();
        const deltaMs = prev > 0 ? now - prev : minIntervalMs;
        if (prev > 0 && deltaMs < minIntervalMs) {
          return;
        }
        lastProcessedMs.setBlocking(now);

        if (!frame.hasPixelBuffer) {
          if (onFrameError && now - lastErrorMs.getDirty() > 3000) {
            lastErrorMs.setBlocking(now);
            scheduleOnRN(onFrameError, `Frame sin PixelBuffer (${frame.pixelFormat})`);
          }
          return;
        }

        const t0 = Date.now();
        // On Android (minSdk 24), frame.getPixelBuffer() may hit HardwareBuffer (requires NDK API 26).
        // Reading planes[0].getPixelBuffer() wraps the direct ByteBuffer cleanly on all Android versions.
        const planes = frame.getPlanes();
        const primaryPlane = planes.length > 0 ? planes[0] : null;
        const pixelBuffer = primaryPlane
          ? primaryPlane.getPixelBuffer()
          : frame.getPixelBuffer();
        const bytesPerRow =
          primaryPlane && primaryPlane.bytesPerRow > 0
            ? primaryPlane.bytesPerRow
            : frame.bytesPerRow > 0
              ? frame.bytesPerRow
              : undefined;

        const layout: PixelLayout =
          frame.pixelFormat === 'rgb-bgra-8-bit'
            ? 'bgra'
            : frame.pixelFormat === 'rgb-rgba-8-bit'
              ? 'rgba'
              : 'rgba';

        const inputBuffer = preprocessRgbFrameToTensor(pixelBuffer, {
          sourceWidth: frame.width,
          sourceHeight: frame.height,
          sourceBytesPerRow: bytesPerRow,
          sourceLayout: layout,
          targetSize: modelMeta.resolvedInputSize,
          quantization: modelMeta.inputDtype,
        });

        const tflite = boxedModel.unbox();
        const outputs = tflite.runSync([inputBuffer]);
        const rawOut = outputs[0];
        if (!rawOut) {
          return;
        }

        const typedOut =
          modelMeta.outputDtype === 'int8'
            ? new Int8Array(rawOut)
            : modelMeta.outputDtype === 'uint8'
              ? new Uint8Array(rawOut)
              : new Float32Array(rawOut);

        const detections = decodeYoloOutput(typedOut, {
          outputShape: modelMeta.outputShape,
          inputSize: modelMeta.resolvedInputSize,
          confidenceThreshold,
          iouThreshold,
          maxDetections: 40,
        });

        const inferenceMs = Math.max(1, Date.now() - t0);
        const measuredFps = deltaMs > 0 ? Math.min(30, 1000 / deltaMs) : targetFps;

        scheduleOnRN(onResult, detections, measuredFps, inferenceMs);
      } catch (err) {
        const nowErr = Date.now();
        if (onFrameError && nowErr - lastErrorMs.getDirty() > 2500) {
          lastErrorMs.setBlocking(nowErr);
          const msg =
            typeof err === 'object' && err !== null && 'message' in err
              ? String((err as { message: unknown }).message)
              : String(err);
          scheduleOnRN(onFrameError, msg);
        }
      } finally {
        frame.dispose();
      }
    },
    [
      boxedModel,
      modelMeta,
      targetFps,
      confidenceThreshold,
      iouThreshold,
      onResult,
      onFrameError,
      lastProcessedMs,
      lastErrorMs,
    ]
  );

  const frameOutput = useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: { width: inputSize, height: inputSize },
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame: handleFrame,
  });

  const outputs = useMemo(() => [frameOutput], [frameOutput]);

  if (!device) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.fallbackTitle}>No se encontró cámara trasera</Text>
        <Text style={styles.fallbackSub}>
          Prueba en un teléfono Android/iOS físico o activa el Modo Simulación arriba.
        </Text>
      </View>
    );
  }

  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive={isActive}
      outputs={outputs}
      resizeMode="cover"
      enableNativeTapToFocusGesture
      enableNativeZoomGesture
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Palette.bg,
  },
  fallbackTitle: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  fallbackSub: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
});
