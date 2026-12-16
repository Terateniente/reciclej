# Avícola Visión — React Native + Expo + YOLO11n

Aplicación móvil offline-first en **React Native (Expo SDK 58 + TypeScript)** para detectar y contar **Gallinas**, **Gallos** y **Pollos** en tiempo real con un modelo **YOLO11n** exportado a **LiteRT (`.tflite`)**.

## Arquitectura (Clean Architecture)
- `app/`: Rutas de Expo Router (`Cámara`, `Dashboard`, `Historial`, `Reportes`).
- `src/core/`: Orden estricto de clases (`0: Gallina`, `1: Gallo`, `2: Pollo`), tema, preprocesamiento RGB→Tensor en worklet y decodificador YOLO11n + NMS por clase.
- `src/domain/`: Entidades, contrato de repositorio y casos de uso puros (métricas, CSV RFC-4180, HTML/PDF y payload de sincronización).
- `src/data/`: Persistencia local con `expo-sqlite`, exportación CSV/PDF (`expo-file-system`, `expo-print`, `expo-sharing`) y cliente opcional FastAPI.
- `src/presentation/`: Store Zustand y las 4 pantallas de usuario.
- `scripts/yolo/`: Script Python para exportar `best.pt` a `.tflite` y validar paridad.
- `scripts/backend/`: Servidor FastAPI opcional (Fase 2) que recibe únicamente resúmenes numéricos.

## 1. Preparar y exportar tu modelo YOLO11n (`best.pt`)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r scripts/yolo/requirements.txt

# Exportar a float32 primero y validar contra prueba.jpg
python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 640
```
Esto copiará el modelo a `assets/models/aves.tflite`. Luego tienes dos opciones:
1. **Empaquetado en la app:** abre `src/core/yolo/modelSource.ts` y cambia `BUNDLED_MODEL_SOURCE` a `require('@/assets/models/aves.tflite')`.
2. **Importación en caliente (sin recompilar):** copia el `.tflite` a tu teléfono y usa el botón **Importar .tflite** en la pestaña Cámara.

## 2. Compilar e instalar en teléfono Android físico
Como usa cámara en tiempo real y LiteRT nativo (Nitro Modules), requiere **Development Build** (no Expo Go).

Configura `ANDROID_HOME` en PowerShell si aún no está en tu entorno:
```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path += ";$env:ANDROID_HOME\platform-tools"
adb devices
```

Luego compila e instala en el dispositivo conectado por USB:
```powershell
npm run android
```

También puedes generar un APK en la nube con EAS Build:
```powershell
npx eas-cli@latest build -p android --profile development
```

## 3. Verificación y pruebas
```powershell
npm run typecheck   # TypeScript estricto (tsc --noEmit)
npm test            # Pruebas unitarias (YOLO11n decoder, NMS, preprocess, SQLite repo, CSV/PDF)
```

## 4. Servidor FastAPI opcional (Fase 2)
```powershell
uvicorn scripts.backend.main:app --host 0.0.0.0 --port 8000 --reload
```
Ingresa la URL (`http://<IP-de-tu-PC>:8000`) en la pestaña **Reportes** para sincronizar únicamente resúmenes estadísticos (nunca imágenes).
