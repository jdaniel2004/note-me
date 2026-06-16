import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatCents, splitEvenly } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Header } from '@/Header';
import { Button } from '@/ui/Button';
import {
  getCheck,
  getPaymentMethods,
  getSessionPayments,
  takePayment,
  type OpenCheck,
  type PaymentMethod,
  type SessionPayment,
  type PayResult,
} from '@/data';

type Mode = 'FULL' | 'BY_PEOPLE' | 'BY_ITEMS';

export default function CheckScreen() {
  const { tableId } = useLocalSearchParams<{ tableId: string }>();
  const { theme } = useTheme();
  const { token } = useAuth();
  const router = useRouter();

  const [check, setCheck] = useState<OpenCheck | null | undefined>(undefined);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [payments, setPayments] = useState<SessionPayment[]>([]);
  const [methodId, setMethodId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('FULL');
  const [people, setPeople] = useState(2);
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !tableId) return;
    const [c, m] = await Promise.all([getCheck(token, tableId), getPaymentMethods(token)]);
    setCheck(c);
    setMethods(m);
    setMethodId((prev) => prev ?? m[0]?.id ?? null);
    if (c) setPayments(await getSessionPayments(token, c.sessionId));
  }, [token, tableId]);

  useEffect(() => {
    void load();
  }, [load]);

  const paidSoFar = useMemo(
    () => payments.reduce((s, p) => s + p.amountCents, 0),
    [payments],
  );
  const remaining = (check?.totalGrossCents ?? 0) - paidSoFar;

  const afterPay = async (res: PayResult) => {
    await load();
    setSelectedQty({});
    Alert.alert(
      res.freed ? 'Conta paga' : 'Pagamento registado',
      `Recibo ${res.receiptNumber} · ${formatCents(res.amountCents)}`,
      [
        {
          text: 'Imprimir recibo',
          onPress: () =>
            router.push({ pathname: '/receipt/[id]', params: { id: res.receiptId } }),
        },
        {
          text: res.freed ? 'Concluir' : 'OK',
          onPress: () => {
            if (res.freed) router.back();
          },
        },
      ],
    );
  };

  const runPay = async (body: Parameters<typeof takePayment>[2]) => {
    if (!token || !check || !methodId) return;
    setBusy(true);
    try {
      const res = await takePayment(token, check.sessionId, body);
      await afterPay(res);
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha no pagamento');
    } finally {
      setBusy(false);
    }
  };

  if (check === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Conta" />
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  if (check === null) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Conta" />
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>
          Sem conta aberta nesta mesa.
        </Text>
      </View>
    );
  }

  const shares = mode === 'BY_PEOPLE' ? splitEvenly(check.totalGrossCents, people) : [];
  const paidPayers = new Set(
    payments
      .filter((p) => p.mode === 'BY_PEOPLE' && p.peopleCount === people)
      .map((p) => p.payerIndex),
  );
  const selectedTotal = check.lines.reduce(
    (s, l) => s + (selectedQty[l.orderItemId] ?? 0) * l.unitPriceCents,
    0,
  );
  const selectedItems = Object.entries(selectedQty)
    .filter(([, q]) => q > 0)
    .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Conta" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
        {/* Items */}
        <Card theme={theme}>
          {check.lines.map((l) => (
            <View
              key={l.orderItemId}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 6,
                opacity: l.paid ? 0.45 : 1,
              }}
            >
              <Text style={{ color: theme.text, flex: 1 }}>
                {l.quantity}× {l.name}
                {l.paid ? '  ✓' : ''}
              </Text>
              <Text style={{ color: theme.text }}>{formatCents(l.lineGrossCents)}</Text>
            </View>
          ))}
          <Divider theme={theme} />
          <Row label="Subtotal s/IVA" value={formatCents(check.totalNetCents)} theme={theme} muted />
          <Row label="IVA" value={formatCents(check.totalTaxCents)} theme={theme} muted />
          <Row label="Total" value={formatCents(check.totalGrossCents)} theme={theme} bold />
          <Row label="Em falta" value={formatCents(remaining)} theme={theme} bold />
        </Card>

        {/* Payment method */}
        <Label theme={theme}>Método de pagamento</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {methods.map((m) => (
            <Chip
              key={m.id}
              label={m.name}
              active={m.id === methodId}
              onPress={() => setMethodId(m.id)}
              theme={theme}
            />
          ))}
        </View>

        {/* Mode */}
        <Label theme={theme}>Dividir</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Total" active={mode === 'FULL'} onPress={() => setMode('FULL')} theme={theme} />
          <Chip label="Por pessoas" active={mode === 'BY_PEOPLE'} onPress={() => setMode('BY_PEOPLE')} theme={theme} />
          <Chip label="Por itens" active={mode === 'BY_ITEMS'} onPress={() => setMode('BY_ITEMS')} theme={theme} />
        </View>

        {mode === 'FULL' && (
          <Button
            label={`Pagar ${formatCents(remaining)}`}
            fullWidth
            disabled={busy || remaining <= 0 || !methodId}
            onPress={() => runPay({ mode: 'FULL', paymentMethodId: methodId! })}
          />
        )}

        {mode === 'BY_PEOPLE' && (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ color: theme.text }}>Pessoas:</Text>
              <Stepper value={people} onChange={setPeople} theme={theme} />
            </View>
            {shares.map((amt, i) => (
              <Button
                key={i}
                label={`Pessoa ${i + 1}: ${formatCents(amt)}${paidPayers.has(i) ? ' ✓' : ''}`}
                fullWidth
                variant={paidPayers.has(i) ? 'secondary' : 'primary'}
                disabled={busy || paidPayers.has(i) || !methodId}
                onPress={() =>
                  runPay({ mode: 'BY_PEOPLE', paymentMethodId: methodId!, people, payerIndex: i })
                }
              />
            ))}
          </View>
        )}

        {mode === 'BY_ITEMS' && (
          <View style={{ gap: 8 }}>
            {check.lines.map((l) => {
              const remaining = l.remainingQuantity ?? l.quantity;
              const picked = selectedQty[l.orderItemId] ?? 0;
              return (
                <View
                  key={l.orderItemId}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: picked > 0 ? theme.primary : theme.border,
                    backgroundColor: theme.surface,
                    opacity: remaining <= 0 ? 0.4 : 1,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.text, flex: 1 }}>{l.name}</Text>
                    <Text style={{ color: theme.text }}>{formatCents(l.unitPriceCents)}/un</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {remaining > 0 ? `${remaining} por pagar` : 'pago'}
                    </Text>
                    {remaining > 0 ? (
                      <Stepper
                        value={picked}
                        min={0}
                        max={remaining}
                        onChange={(v) =>
                          setSelectedQty((prev) => ({ ...prev, [l.orderItemId]: v }))
                        }
                        theme={theme}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
            <Button
              label={`Pagar ${formatCents(selectedTotal)}`}
              fullWidth
              disabled={busy || selectedItems.length === 0 || !methodId}
              onPress={() =>
                runPay({ mode: 'BY_ITEMS', paymentMethodId: methodId!, items: selectedItems })
              }
            />
          </View>
        )}

        {/* Payments so far */}
        {payments.length > 0 && (
          <Card theme={theme}>
            <Label theme={theme}>Pagamentos</Label>
            {payments.map((p) => (
              <Pressable
                key={p.id}
                onPress={() =>
                  p.receiptId &&
                  router.push({ pathname: '/receipt/[id]', params: { id: p.receiptId } })
                }
                style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}
              >
                <Text style={{ color: theme.textMuted }}>
                  {p.method} · {p.mode}
                </Text>
                <Text style={{ color: theme.primary }}>
                  {formatCents(p.amountCents)} {p.receiptNumber ? `· ${p.receiptNumber}` : ''}
                </Text>
              </Pressable>
            ))}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function Card({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.border,
        padding: 14,
      }}
    >
      {children}
    </View>
  );
}

function Label({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return (
    <Text style={{ color: theme.textMuted, fontWeight: '700', textTransform: 'uppercase', fontSize: 12 }}>
      {children}
    </Text>
  );
}

function Divider({ theme }: { theme: Theme }) {
  return <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />;
}

function Row({
  label,
  value,
  theme,
  bold,
  muted,
}: {
  label: string;
  value: string;
  theme: Theme;
  bold?: boolean;
  muted?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
      <Text style={{ color: muted ? theme.textMuted : theme.text, fontWeight: bold ? '800' : '400' }}>
        {label}
      </Text>
      <Text style={{ color: muted ? theme.textMuted : theme.text, fontWeight: bold ? '800' : '400' }}>
        {value}
      </Text>
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
  theme,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  theme: Theme;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: active ? theme.primary : theme.surface,
        borderWidth: 1,
        borderColor: active ? theme.primary : theme.border,
      }}
    >
      <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function Stepper({
  value,
  onChange,
  theme,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
}: {
  value: number;
  onChange: (n: number) => void;
  theme: Theme;
  min?: number;
  max?: number;
}) {
  const btn = {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: theme.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={btn}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>−</Text>
      </Pressable>
      <Text style={{ color: theme.text, fontSize: 18, minWidth: 24, textAlign: 'center' }}>
        {value}
      </Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={btn}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>+</Text>
      </Pressable>
    </View>
  );
}
