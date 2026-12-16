import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Palette } from '@/src/core/theme/palette';

export default function ModalScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>EcoVisión · Reciclaje IA</Text>
      <Text style={styles.subtitle}>
        Clasificador Inteligente de Reciclaje 100% offline con YOLOv8n LiteRT: 0=Lata (Tacho
        Amarillo), 1=Cartón (Tacho Azul) y 2=Vidrio (Tacho Verde).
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
