import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { getRecycleClassMeta } from '@/src/core/constants/classes';
import type { Detection } from '@/src/domain/entities/detection';

interface DetectionOverlayProps {
  detections: readonly Detection[];
  width: number;
  height: number;
}

/**
 * Modern HUD bounding boxes with reinforced corner reticles and bin guidance tag,
 * inspired by D:\Malu\scripts\04_detector_reciclaje.py (`dibujar_caja_moderna`).
 */
export function DetectionOverlay({
  detections,
  width,
  height,
}: DetectionOverlayProps) {
  if (width <= 0 || height <= 0 || detections.length === 0) {
    return null;
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        {detections.map((det) => {
          const meta = getRecycleClassMeta(det.classId);
          const x = det.box.x * width;
          const y = det.box.y * height;
          const w = Math.max(24, det.box.width * width);
          const h = Math.max(24, det.box.height * height);
          const x2 = x + w;
          const y2 = y + h;
          const corner = Math.max(12, Math.min(24, Math.min(w, h) * 0.24));

          const topText = `${meta.displayName.toUpperCase()}  ${Math.round(det.confidence * 100)}%`;
          const subText = meta.binName;
          const tagW = Math.max(126, topText.length * 7.4 + 18);
          const tagH = 34;
          const tagY = y > tagH + 6 ? y - tagH - 6 : y + 6;
          const tagX = Math.max(6, Math.min(width - tagW - 6, x));

          return (
            <G key={det.id}>
              {/* Translucent box frame */}
              <Rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={8}
                stroke={meta.color}
                strokeOpacity={0.55}
                strokeWidth={1.5}
                fill={meta.glowBg}
              />

              {/* Reinforced L-corners */}
              <Line x1={x} y1={y} x2={x + corner} y2={y} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />
              <Line x1={x} y1={y} x2={x} y2={y + corner} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />

              <Line x1={x2} y1={y} x2={x2 - corner} y2={y} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />
              <Line x1={x2} y1={y} x2={x2} y2={y + corner} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />

              <Line x1={x} y1={y2} x2={x + corner} y2={y2} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />
              <Line x1={x} y1={y2} x2={x} y2={y2 - corner} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />

              <Line x1={x2} y1={y2} x2={x2 - corner} y2={y2} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />
              <Line x1={x2} y1={y2} x2={x2} y2={y2 - corner} stroke={meta.color} strokeWidth={3.5} strokeLinecap="round" />

              {/* Frosted tag card */}
              <Rect
                x={tagX}
                y={tagY}
                width={tagW}
                height={tagH}
                rx={7}
                fill="rgba(7, 11, 20, 0.88)"
                stroke={meta.color}
                strokeWidth={1.5}
              />
              <SvgText
                x={tagX + 9}
                y={tagY + 14}
                fill={meta.color}
                fontSize={11}
                fontWeight="800"
              >
                {topText}
              </SvgText>
              <SvgText
                x={tagX + 9}
                y={tagY + 28}
                fill="#E2E8F0"
                fontSize={10}
                fontWeight="600"
              >
                {subText}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
