# EcoVisión — Reciclaje IA (React Native + Expo + YOLOv8n)

Aplicación móvil **100% offline** en **React Native (Expo SDK 58 + TypeScript)** para detectar, clasificar y contar residuos reciclables (**Lata**, **Cartón** y **Vidrio**) en tiempo real mediante un modelo **YOLOv8n** exportado a **LiteRT (`.tflite`)** ya empaquetado dentro del repositorio.

> [!IMPORTANT]
> **¿Por qué NO funciona en Expo Go?**
> Esta app utiliza librerías nativas de cámara e inferencia (`react-native-vision-camera` v5, `react-native-fast-tflite` y Nitro Modules). Para probarla en un teléfono físico necesitas instalar un **Development Build** o un **APK / IPA compilado** (ver instrucciones de Android e iPhone más abajo).

---

## Modelo entrenado incluido (`reciclaje.tflite`)

El modelo ya está listo e integrado en `assets/models/reciclaje.tflite` (11.72 MB), exportado desde `D:\Malu\runs\detect\reciclaje\weights\best.pt`.

### Clases detectadas (orden estricto)

No modifiques este orden (`src/core/constants/classes.ts`):

| ID | Clase | Tacho / Categoría | Ejemplos | mAP@50 (Val) | CO₂ estimado / unidad |
| :-: | :--- | :--- | :--- | :-: | :-: |
| `0` | **Lata** | Tacho Amarillo · Metal | Latas de aluminio y bebidas | **97.0%** | 140 g |
| `1` | **Cartón** (`Carton`) | Tacho Azul · Papel-Cartón | Cajas y empaques de cartón | **82.9%** | 85 g |
| `2` | **Vidrio** | Tacho Verde · Vidrio | Botellas y envases de vidrio | **67.1%** | 120 g |

### Métricas y especificaciones técnicas

- **Arquitectura:** YOLOv8n (LiteRT / `.tflite`)
- **Dataset:** 270 imágenes · 1,161 instancias etiquetadas
- **Entrenamiento:** 40 épocas
- **Validación:** mAP@50 **82.3%** · Precisión **80.8%** · Recall **78.2%**
- **Test:** mAP@50 **75.6%**
- **Entrada del tensor:** `[1, 640, 640, 3]` `float32` (RGB normalizado `[0, 1]`)
- **Salida del tensor:** `[1, 7, 8400]` `float32` (`cx, cy, w, h, Lata, Carton, Vidrio`)
- **Parámetros por defecto:** confianza `0.35`, IoU (NMS) `0.45`, máx. `40` detecciones, objetivo `6 FPS`
- **Aceleración offline:** **XNNPACK (CPU SIMD)** en Android (thread-safe en frame processor) y **CoreML** en iOS

---

## Instalación del proyecto

```bash
git clone https://github.com/Terateniente/reciclej.git
cd reciclej
npm install
```

---

## Cómo ejecutar e instalar en Android

### Opción A — APK en la nube con EAS Build (sin instalar Android Studio)

1. Inicia sesión en Expo:
   ```bash
   npx eas-cli@latest login
   ```
2. Genera un APK instalable independiente (recomendado para probar o compartir):
   ```bash
   npx eas-cli@latest build -p android --profile preview
   ```
   O genera un **Development Build** (si vas a programar con recarga en caliente usando `npm start`):
   ```bash
   npx eas-cli@latest build -p android --profile development
   ```
3. Al finalizar, descarga el `.apk` desde el enlace o código QR que muestra EAS, ábrelo en tu Android y permite instalar apps de fuentes desconocidas.

### Opción B — Compilación local por USB (Windows / macOS / Linux)

Requisitos: **JDK 17 o 21** y **Android SDK** (`ANDROID_HOME`) con depuración USB activada en el teléfono.

En **Windows (PowerShell)**:
```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path += ";$env:ANDROID_HOME\platform-tools"
adb devices

# Compilar e instalar con el script incluido
.\scripts\build_android.ps1 -Install
```

O usando Expo CLI en cualquier sistema:
```bash
npm run android
```

---

## Cómo ejecutar e instalar en iPhone (iOS)

### Opción A — Desde Windows, Linux o Mac usando EAS Build en la nube

> Requiere una cuenta de **Apple Developer Program** (de pago) para instalar en un iPhone físico.

1. Inicia sesión en Expo:
   ```bash
   npx eas-cli@latest login
   ```
2. Registra el UDID de tu iPhone (te mostrará un QR para abrir en Safari en el iPhone e instalar el perfil):
   ```bash
   npx eas-cli@latest device:create
   ```
3. Compila la app para iPhone:
   ```bash
   # App independiente (preview)
   npx eas-cli@latest build -p ios --profile preview

   # O Development Build para desarrollar con Metro (npm start)
   npx eas-cli@latest build -p ios --profile development
   ```
4. Escanea el código QR / abre el enlace que devuelve EAS desde Safari en tu iPhone e instala la app.
5. En el iPhone activa el **Modo de desarrollador**:
   `Ajustes → Privacidad y seguridad → Modo de desarrollador`.
6. Para distribuir a **varios iPhones sin registrar UDIDs** manualmente, usa **TestFlight**:
   ```bash
   npx eas-cli@latest build -p ios --profile production
   npx eas-cli@latest submit -p ios
   ```

### Opción B — Desde una Mac con Xcode y cable USB (funciona con Apple ID gratuito)

> Con un Apple ID gratuito puedes instalar la app en tu iPhone personal (el certificado vence cada 7 días y solo hay que volver a compilar desde Xcode).

1. Instala **Xcode** (desde el App Store) y **CocoaPods**.
2. Genera la carpeta nativa de iOS y compila al iPhone conectado por USB:
   ```bash
   npx expo prebuild --platform ios
   npm run ios -- --device
   ```
   También puedes abrir `ios/*.xcworkspace` en Xcode, elegir tu **Team** en *Signing & Capabilities*, seleccionar tu iPhone y presionar **Run (▶)**.
3. En el iPhone, confía en tu certificado:
   `Ajustes → General → Gestión de VPN y dispositivos`.

### Opción C — Simulador de iOS en Mac (solo interfaz, sin cámara física)

```bash
npm run ios
```
O compilado en la nube con EAS:
```bash
npx eas-cli@latest build -p ios --profile ios-simulator
```

---

## Vista rápida en Web (solo interfaz / simulación)

```bash
npm run web
```
La detección en cámara real no está disponible en navegador; la vista web permite inspeccionar el Dashboard, Historial y Reportes.

---

## Actualizar o re-exportar otro modelo `.tflite`

1. **Reemplazar el modelo empaquetado** (requiere recompilar):
   Exporta tu nuevo `best.pt` a `assets/models/reciclaje.tflite` (ya referenciado en `src/core/yolo/modelSource.ts`):
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r scripts/yolo/requirements.txt

   python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 640
   ```
   (El script valida el orden estricto `0: Lata, 1: Carton, 2: Vidrio` y copia el archivo a `assets/models/reciclaje.tflite`.)
2. **Importación en caliente (sin recompilar):**
   Copia cualquier archivo `.tflite` compatible al teléfono y usa el botón **Importar .tflite** dentro de la pestaña **Reportes** / **Escáner**.

---

## Arquitectura del proyecto

```text
app/                  Rutas Expo Router (Escáner, Dashboard, Historial, Reportes)
assets/models/        Modelo YOLOv8n LiteRT empaquetado (reciclaje.tflite)
src/core/             Constantes y clases, tema, preprocesamiento RGB y decoder YOLO + NMS
src/domain/           Entidades, contratos de repositorio y casos de uso (métricas, CSV/PDF, sync)
src/data/             SQLite (expo-sqlite), exportación CSV/PDF y cliente HTTP opcional
src/presentation/     Store Zustand y pantallas (camera, dashboard, history, reports)
scripts/yolo/         Script Python para exportar best.pt a .tflite y validar paridad
scripts/backend/      Servidor FastAPI opcional para sincronizar resúmenes numéricos
```

## Privacidad y permisos

- Solo solicita el permiso **`CAMERA`** (Android bloquea explícitamente `READ_EXTERNAL_STORAGE` y `WRITE_EXTERNAL_STORAGE` en `app.json`).
- No guarda ni sube fotos ni videos.
- La sincronización opcional con FastAPI envía **únicamente conteos y resúmenes numéricos** de cada sesión.

## Verificación y pruebas

```bash
npm run typecheck   # Verificación estricta de TypeScript (tsc --noEmit)
npm test            # Pruebas unitarias con Vitest (YOLO decoder, NMS, preprocess, SQLite repo, CSV/PDF)
```

## Servidor FastAPI opcional (sincronización de resúmenes)

```bash
uvicorn scripts.backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Ingresa `http://<IP-de-tu-PC>:8000` en la pestaña **Reportes** para sincronizar únicamente métricas agregadas (nunca imágenes).
