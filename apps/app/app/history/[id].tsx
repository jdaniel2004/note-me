import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatCents } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Header } from '@/Header';
import { Button } from '@/ui/Button';
import {
  addAdjustment,
  getHistoryDetail,
  refundPayment,
  type HistoryDetail,
} from '@/data';

export default function HistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { token } = useAuth();
  const router = useRouter();

  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !id) return;
    setDetail(await getHistoryDetail(token, id));
  }, [token, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const doRefund = async (paymentId: string) => {
    if (!token || !refundReason.trim()) {
      Alert.alert('Motivo', 'Indique o motivo do reembolso');
      return;
    }
    setBusy(true);
    try {
      await refundPayment(token, paymentId, refundReason.trim());
      setRefundingId(null);
      setRefundReason('');
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    } finally {
      setBusy(false);
    }
  };

  const doAdjust = async () => {
    if (!token || !detail) return;
    const cents = Math.round((parseFloat(adjAmount) || 0) * 100);
    if (!cents || !adjReason.trim()) {
      Alert.alert('Dados em falta', 'Indique um valor (≠0) e um motivo');
      return;
    }
    setBusy(true);
    try {
      await addAdjustment(token, detail.id, cents, adjReason.trim());
      setAdjAmount('');
      setAdjReason('');
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    } finally {
      setBusy(false);
    }
  };

  if (!detail) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title="Pedido" />
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={`Conta · ${detail.tableLabel}`} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
        {/* Items */}
        <Card theme={theme} title="Itens">
          {detail.lines.map((l, i) => (
            <Row key={i} theme={theme} left={`${l.quantity}× ${l.name}`} right={formatCents(l.lineGrossCents)} />
          ))}
          <Divider theme={theme} />
          <Row theme={theme} left="Pago" right={formatCents(detail.paidCents)} bold />
          {detail.refundedCents > 0 ? (
            <Row theme={theme} left="Reembolsado" right={formatCents(detail.refundedCents)} />
          ) : null}
          {detail.adjustmentsCents !== 0 ? (
            <Row theme={theme} left="Ajustes" right={formatCents(detail.adjustmentsCents)} />
          ) : null}
          <Row theme={theme} left="Líquido" right={formatCents(detail.netCents)} bold />
        </Card>

        {/* Payments */}
        <Card theme={theme} title="Pagamentos">
          {detail.payments.map((p) => (
            <View key={p.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border, gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.text }}>
                  {p.method} · {p.mode}
                  {p.refundedAt ? '  · REEMBOLSADO' : ''}
                </Text>
                <Text style={{ color: p.refundedAt ? theme.textMuted : theme.text, textDecorationLine: p.refundedAt ? 'line-through' : 'none' }}>
                  {formatCents(p.amountCents)}
                </Text>
              </View>
              {p.refundReason ? (
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>Motivo: {p.refundReason}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {p.receiptId ? (
                  <Button
                    label="Ver recibo"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: p.receiptId! } })}
                  />
                ) : null}
                {!p.refundedAt && refundingId !== p.id ? (
                  <Button label="Reembolsar" variant="danger" size="sm" onPress={() => setRefundingId(p.id)} />
                ) : null}
              </View>
              {refundingId === p.id ? (
                <View style={{ gap: 8 }}>
                  <TextInput
                    placeholder="Motivo do reembolso"
                    placeholderTextColor={theme.textMuted}
                    value={refundReason}
                    onChangeText={setRefundReason}
                    style={{ backgroundColor: theme.surfaceAlt, color: theme.text, borderRadius: 8, padding: 10 }}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button label="Confirmar reembolso" variant="danger" size="sm" loading={busy} onPress={() => doRefund(p.id)} />
                    <Button label="Cancelar" variant="ghost" size="sm" onPress={() => { setRefundingId(null); setRefundReason(''); }} />
                  </View>
                </View>
              ) : null}
            </View>
          ))}
        </Card>

        {/* Adjustments */}
        <Card theme={theme} title="Ajustes">
          {detail.adjustments.length === 0 ? (
            <Text style={{ color: theme.textMuted }}>Sem ajustes</Text>
          ) : (
            detail.adjustments.map((a) => (
              <View key={a.id} style={{ paddingVertical: 6 }}>
                <Row theme={theme} left={a.reason} right={formatCents(a.amountCents)} />
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>{new Date(a.createdAt).toLocaleString('pt-PT')}</Text>
              </View>
            ))
          )}
          <Divider theme={theme} />
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>Novo ajuste (valor com sinal, ex. -5)</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <TextInput
              placeholder="€ (ex. -5)"
              placeholderTextColor={theme.textMuted}
              value={adjAmount}
              onChangeText={setAdjAmount}
              keyboardType="numbers-and-punctuation"
              style={{ width: 90, backgroundColor: theme.surfaceAlt, color: theme.text, borderRadius: 8, padding: 10 }}
            />
            <TextInput
              placeholder="Motivo"
              placeholderTextColor={theme.textMuted}
              value={adjReason}
              onChangeText={setAdjReason}
              style={{ flex: 1, backgroundColor: theme.surfaceAlt, color: theme.text, borderRadius: 8, padding: 10 }}
            />
          </View>
          <Button label="Registar ajuste" size="sm" loading={busy} onPress={doAdjust} style={{ marginTop: 8 }} />
        </Card>
      </ScrollView>
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function Card({ theme, title, children }: { theme: Theme; title: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 14 }}>
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ theme, left, right, bold }: { theme: Theme; left: string; right: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: theme.text, fontWeight: bold ? '800' : '400', flex: 1 }}>{left}</Text>
      <Text style={{ color: theme.text, fontWeight: bold ? '800' : '400' }}>{right}</Text>
    </View>
  );
}

function Divider({ theme }: { theme: Theme }) {
  return <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />;
}
