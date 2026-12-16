# AGENTS.md — Avícola Visión (React Native + Expo + YOLO11n)

Proyecto React Native (Expo SDK 58 + TypeScript + Development Build) para detectar **Gallina**, **Gallo** y **Pollo** con **YOLO11n** en tiempo real y 100% offline.

## Reglas del proyecto
- **No cambies el orden de clases:** `0: Gallina`, `1: Gallo`, `2: Pollo` (`src/core/constants/classes.ts`).
- **Mantén inferencia local/offline:** la detección se ejecuta en el dispositivo mediante `react-native-fast-tflite` (LiteRT/GPU/CoreML) + `react-native-vision-camera` v5.
- **Usa arquitectura por capas:**
  - `src/core/`: constantes, tema y pipeline YOLO11n (preprocesamiento + decodificador + NMS).
  - `src/domain/`: entidades, contratos de repositorio y casos de uso puros (reportes CSV/PDF/métricas).
  - `src/data/`: SQLite (`expo-sqlite`), repositorios y servicios de exportación/sincronización.
  - `src/presentation/`: store Zustand y pantallas (`camera/`, `dashboard/`, `history/`, `reports/`).
  - `app/`: rutas Expo Router delgadas que delegan en `src/presentation/`.
- **Privacidad estricta:** solo permiso `CAMERA`. No solicites permisos de almacenamiento ni guardes fotos/videos sin consentimiento explícito. La sincronización opcional con FastAPI solo envía resúmenes numéricos.
- **Validación obligatoria:** ejecuta `npm run typecheck` y `npm test` antes de declarar cualquier tarea terminada.
- **Continuous Native Generation (CNG):** no edites `android/` ni `ios/` manualmente; configura permisos y plugins en `app.json` y usa `npx expo prebuild` / `npx expo run:android`.

## Comandos principales
```bash
npm run typecheck     # Verificación estricta de TypeScript
npm test              # Pruebas unitarias con Vitest (YOLO, NMS, SQLite repo, CSV/PDF)
npm run android       # Compila e instala Development Build en teléfono Android físico
npm start             # Inicia Metro bundler (--dev-client)
```
