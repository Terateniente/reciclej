import React, { useMemo } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { MODEL_BENCHMARK, RECYCLE_CLASSES } from '@/src/core/constants/classes';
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
        Graba tu primera sesión desde el Escáner para ver la curva de reciclaje diaria.
      </Text>
    );
  }

  const maxTotal = Math.max(1, ...data.map((d) => d.total));
  const chartHeight = 144;
  const barWidth = 30;
  const gap = 18;
  const chartWidth = Math.max(260, data.length * (barWidth + gap) + 20);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={chartWidth} height={chartHeight + 36}>
        {data.map((point, idx) => {
          const x = 14 + idx * (barWidth + gap);
          const hLat = (point.Lata / maxTotal) * chartHeight;
          const hCar = (point.Carton / maxTotal) * chartHeight;
          const hVid = (point.Vidrio / maxTotal) * chartHeight;

          const yVid = chartHeight - hVid;
          const yCar = yVid - hCar;
          const yLat = yCar - hLat;

          return (
            <React.Fragment key={point.dateKey}>
              {hVid > 0 && (
                <Rect x={x} y={yVid} width={barWidth} height={hVid} rx={4} fill={Palette.vidrio} />
              )}
              {hCar > 0 && (
                <Rect x={x} y={yCar} width={barWidth} height={hCar} rx={4} fill={Palette.carton} />
              )}
              {hLat > 0 && (
                <Rect x={x} y={yLat} width={barWidth} height={hLat} rx={4} fill={Palette.lata} />
              )}
              <SvgText
                x={x + barWidth / 2}
                y={Math.max(12, yLat - 5)}
                fill={Palette.text}
                fontSize={10}
                fontWeight="800"
                textAnchor="middle"
              >
                {point.total}
              </SvgText>
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight + 22}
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
  const co2Kg = (stats.co2SavedGrams / 1000).toFixed(2);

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
      {/* Hero Eco-Impact Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View style={styles.heroPill}>
            <Ionicons name="leaf" size={13} color={Palette.primary} />
            <Text style={styles.heroPillText}>IMPACTO ECOVISIÓN</Text>
          </View>
          <Text style={styles.heroSessions}>{stats.totalSessions} sesiones</Text>
        </View>

        <View style={styles.heroStatsRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroValue}>{stats.totals.total}</Text>
            <Text style={styles.heroLabel}>Residuos clasificados</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={{ flex: 1, paddingLeft: 14 }}>
            <Text style={[styles.heroValue, { color: Palette.primary }]}>
              {co2Kg} <Text style={styles.heroUnit}>kg</Text>
            </Text>
            <Text style={styles.heroLabel}>CO₂ evitado est.</Text>
          </View>
        </View>

        <View style={styles.heroFooter}>
          <Text style={styles.heroMeta}>
            Confianza prom: {(stats.avgConfidence * 100).toFixed(0)}% · Rendimiento:{' '}
            {stats.avgFps.toFixed(1)} FPS
          </Text>
        </View>
      </View>

      {/* Bin Color Guide + Live Totals */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Guía de Tachos y Distribución</Text>
        {RECYCLE_CLASSES.map((cls) => {
          const total = stats.totals[cls.name];
          const pct = stats.percentages[cls.name];
          return (
            <View key={cls.id} style={styles.binGuideRow}>
              <View style={[styles.binDotIcon, { backgroundColor: cls.glowBg, borderColor: cls.color }]}>
                <Ionicons name={cls.icon} size={18} color={cls.color} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.barHeader}>
                  <Text style={[styles.barLabel, { color: cls.color }]}>
                    {cls.displayName} · {cls.binName}
                  </Text>
                  <Text style={styles.barStat}>
                    {total} ({pct.toFixed(0)}%)
                  </Text>
                </View>
                <Text style={styles.binExamples}>
                  {cls.examples} · mAP@50 {cls.valMap50.toFixed(1)}%
                </Text>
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
            </View>
          );
        })}
      </View>

      {/* 7-Day Trend Chart */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Tendencia Diaria (7 días)</Text>
          <Text style={styles.sectionTag}>YOLOv8n · {MODEL_BENCHMARK.valMap50}% mAP</Text>
        </View>
        <DailyBarChart data={stats.dailyTrend} />
      </View>

      {sessions.length === 0 && (
        <View style={styles.emptyBox}>
          <Ionicons name="analytics-outline" size={30} color={Palette.primary} />
          <Text style={styles.emptyTitle}>Sin sesiones guardadas todavía</Text>
          <Text style={styles.emptySub}>
            Escanea latas, cartón o vidrio desde la cámara, o carga 3 sesiones de demostración
            para explorar gráficos y reportes PDF/CSV al instante.
          </Text>
          <Pressable
            style={styles.demoBtn}
            onPress={() => void seedDemoSessions()}
          >
            <Text style={styles.demoBtnText}>Cargar Sesiones de Ejemplo</Text>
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
    paddingBottom: 28,
  },
  heroCard: {
    backgroundColor: Palette.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.32)',
    padding: 18,
    gap: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(52, 211, 153, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroPillText: {
    color: Palette.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  heroSessions: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroDivider: {
    width: 1,
    height: 44,
    backgroundColor: Palette.border,
  },
  heroValue: {
    color: Palette.text,
    fontSize: 32,
    fontWeight: '900',
  },
  heroUnit: {
    fontSize: 16,
    fontWeight: '700',
  },
  heroLabel: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  heroFooter: {
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    paddingTop: 10,
  },
  heroMeta: {
    color: Palette.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 16,
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '800',
  },
  sectionTag: {
    color: Palette.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  binGuideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  binDotIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  barLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  barStat: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '700',
  },
  binExamples: {
    color: Palette.textMuted,
    fontSize: 11,
  },
  barTrack: {
    height: 8,
    backgroundColor: Palette.bg,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  emptyChart: {
    color: Palette.textMuted,
    fontSize: 13,
    paddingVertical: 14,
  },
  emptyBox: {
    backgroundColor: Palette.surfaceElevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '800',
  },
  emptySub: {
    color: Palette.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  demoBtn: {
    backgroundColor: Palette.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 6,
  },
  demoBtnText: {
    color: Palette.bg,
    fontSize: 13,
    fontWeight: '900',
  },
});
