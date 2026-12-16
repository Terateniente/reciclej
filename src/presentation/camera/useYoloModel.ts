import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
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

const LOCAL_MODEL_FILENAME = 'aves.tflite';

function getPreferredDelegates(): TensorflowModelDelegate[] {
  if (Platform.OS === 'android') return ['android-gpu'];
  if (Platform.OS === 'ios') return ['core-ml'];
  return [];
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

      const preferred = getPreferredDelegates();
      try {
        const loaded = await loadTensorflowModel(source, preferred);
        setModel(loaded);
        setModelFileName(label);
        setDelegateLabel(preferred.length > 0 ? preferred[0].toUpperCase() : 'CPU');
        setStatus('ready');
      } catch {
        // Automatic fallback to CPU delegate if hardware delegate rejects an operator
        try {
          const loadedCpu = await loadTensorflowModel(source, []);
          setModel(loadedCpu);
          setModelFileName(label);
          setDelegateLabel('CPU');
          setStatus('ready');
        } catch (cpuErr) {
          setModel(null);
          setStatus('error');
          setDelegateLabel('Error');
          setErrorMessage(
            cpuErr instanceof Error
              ? cpuErr.message
              : 'No se pudo inicializar el intérprete LiteRT (.tflite).'
          );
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

    // 1. Check for a user-imported model saved in app documents
    const localFile = new File(Paths.document, LOCAL_MODEL_FILENAME);
    if (localFile.exists) {
      await loadFromSource({ url: localFile.uri }, LOCAL_MODEL_FILENAME);
      return;
    }

    // 2. Fallback to bundled asset if configured in modelSource.ts
    if (BUNDLED_MODEL_SOURCE !== null) {
      await loadFromSource(BUNDLED_MODEL_SOURCE, 'aves.tflite (bundle)');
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
