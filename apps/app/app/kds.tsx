import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {
  OrderState,
  SocketEvent,
  type KdsOrderView,
} from '@noteme/shared';
import { useTheme, type Theme } from '@/theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/auth';
import { Header } from '@/Header';
import { getSocket } from '@/socket';
import { cancelOrderItem, getKdsBoard, getOpSettings, serveOrder } from '@/data';

function colorFor(seconds: number, warn: number, danger: number, theme: Theme): string {
  if (seconds >= danger) return theme.danger;
  if (seconds >= warn) return theme.warning;
  return theme.success;
}

export default function Kds() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const { token } = useAuth();
  const [orders, setOrders] = useState<KdsOrderView[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [warn, setWarn] = useState(300);
  const [danger, setDanger] = useState(600);

  // Per-order anchor: the device-clock epoch the order was "sent", derived once
  // from the server's ageSeconds. Counting from this uses only the device clock,
  // so it never sticks at 0:00 due to device/server clock differences.
  const anchors = useRef<Map<string, number>>(new Map()).current;
  const anchorFor = (o: KdsOrderView): number => {
    let a = anchors.get(o.id);
    if (a === undefined) {
      a = Date.now() - (o.ageSeconds ?? 0) * 1000;
      anchors.set(o.id, a);
    }
    return a;
  };
  const elapsed = (o: KdsOrderView): number =>
    Math.max(0, Math.floor((now - anchorFor(o)) / 1000));

  // Ticking clock — `now` is consumed below, so this re-renders every second.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Color thresholds are defined in the backend settings.
  useEffect(() => {
    if (!token) return;
    getOpSettings(token)
      .then((s) => {
        setWarn(s.kdsWarnSeconds);
        setDanger(s.kdsDangerSeconds);
      })
      .catch(() => {});
  }, [token]);

  // Initial load + realtime subscription.
  useEffect(() => {
    if (!token) return;
    let active = true;
    getKdsBoard(token).then((b) => active && setOrders(b));

    const socket = getSocket(token);
    const upsert = (o: KdsOrderView) =>
      setOrders((prev) => {
        const rest = prev.filter((x) => x.id !== o.id);
        // Only SENT orders belong on the board.
        return o.state === OrderState.SENT
          ? [...rest, o].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          : rest;
      });

    socket.on(SocketEvent.ORDER_NEW, upsert);
    socket.on(SocketEvent.ORDER_UPDATED, upsert);
    return () => {
      active = false;
      socket.off(SocketEvent.ORDER_NEW, upsert);
      socket.off(SocketEvent.ORDER_UPDATED, upsert);
    };
  }, [token]);

  const markDone = async (orderId: string) => {
    if (!token) return;
    setOrders((prev) => prev.filter((o) => o.id !== orderId)); // optimistic
    try {
      await serveOrder(token, orderId);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Failed');
    }
  };

  const submitCancel = async (itemId: string, reason?: string) => {
    if (!token) return;
    try {
      await cancelOrderItem(token, itemId, reason);
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Failed');
    }
  };

  const promptCancel = (itemId: string) => {
    // iOS supports a typed reason; Android confirms with a default reason.
    if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
      Alert.prompt(t('kds.cancelReason'), undefined, (reason) =>
        submitCancel(itemId, reason),
      );
    } else {
      Alert.alert(t('kds.cancel'), t('kds.cancelReason'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), onPress: () => submitCancel(itemId, 'Cancelado') },
      ]);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={t('kds.title')} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
        {orders.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>
            {t('kds.empty')}
          </Text>
        ) : (
          orders.map((o) => {
            const secs = elapsed(o);
            const accent = colorFor(secs, warn, danger, theme);
            const mins = Math.floor(secs / 60);
            return (
              <View
                key={o.id}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: 12,
                  borderLeftWidth: 8,
                  borderLeftColor: accent,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 14,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>
                    #{o.shortCode} · {o.roomName} / {o.tableLabel}
                  </Text>
                  <Text style={{ color: accent, fontWeight: '800' }}>
                    {mins}:{String(secs % 60).padStart(2, '0')}
                  </Text>
                </View>

                {/* Requests appear as plain text. */}
                <View style={{ marginTop: 10, gap: 8 }}>
                  {o.items.map((it) => (
                    <View
                      key={it.id}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Text style={{ color: theme.text, fontSize: 16, flex: 1 }}>
                        {it.quantity}× {it.productName}
                        {it.modifiers.length ? `  (${it.modifiers.join(', ')})` : ''}
                        {it.notes ? `  — ${it.notes}` : ''}
                      </Text>
                      <Pressable onPress={() => promptCancel(it.id)} hitSlop={8}>
                        <Text style={{ color: theme.danger, fontWeight: '700' }}>✕</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={() => markDone(o.id)}
                  style={{
                    marginTop: 12,
                    backgroundColor: theme.success,
                    borderRadius: 10,
                    padding: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: theme.primaryText, fontWeight: '800' }}>{t('kds.done')}</Text>
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
