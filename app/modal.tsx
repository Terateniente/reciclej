import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Palette } from '@/src/core/theme/palette';

export default function ModalScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Avícola Visión · YOLO11n</Text>
      <Text style={styles.subtitle}>
        Detección avícola 100% local y offline (0: Gallina, 1: Gallo, 2: Pollo) con React Native,
        VisionCamera v5, LiteRT y SQLite.
      </Text>
      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Palette.bg,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: Palette.text,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: Palette.textSecondary,
    textAlign: 'center',
  },
});
