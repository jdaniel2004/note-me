import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import { SocketEvent, type TableReadyPayload } from '@noteme/shared';
import { getSocket } from './socket';
import { registerPushToken } from './data';

// Expo Go (SDK 53+) removed notifications support, and merely importing
// `expo-notifications` triggers a push-token auto-registration side-effect that
// throws there. Web has no support either. So we only lazy-load the module in a
// development/production build on a real device.
const isExpoGo = Constants.appOwnership === 'expo';
const notificationsSupported = Platform.OS !== 'web' && !isExpoGo;

/**
 * Subscribe the current device to "table ready" events. On a real
 * dev/production build it pops a system notification; in Expo Go / web it falls
 * back to an in-app alert so the feature still works everywhere.
 */
export function useTableReadyNotifications(token: string | null): void {
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      let notify: (payload: TableReadyPayload) => void;

      if (notificationsSupported) {
        const Notifications = await import('expo-notifications');
        if (cancelled) return;
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
          }),
        });
        const perm = await Notifications.getPermissionsAsync();
        const granted =
          perm.status === 'granted'
            ? true
            : (await Notifications.requestPermissionsAsync()).status === 'granted';

        // Register this device for remote push (needs an EAS projectId).
        const projectId =
          (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas
            ?.projectId ?? (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;
        if (granted && projectId) {
          try {
            const expoToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
            await registerPushToken(token, expoToken, Platform.OS);
          } catch {
            /* push token registration is best-effort */
          }
        }

        notify = (payload) => {
          void Notifications.scheduleNotificationAsync({
            content: {
              title: 'Mesa pronta',
              body: `${payload.tableLabel} — pedido pronto para servir`,
              data: { orderId: payload.orderId, tableId: payload.tableId },
            },
            trigger: null, // immediate
          });
        };
      } else {
        // Expo Go / web fallback.
        notify = (payload) =>
          Alert.alert('Mesa pronta', `${payload.tableLabel} — pedido pronto para servir`);
      }

      if (cancelled) return;
      const socket = getSocket(token);
      socket.on(SocketEvent.TABLE_READY, notify);
      cleanup = () => socket.off(SocketEvent.TABLE_READY, notify);
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [token]);
}
