"""
Export & parity validation script for YOLOv8n / YOLO11n -> LiteRT (.tflite)
Project: EcoVisión — Reciclaje IA (React Native)

Usage:
  python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 640
  python scripts/yolo/export_tflite.py --weights best.pt --test-image prueba.jpg --imgsz 416 --int8 --data data.yaml
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

EXPECTED_CLASSES = {0: "Lata", 1: "Carton", 2: "Vidrio"}


def validate_class_order(names: dict[int, str]) -> None:
    normalized = {int(k): str(v) for k, v in names.items()}
    print("Clases detectadas en el modelo:", normalized)
    if normalized != EXPECTED_CLASSES:
        print(
            f"[ADVERTENCIA] El orden esperado es {EXPECTED_CLASSES}, pero se obtuvo {normalized}. "
            "No continúes hasta verificar data.yaml."
        )


def run_predict_summary(model, image_path: Path, conf: float, label: str) -> dict[str, int]:
    results = model.predict(str(image_path), conf=conf, save=True, verbose=False)
    counts = {name: 0 for name in EXPECTED_CLASSES.values()}
    for r in results:
        if r.boxes is None:
            continue
        for cls_idx in r.boxes.cls.tolist():
            cls_name = model.names.get(int(cls_idx), f"cls_{int(cls_idx)}")
            counts[cls_name] = counts.get(cls_name, 0) + 1
    print(f"[{label}] Detecciones en {image_path.name} (conf>={conf}): {counts}")
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description="Exportar YOLO .pt a LiteRT (.tflite) y validar paridad.")
    parser.add_argument("--weights", required=True, help="Ruta al archivo best.pt entrenado")
    parser.add_argument("--test-image", help="Imagen de prueba (ej. prueba.jpg) para validar .pt vs .tflite")
    parser.add_argument("--imgsz", type=int, default=640, choices=[320, 416, 640], help="Tamaño de entrada")
    parser.add_argument("--conf", type=float, default=0.25, help="Umbral de confianza para validación")
    parser.add_argument("--int8", action="store_true", help="Exportar variante cuantizada INT8")
    parser.add_argument("--data", help="Ruta a data.yaml (requerida para calibración INT8)")
    parser.add_argument(
        "--dest",
        default="assets/models/reciclaje.tflite",
        help="Ruta destino dentro del proyecto React Native",
    )
    args = parser.parse_args()

    try:
        from ultralytics import YOLO
    except ImportError:
        print("Error: instala primero ultralytics (`pip install -r scripts/yolo/requirements.txt`).")
        return 1

    weights_path = Path(args.weights)
    if not weights_path.exists():
        print(f"Error: no se encontró {weights_path}")
        return 1

    model = YOLO(str(weights_path))
    validate_class_order(model.names)

    pt_counts = None
    test_img = Path(args.test_image) if args.test_image else None
    if test_img and test_img.exists():
        pt_counts = run_predict_summary(model, test_img, args.conf, "Modelo .pt")

    export_kwargs = {
        "format": "tflite",
        "imgsz": args.imgsz,
        "int8": args.int8,
    }
    if args.int8 and args.data:
        export_kwargs["data"] = args.data

    print("Exportando modelo con parámetros:", export_kwargs)
    exported_path = Path(model.export(**export_kwargs))
    print("Archivo exportado:", exported_path)

    if test_img and test_img.exists():
        mobile = YOLO(str(exported_path))
        tflite_counts = run_predict_summary(mobile, test_img, args.conf, "Modelo .tflite")
        if pt_counts is not None and pt_counts != tflite_counts:
            print(
                "[REVISAR] Hay diferencias entre .pt y .tflite. "
                "Revisa las imágenes guardadas en runs/detect/ antes de desplegar."
            )

    dest_path = Path(args.dest)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(exported_path, dest_path)
    print(f"Modelo copiado a {dest_path.resolve()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
