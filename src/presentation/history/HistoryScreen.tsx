import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Palette } from '@/src/core/theme/palette';
import type { InspectionSession } from '@/src/domain/entities/detection';
import { useAppStore } from '@/src/presentation/store/useAppStore';

export function HistoryScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const isLoading = useAppStore((s) => s.isLoadingSessions);
  const loadSessions = useAppStore((s) => s.loadSessions);
  const deleteSession = useAppStore((s) => s.deleteSession);

  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q) ||
        s.modelName.toLowerCase().includes(q)
    );
  }, [sessions, query]);

  const confirmDelete = (session: InspectionSession) => {
    Alert.alert(
      'Eliminar sesión',
      `¿Eliminar "${session.name}" del historial local SQLite?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => void deleteSession(session.id),
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={Palette.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar galpón, lote o nota..."
          placeholderTextColor={Palette.textMuted}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => void loadSessions()}
            tintColor={Palette.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="time-outline" size={38} color={Palette.textMuted} />
            <Text style={styles.emptyTitle}>Sin sesiones registradas</Text>
            <Text style={styles.emptySub}>
              Las sesiones que grabes desde la cámara se guardarán aquí en SQLite offline.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionName}>{item.name}</Text>
                <Text style={styles.sessionDate}>
                  {new Date(item.startedAt).toLocaleString('es-ES')} · {item.durationSec}s
                </Text>
              </View>
              <View style={styles.cardBadges}>
                <View
                  style={[
                    styles.syncBadge,
                    {
                      backgroundColor: item.synced
                        ? 'rgba(16, 185, 129, 0.16)'
                        : 'rgba(148, 163, 184, 0.16)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.syncBadgeText,
                      { color: item.synced ? Palette.primary : Palette.textSecondary },
                    ]}
                  >
                    {item.synced ? 'Sincronizado' : 'Local'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => confirmDelete(item)}
                  hitSlop={10}
                  accessibilityLabel={`Eliminar ${item.name}`}
                >
                  <Ionicons name="trash-outline" size={18} color={Palette.danger} />
                </Pressable>
              </View>
            </View>

            <View style={styles.pillRow}>
              <Text style={[styles.pill, { borderColor: Palette.gallina, color: Palette.gallina }]}>
                Gallina: {item.counts.Gallina}
              </Text>
              <Text style={[styles.pill, { borderColor: Palette.gallo, color: Palette.gallo }]}>
                Gallo: {item.counts.Gallo}
              </Text>
              <Text style={[styles.pill, { borderColor: Palette.pollo, color: Palette.pollo }]}>
                Pollo: {item.counts.Pollo}
              </Text>
              <Text style={[styles.pill, { borderColor: Palette.border, color: Palette.text }]}>
                Total: {item.counts.total}
              </Text>
            </View>

            <Text style={styles.metaLine}>
              Confianza: {(item.avgConfidence * 100).toFixed(0)}% · {item.avgFps.toFixed(1)} FPS ·{' '}
              {item.modelName}
            </Text>

            {item.notes.length > 0 && (
              <Text style={styles.notes}>{item.notes}</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: 12,
    margin: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: Palette.text,
    paddingVertical: 10,
    fontSize: 14,
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
    gap: 12,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 64,
    gap: 8,
  },
  emptyTitle: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
  },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: 14,
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  sessionName: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  sessionDate: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  syncBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  syncBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    fontSize: 12,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaLine: {
    color: Palette.textMuted,
    fontSize: 11,
  },
  notes: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontStyle: 'italic',
  },
});
