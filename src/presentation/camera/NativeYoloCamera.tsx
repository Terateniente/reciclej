import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import {
  Camera,
  useCameraDevice,
  useFrameOutput,
} from 'react-native-vision-camera';
import type { TfliteModel } from 'react-native-fast-tflite';
import { scheduleOnRN } from 'react-native-worklets';
import { Palette } from '@/src/core/theme/palette';
import { decodeYolo11Output } from '@/src/core/yolo/decoder';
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
}

export function NativeYoloCamera({
  isActive,
  model,
  inputSize,
  confidenceThreshold,
  iouThreshold,
  targetFps,
  onResult,
}: NativeYoloCameraProps) {
  const device = useCameraDevice('back');
  const lastProcessedMs = useSharedValue(0);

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

  const frameOutput = useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: { width: inputSize, height: inputSize },
    enablePreviewSizedOutputBuffers: true,
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame(frame) {
      'worklet';
      try {
        if (!model || !modelMeta || !frame.hasPixelBuffer) {
          return;
        }

        const now = Date.now();
        const minIntervalMs = Math.max(1000 / Math.max(1, targetFps), 50);
        const deltaMs = now - lastProcessedMs.value;
        if (deltaMs < minIntervalMs) {
          return;
        }
        lastProcessedMs.value = now;

        const t0 = Date.now();
        const pixelBuffer = frame.getPixelBuffer();
        const layout: PixelLayout =
          frame.pixelFormat === 'rgb-bgra-8-bit'
            ? 'bgra'
            : frame.pixelFormat === 'rgb-rgba-8-bit'
              ? 'rgba'
              : 'rgba';

        const inputBuffer = preprocessRgbFrameToTensor(pixelBuffer, {
          sourceWidth: frame.width,
          sourceHeight: frame.height,
          sourceBytesPerRow: frame.bytesPerRow,
          sourceLayout: layout,
          targetSize: modelMeta.resolvedInputSize,
          quantization: modelMeta.inputDtype,
        });

        const outputs = model.runSync([inputBuffer]);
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

        const detections = decodeYolo11Output(typedOut, {
          outputShape: modelMeta.outputShape,
          inputSize: modelMeta.resolvedInputSize,
          confidenceThreshold,
          iouThreshold,
          maxDetections: 50,
        });

        const inferenceMs = Math.max(1, Date.now() - t0);
        const measuredFps = deltaMs > 0 ? Math.min(30, 1000 / deltaMs) : targetFps;

        scheduleOnRN(onResult, detections, measuredFps, inferenceMs);
      } finally {
        frame.dispose();
      }
    },
  });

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
      outputs={[frameOutput]}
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
