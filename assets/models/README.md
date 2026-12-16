# Modelos YOLO11n (LiteRT / TFLite)

Coloca aquí tu modelo exportado como `aves.tflite`:

```powershell
python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 640
```

Luego tienes **dos formas** de cargarlo en la app React Native:

1. **Empaquetado dentro del APK (recomendado para producción):**
   Abre `src/core/yolo/modelSource.ts` y cambia `null` por:
   ```ts
   export const BUNDLED_MODEL_SOURCE = require('@/assets/models/aves.tflite');
   ```
   (`metro.config.js` ya está configurado para empaquetar `.tflite`).

2. **Importación dinámica desde el teléfono (sin recompilar):**
   Copia `aves.tflite` al teléfono y usa el botón **"Importar .tflite"** en la pantalla Cámara.

## Orden estricto de clases
- `0`: Gallina
- `1`: Gallo
- `2`: Pollo
