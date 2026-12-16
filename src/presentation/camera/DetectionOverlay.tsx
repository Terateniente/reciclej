import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import { getPoultryClassMeta } from '@/src/core/constants/classes';
import type { Detection } from '@/src/domain/entities/detection';

interface DetectionOverlayProps {
  detections: readonly Detection[];
  width: number;
  height: number;
}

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
          const meta = getPoultryClassMeta(det.classId);
          const x = det.box.x * width;
          const y = det.box.y * height;
          const w = Math.max(12, det.box.width * width);
          const h = Math.max(12, det.box.height * height);
          const label = `${meta.name} ${Math.round(det.confidence * 100)}%`;
          const badgeWidth = Math.max(76, label.length * 7.2 + 12);
          const badgeHeight = 20;
          const badgeY = y > badgeHeight + 4 ? y - badgeHeight - 2 : y + 2;

          return (
            <G key={det.id}>
              <Rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={6}
                stroke={meta.color}
                strokeWidth={2.5}
                fill="rgba(15, 23, 42, 0.08)"
              />
              <Rect
                x={x}
                y={badgeY}
                width={badgeWidth}
                height={badgeHeight}
                rx={4}
                fill={meta.color}
              />
              <SvgText
                x={x + 6}
                y={badgeY + 14}
                fill="#0B1120"
                fontSize={11}
                fontWeight="700"
              >
                {label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
