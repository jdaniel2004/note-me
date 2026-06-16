import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import { getAdminSettings, updateAdminSettings, type AdminSettings } from '@/data';

export default function AdminSettingsScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [s, setS] = useState<AdminSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    getAdminSettings(token).then(setS).catch(() => setS(null));
  }, [token]);

  const set = <K extends keyof AdminSettings>(k: K, v: AdminSettings[K]) =>
    setS((prev) => (prev ? { ...prev, [k]: v } : prev));

  const save = async () => {
    if (!token || !s) return;
    setSaving(true);
    try {
      const saved = await updateAdminSettings(token, s);
      setS(saved);
      Alert.alert('OK', 'Definições guardadas');
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha ao guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!s ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
          <Field theme={theme} label="Nome" value={s.name} onChange={(v) => set('name', v)} />
          <Field theme={theme} label="Localização" value={s.location} onChange={(v) => set('location', v)} />
          <Field theme={theme} label="NIF" value={s.nif} onChange={(v) => set('nif', v)} />
          <Field
            theme={theme}
            label="IVA por omissão (0–1)"
            value={String(s.ivaDefault)}
            keyboard="decimal-pad"
            onChange={(v) => set('ivaDefault', Number(v) || 0)}
          />
          <Field theme={theme} label="Moeda" value={s.currency} onChange={(v) => set('currency', v)} />
          <Field theme={theme} label="Locale" value={s.locale} onChange={(v) => set('locale', v)} />

          <Toggle theme={theme} label="Cancelar no POS" value={s.cancelEnabledPos} onChange={(v) => set('cancelEnabledPos', v)} />
          <Toggle theme={theme} label="Cancelar no KDS" value={s.cancelEnabledKds} onChange={(v) => set('cancelEnabledKds', v)} />
          <Toggle theme={theme} label="Motivo obrigatório ao cancelar" value={s.cancelReasonRequired} onChange={(v) => set('cancelReasonRequired', v)} />

          <Field
            theme={theme}
            label="KDS aviso (segundos)"
            value={String(s.kdsWarnSeconds)}
            keyboard="number-pad"
            onChange={(v) => set('kdsWarnSeconds', Number(v) || 0)}
          />
          <Field
            theme={theme}
            label="KDS alerta (segundos)"
            value={String(s.kdsDangerSeconds)}
            keyboard="number-pad"
            onChange={(v) => set('kdsDangerSeconds', Number(v) || 0)}
          />

          <Button label="Guardar" fullWidth loading={saving} onPress={save} />
        </ScrollView>
      )}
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
}: {
  theme: Theme;
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'default' | 'number-pad' | 'decimal-pad';
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard ?? 'default'}
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.surface,
          color: theme.text,
          borderWidth: 1,
          borderColor: theme.border,
          borderRadius: 10,
          padding: 12,
        }}
      />
    </View>
  );
}

function Toggle({
  theme,
  label,
  value,
  onChange,
}: {
  theme: Theme;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: theme.text }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}
