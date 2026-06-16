import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { getReceipt, type ReceiptResponse } from '@/data';
import { printReceiptText, thermalSupported } from '@/printing/printer';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function receiptHtml(text: string): string {
  // Monospace, ~80mm thermal width.
  return `<html><head><meta name="viewport" content="width=device-width"/></head>
  <body style="margin:0;padding:8px;">
  <pre style="font-family: 'Courier New', monospace; font-size: 12px; line-height: 1.35; white-space: pre; margin:0;">${escapeHtml(
    text,
  )}</pre></body></html>`;
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { token } = useAuth();
  const router = useRouter();
  const [receipt, setReceipt] = useState<ReceiptResponse | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || !id) return;
    getReceipt(token, id).then(setReceipt).catch(() => setReceipt(null));
  }, [token, id]);

  const print = async () => {
    if (!receipt) return;
    setBusy(true);
    try {
      await Print.printAsync({ html: receiptHtml(receipt.text) });
    } finally {
      setBusy(false);
    }
  };

  const sharePdf = async () => {
    if (!receipt) return;
    setBusy(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: receiptHtml(receipt.text) });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri);
    } finally {
      setBusy(false);
    }
  };

  const printThermal = async () => {
    if (!receipt) return;
    setBusy(true);
    try {
      await printReceiptText(receipt.text);
      Alert.alert('OK', 'Enviado para a impressora');
    } catch (e: any) {
      Alert.alert('Impressão', e?.message ?? 'Falha na impressão');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, padding: 16 }}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.surface, borderRadius: 12, padding: 16 }}
      >
        {receipt ? (
          <Text
            style={{
              color: theme.text,
              fontFamily: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }),
              fontSize: 13,
            }}
          >
            {receipt.text}
          </Text>
        ) : (
          <ActivityIndicator color={theme.primary} />
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
        <Btn label="Imprimir térmica" onPress={printThermal} disabled={busy || !receipt} theme={theme} primary />
        <Btn label="Imprimir / PDF" onPress={print} disabled={busy || !receipt} theme={theme} />
        <Btn label="Partilhar PDF" onPress={sharePdf} disabled={busy || !receipt} theme={theme} />
      </View>
      <Btn label="Configurar impressora" onPress={() => router.push('/printer')} theme={theme} ghost />
      <Btn label="Fechar" onPress={() => router.back()} theme={theme} ghost />
    </View>
  );
}

function Btn({
  label,
  onPress,
  disabled,
  theme,
  primary,
  ghost,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  theme: ReturnType<typeof useTheme>['theme'];
  primary?: boolean;
  ghost?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        flex: ghost ? undefined : 1,
        marginTop: ghost ? 12 : 0,
        backgroundColor: ghost ? 'transparent' : primary ? theme.primary : theme.surfaceAlt,
        borderRadius: 12,
        padding: 14,
        alignItems: 'center',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: primary ? theme.primaryText : theme.text, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}
