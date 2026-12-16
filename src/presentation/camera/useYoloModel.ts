import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import {
  loadTensorflowModel,
  type TensorflowModelDelegate,
  type TfliteModel,
} from 'react-native-fast-tflite';
import { BUNDLED_MODEL_SOURCE } from '@/src/core/yolo/modelSource';

export type ModelStatus = 'missing' | 'loading' | 'ready' | 'error';

export interface UseYoloModelResult {
  model: TfliteModel | null;
  status: ModelStatus;
  delegateLabel: string;
  modelFileName: string | null;
  errorMessage: string | null;
  importLocalModel: () => Promise<void>;
  reloadModel: () => Promise<void>;
}

const LOCAL_MODEL_FILENAME = 'reciclaje.tflite';

function getPreferredDelegates(): TensorflowModelDelegate[] {
  // On Android, TfLiteGpuDelegateV2 is bound to the thread that creates it (JS thread),
  // which causes kTfLiteError when invoked on VisionCamera's Frame Processor thread.
  // LiteRT CPU (XNNPACK SIMD) is thread-safe across worklets and supports 100% of YOLOv8n ops.
  if (Platform.OS === 'ios') return ['core-ml'];
  return [];
}

/**
 * Resolves a bundled React Native asset module ID (`require('...tflite')`) into a real
 * `file://` URI on disk via `expo-asset`. This is required on Android Release builds where
 * `Image.resolveAssetSource` returns a protocol-less raw resource name (`assets_models_reciclaje`),
 * which `react-native-fast-tflite`'s `java.net.URL(path)` cannot open directly.
 */
async function resolveModelSourceToUrl(
  source: number | { url: string }
): Promise<{ url: string }> {
  if (typeof source !== 'number') {
    return source;
  }

  const asset = Asset.fromModule(source);
  if (!asset.downloaded || !asset.localUri) {
    await asset.downloadAsync();
  }

  const resolvedUri = asset.localUri ?? asset.uri;
  if (!resolvedUri || !resolvedUri.includes('://')) {
    throw new Error(
      `No se pudo resolver una ruta file:// válida para el modelo (${resolvedUri || 'vacío'}).`
    );
  }

  return { url: resolvedUri };
}

export function useYoloModel(): UseYoloModelResult {
  const [model, setModel] = useState<TfliteModel | null>(null);
  const [status, setStatus] = useState<ModelStatus>('missing');
  const [delegateLabel, setDelegateLabel] = useState<string>('Sin modelo');
  const [modelFileName, setModelFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadFromSource = useCallback(
    async (source: number | { url: string }, label: string) => {
      setStatus('loading');
      setErrorMessage(null);

      let urlSource: { url: string };
      try {
        urlSource = await resolveModelSourceToUrl(source);
      } catch (resolveErr) {
        setModel(null);
        setStatus('error');
        setDelegateLabel('Error');
        setErrorMessage(
          resolveErr instanceof Error
            ? resolveErr.message
            : 'Error preparando archivo local del modelo.'
        );
        return;
      }

      const preferred = getPreferredDelegates();
      try {
        const loaded = await loadTensorflowModel(urlSource, preferred);
        setModel(loaded);
        setModelFileName(label);
        setDelegateLabel(preferred.length > 0 ? preferred[0].toUpperCase() : 'XNNPACK');
        setStatus('ready');
      } catch {
        try {
          const loadedCpu = await loadTensorflowModel(urlSource, []);
          setModel(loadedCpu);
          setModelFileName(label);
          setDelegateLabel('XNNPACK');
          setStatus('ready');
        } catch (cpuErr) {
          setModel(null);
          setStatus('error');
          setDelegateLabel('Error');
          const msg =
            cpuErr instanceof Error
              ? cpuErr.message.split('\n')[0]
              : 'No se pudo inicializar el intérprete LiteRT (.tflite).';
          setErrorMessage(msg);
        }
      }
    },
    []
  );

  const reloadModel = useCallback(async () => {
    if (Platform.OS === 'web') {
      setStatus('missing');
      setDelegateLabel('Web (Simulación)');
      return;
    }

    const localFile = new File(Paths.document, LOCAL_MODEL_FILENAME);
    if (localFile.exists) {
      await loadFromSource({ url: localFile.uri }, LOCAL_MODEL_FILENAME);
      return;
    }

    if (BUNDLED_MODEL_SOURCE !== null) {
      await loadFromSource(BUNDLED_MODEL_SOURCE, 'reciclaje.tflite (integrado)');
      return;
    }

    setModel(null);
    setModelFileName(null);
    setDelegateLabel('Sin modelo .tflite');
    setStatus('missing');
  }, [loadFromSource]);

  useEffect(() => {
    void reloadModel();
  }, [reloadModel]);

  const importLocalModel = useCallback(async () => {
    if (Platform.OS === 'web') return;

    const picked = await File.pickFileAsync({
      mimeTypes: ['application/octet-stream', '*/*'],
    });

    if (picked.canceled || !picked.result) {
      return;
    }

    const sourceFile = picked.result;
    const destFile = new File(Paths.document, LOCAL_MODEL_FILENAME);
    if (destFile.exists) {
      destFile.delete();
    }
    await sourceFile.copy(destFile);
    await loadFromSource({ url: destFile.uri }, sourceFile.name || LOCAL_MODEL_FILENAME);
  }, [loadFromSource]);

  return {
    model,
    status,
    delegateLabel,
    modelFileName,
    errorMessage,
    importLocalModel,
    reloadModel,
  };
}
