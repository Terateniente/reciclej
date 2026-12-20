# Modelos YOLOv8n (LiteRT / TFLite)

El modelo entrenado ya está empaquetado en este repositorio como `reciclaje.tflite` (11.72 MB, YOLOv8n exportado a LiteRT float32).

## Actualizar el modelo

```powershell
python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 640
```

Por defecto el script copia el `.tflite` exportado a `assets/models/reciclaje.tflite`.

Tienes **dos formas** de cargarlo en la app React Native:

1. **Empaquetado dentro de la app (configuración actual, recomendado para producción):**
   `src/core/yolo/modelSource.ts` ya carga:
   ```ts
   export const BUNDLED_MODEL_SOURCE: ModelSource = require('@/assets/models/reciclaje.tflite');
   ```
   (`metro.config.js` está configurado para empaquetar archivos `.tflite`.)

2. **Importación dinámica desde el teléfono (sin recompilar):**
   Copia un archivo `.tflite` compatible al teléfono y usa el botón **"Importar .tflite"** dentro de la app.

## Orden estricto de clases
- `0`: `Lata` (Tacho Amarillo · Metal)
- `1`: `Carton` (Tacho Azul · Papel-Cartón)
- `2`: `Vidrio` (Tacho Verde · Vidrio)

## Formato de tensores
- Entrada: `[1, 640, 640, 3]` `float32` (RGB normalizado `[0, 1]`)
- Salida: `[1, 7, 8400]` `float32` (`cx, cy, w, h, Lata, Carton, Vidrio`)
