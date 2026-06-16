import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Permission } from '@noteme/shared';
import { AuthProvider, useAuth } from '@/auth';
import { ThemeProvider, useTheme } from '@/theme';
import { I18nProvider } from '@/i18n';
import { OfflineProvider } from '@/offline/OfflineProvider';

/** Decides the landing route for a signed-in user from their permissions. */
function defaultRouteFor(has: (p: Permission) => boolean): '/canvas' | '/kds' | '/admin' | null {
  if (has(Permission.POS_USE)) return '/canvas';
  if (has(Permission.KDS_USE)) return '/kds';
  if (has(Permission.ADMIN_ANALYTICS) || has(Permission.ADMIN_SETTINGS) || has(Permission.ADMIN_USERS))
    return '/admin';
  return null;
}

function Guard() {
  const { ready, user, has } = useAuth();
  const { theme } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const segs = segments as unknown as string[];
    const onLogin = segs[0] === 'login' || segs.length === 0;
    if (!user) {
      if (!onLogin) router.replace('/login');
      return;
    }
    // Signed in: keep users out of /login and send them to their home screen.
    const home = defaultRouteFor(has);
    if (onLogin && home) router.replace(home);
  }, [ready, user, segments, has, router]);

  if (!ready) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }
  return <Slot />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <StatusBar style="auto" />
            <OfflineProvider>
              <Guard />
            </OfflineProvider>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
