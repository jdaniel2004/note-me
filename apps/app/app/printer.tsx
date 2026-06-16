import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme';
import { Header } from '@/Header';
import { Button } from '@/ui/Button';
import {
  getPrinterConfig,
  printReceiptText,
  savePrinterConfig,
  thermalSupported,
  type PrinterConfig,
} from '@/printing/printer';

const SAMPLE = [
  '        NOTEME — TESTE',
  '--------------------------------',
  'Impressora configurada com',
  'sucesso!',
  '',
  'Acentos: ção á é õ — € 1,23',
  '--------------------------------',
].join('\n');

export default function PrinterScreen() {
  const { theme } = useTheme();
  const [cfg, setCfg] = useState<PrinterConfig>({ mode: 'off', host: '', port: 9100 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPrinterConfig().then(setCfg);
  }, []);

  const save = async () => {
    await savePrinterConfig(cfg);
    Alert.alert('OK', 'Configuração guardada');
  };

  const test = async () => {
    setBusy(true);
    try {
      await savePrinterConfig(cfg);
      await printReceiptText(SAMPLE);
      Alert.alert('OK', 'Enviado para a impressora');
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha na impressão');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Configurar impressora" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        {!thermalSupported ? (
          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.warning, padding: 14 }}>
            <Text style={{ color: theme.warning }}>
              A impressão térmica só funciona num build de desenvolvimento (não no Expo Go nem na
              web). Pode configurar aqui na mesma; o teste só imprimirá nesse build.
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text }}>Impressora de rede (ESC/POS)</Text>
          <Switch
            value={cfg.mode === 'network'}
            onValueChange={(v) => setCfg((c) => ({ ...c, mode: v ? 'network' : 'off' }))}
          />
        </View>

        <Field theme={theme} label="IP da impressora" value={cfg.host} onChange={(v) => setCfg((c) => ({ ...c, host: v }))} keyboard="numbers-and-punctuation" placeholder="ex. 192.168.1.50" />
        <Field theme={theme} label="Porta" value={String(cfg.port)} onChange={(v) => setCfg((c) => ({ ...c, port: Number(v) || 9100 }))} keyboard="number-pad" />

        <Button label="Guardar" fullWidth onPress={save} />
        <Button label="Teste de impressão" variant="secondary" fullWidth loading={busy} onPress={test} />

        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          Impressoras térmicas de rede usam normalmente a porta 9100. Bluetooth requer uma
          biblioteca adicional (a adicionar).
        </Text>
      </ScrollView>
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function Field({
  theme,
  label,
  value,
  onChange,
  keyboard,
  placeholder,
}: {
  theme: Theme;
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'default' | 'number-pad' | 'numbers-and-punctuation';
  placeholder?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        keyboardType={keyboard ?? 'default'}
        style={{ backgroundColor: theme.surface, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12 }}
      />
    </View>
  );
}
