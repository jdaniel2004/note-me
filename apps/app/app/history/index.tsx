import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCents } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Header } from '@/Header';
import { getHistory, type HistorySession } from '@/data';

export default function HistoryList() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const router = useRouter();
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setSessions(await getHistory(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Pedidos anteriores" />
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
          {sessions.length === 0 ? (
            <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 30 }}>Sem registos.</Text>
          ) : (
            sessions.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/history/[id]', params: { id: s.id } })}
                style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 14 }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{s.tableLabel}</Text>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{formatCents(s.paidCents)}</Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {new Date(s.openedAt).toLocaleString('pt-PT')} · {s.orders} pedido(s) ·{' '}
                  {s.state === 'OPEN' ? 'em aberto' : 'fechado'}
                  {s.refundedCents > 0 ? ` · reembolsado ${formatCents(s.refundedCents)}` : ''}
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}
