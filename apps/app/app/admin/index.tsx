import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { formatCents } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { getAnalytics, type Analytics } from '@/data';

type RangeKey = '7' | '30' | '90';

export default function AdminDashboard() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [range, setRange] = useState<RangeKey>('30');
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const from = new Date(Date.now() - Number(range) * 864e5).toISOString();
      setData(await getAnalytics(token, from, new Date().toISOString()));
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token, range]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['7', '30', '90'] as RangeKey[]).map((r) => (
            <Pressable
              key={r}
              onPress={() => setRange(r)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: range === r ? theme.primary : theme.surface,
                borderWidth: 1,
                borderColor: range === r ? theme.primary : theme.border,
              }}
            >
              <Text style={{ color: range === r ? theme.primaryText : theme.text, fontWeight: '600' }}>
                {r}d
              </Text>
            </Pressable>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
        ) : !data ? (
          <Text style={{ color: theme.textMuted }}>Sem dados.</Text>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <Stat theme={theme} label="Receita" value={formatCents(data.revenueCents)} />
              <Stat theme={theme} label="Pedidos" value={String(data.ordersCount)} />
              <Stat theme={theme} label="Itens" value={String(data.itemsSold)} />
            </View>

            <Card theme={theme} title="Pagamentos por método">
              {data.paymentsByMethod.length === 0 ? (
                <Text style={{ color: theme.textMuted }}>Sem dados</Text>
              ) : (
                data.paymentsByMethod.map((p) => (
                  <Line key={p.method} theme={theme} left={p.method} right={formatCents(p.amountCents)} />
                ))
              )}
            </Card>

            <Card theme={theme} title="Produtos mais vendidos">
              {data.topProducts.length === 0 ? (
                <Text style={{ color: theme.textMuted }}>Sem dados</Text>
              ) : (
                data.topProducts.map((p) => (
                  <Line key={p.name} theme={theme} left={p.name} right={String(p.quantity)} />
                ))
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function Stat({ theme, label, value }: { theme: Theme; label: string; value: string }) {
  return (
    <View
      style={{
        flexGrow: 1,
        minWidth: 100,
        backgroundColor: theme.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 14,
      }}
    >
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>
        {label}
      </Text>
      <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

function Card({ theme, title, children }: { theme: Theme; title: string; children: React.ReactNode }) {
  return (
    <View
      style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 14 }}
    >
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Line({ theme, left, right }: { theme: Theme; left: string; right: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
      <Text style={{ color: theme.text }}>{left}</Text>
      <Text style={{ color: theme.text, fontWeight: '600' }}>{right}</Text>
    </View>
  );
}
