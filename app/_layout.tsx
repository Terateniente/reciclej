import { useEffect } from 'react';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { Palette } from '@/src/core/theme/palette';
import { useAppStore } from '@/src/presentation/store/useAppStore';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const AvicolaTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Palette.primary,
    background: Palette.bg,
    card: Palette.surface,
    text: Palette.text,
    border: Palette.border,
  },
};

export default function RootLayout() {
  const loadSessions = useAppStore((s) => s.loadSessions);

  useEffect(() => {
    void loadSessions().finally(() => {
      void SplashScreen.hideAsync();
    });
  }, [loadSessions]);

  return (
    <ThemeProvider value={AvicolaTheme}>
      <StatusBar style="light" />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="modal"
          options={{
            presentation: 'modal',
            title: 'Acerca de Avícola Visión',
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
