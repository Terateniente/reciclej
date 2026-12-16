import React, { useMemo } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { POULTRY_CLASSES } from '@/src/core/constants/classes';
import { Palette } from '@/src/core/theme/palette';
import {
  aggregateDashboardStats,
  type DailyTrendPoint,
} from '@/src/domain/usecases/reports';
import { useAppStore } from '@/src/presentation/store/useAppStore';

function DailyBarChart({ data }: { data: DailyTrendPoint[] }) {
  if (data.length === 0) {
    return (
      <Text style={styles.emptyChart}>
        Aún no hay suficientes sesiones para graficar la tendencia diaria.
      </Text>
    );
  }

  const maxTotal = Math.max(1, ...data.map((d) => d.total));
  const chartHeight = 140;
  const barWidth = 28;
  const gap = 18;
  const chartWidth = Math.max(260, data.length * (barWidth + gap) + 16);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={chartWidth} height={chartHeight + 34}>
        {data.map((point, idx) => {
          const x = 12 + idx * (barWidth + gap);
          const hGal = (point.Gallina / maxTotal) * chartHeight;
          const hGlo = (point.Gallo / maxTotal) * chartHeight;
          const hPol = (point.Pollo / maxTotal) * chartHeight;

          const yPol = chartHeight - hPol;
          const yGlo = yPol - hGlo;
          const yGal = yGlo - hGal;

          return (
            <React.Fragment key={point.dateKey}>
              {hPol > 0 && (
                <Rect
                  x={x}
                  y={yPol}
                  width={barWidth}
                  height={hPol}
                  rx={3}
                  fill={Palette.pollo}
                />
              )}
              {hGlo > 0 && (
                <Rect
                  x={x}
                  y={yGlo}
                  width={barWidth}
                  height={hGlo}
                  rx={3}
                  fill={Palette.gallo}
                />
              )}
              {hGal > 0 && (
                <Rect
                  x={x}
                  y={yGal}
                  width={barWidth}
                  height={hGal}
                  rx={3}
                  fill={Palette.gallina}
                />
              )}
              <SvgText
                x={x + barWidth / 2}
                y={Math.max(12, yGal - 4)}
                fill={Palette.text}
                fontSize={10}
                fontWeight="700"
                textAnchor="middle"
              >
                {point.total}
              </SvgText>
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight + 20}
                fill={Palette.textSecondary}
                fontSize={10}
                textAnchor="middle"
              >
                {point.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </ScrollView>
  );
}

export function DashboardScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const isLoading = useAppStore((s) => s.isLoadingSessions);
  const loadSessions = useAppStore((s) => s.loadSessions);
  const seedDemoSessions = useAppStore((s) => s.seedDemoSessions);

  const stats = useMemo(() => aggregateDashboardStats(sessions), [sessions]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={() => void loadSessions()}
          tintColor={Palette.primary}
        />
      }
    >
      {/* KPI Grid */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Sesiones</Text>
          <Text style={styles.kpiValue}>{stats.totalSessions}</Text>
          <Text style={styles.kpiSub}>{stats.unsyncedSessions} sin sincronizar</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Aves Contadas</Text>
          <Text style={[styles.kpiValue, { color: Palette.primary }]}>
            {stats.totals.total}
          </Text>
          <Text style={styles.kpiSub}>Pico máx: {stats.peakTotal}</Text>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Confianza Prom.</Text>
          <Text style={styles.kpiValue}>
            {(stats.avgConfidence * 100).toFixed(0)}%
          </Text>
          <Text style={styles.kpiSub}>YOLO11n local</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Rendimiento Prom.</Text>
          <Text style={styles.kpiValue}>{stats.avgFps.toFixed(1)} FPS</Text>
          <Text style={styles.kpiSub}>Inferencia offline</Text>
        </View>
      </View>

      {/* Class Distribution */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Distribución por Clase (Orden YOLO11n)</Text>
        {POULTRY_CLASSES.map((cls) => {
          const total = stats.totals[cls.name];
          const pct = stats.percentages[cls.name];
          return (
            <View key={cls.id} style={styles.barRow}>
              <View style={styles.barHeader}>
                <Text style={[styles.barLabel, { color: cls.color }]}>
                  {cls.id}: {cls.name}
                </Text>
                <Text style={styles.barStat}>
                  {total} ({pct.toFixed(1)}%)
                </Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.min(100, pct)}%`,
                      backgroundColor: cls.color,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>

      {/* Daily Trend Chart */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Conteos Diarios (Últimos 7 días)</Text>
        <DailyBarChart data={stats.dailyTrend} />
      </View>

      {sessions.length === 0 && (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Base SQLite vacía</Text>
          <Text style={styles.emptySub}>
            Inicia una sesión en la pestaña Cámara o carga 3 sesiones de ejemplo para probar el
            Dashboard, Historial y exportación CSV/PDF.
          </Text>
          <Pressable
            style={styles.demoBtn}
            onPress={() => void seedDemoSessions()}
          >
            <Text style={styles.demoBtnText}>Cargar Sesiones de Demostración</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: Palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 14,
  },
  kpiLabel: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  kpiValue: {
    color: Palette.text,
    fontSize: 26,
    fontWeight: '800',
    marginTop: 4,
  },
  kpiSub: {
    color: Palette.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  barRow: {
    gap: 6,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  barStat: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  barTrack: {
    height: 10,
    backgroundColor: Palette.bg,
    borderRadius: 5,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 5,
  },
  emptyChart: {
    color: Palette.textMuted,
    fontSize: 13,
    paddingVertical: 16,
  },
  emptyBox: {
    backgroundColor: Palette.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    color: Palette.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  demoBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  demoBtnText: {
    color: Palette.bg,
    fontSize: 13,
    fontWeight: '800',
  },
});
