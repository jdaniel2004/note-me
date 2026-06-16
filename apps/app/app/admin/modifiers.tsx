import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { formatCents } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  createModifier,
  deleteModifier,
  getModifiers,
  updateModifier,
  type AdminModifier,
} from '@/data';

export default function ModifiersScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [items, setItems] = useState<AdminModifier[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setItems(await getModifiers(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!token || !name.trim()) return;
    try {
      await createModifier(token, { name: name.trim(), priceDeltaCents: Math.round((parseFloat(price) || 0) * 100) });
      setName('');
      setPrice('');
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
          {items.map((m) => (
            <ModifierRow key={m.id} mod={m} token={token!} theme={theme} onChange={load} />
          ))}
          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>Novo modificador</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input theme={theme} placeholder="Nome (ex. Extra queijo)" value={name} onChange={setName} style={{ flex: 2 }} />
              <Input theme={theme} placeholder="€ extra" value={price} onChange={setPrice} keyboard="decimal-pad" style={{ flex: 1 }} />
            </View>
            <Button label="Adicionar" onPress={add} disabled={!name.trim()} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function ModifierRow({
  mod,
  token,
  theme,
  onChange,
}: {
  mod: AdminModifier;
  token: string;
  theme: Theme;
  onChange: () => Promise<void>;
}) {
  const [name, setName] = useState(mod.name);
  const [price, setPrice] = useState((mod.priceDeltaCents / 100).toFixed(2));

  const save = async (active?: boolean) => {
    try {
      await updateModifier(token, mod.id, {
        name: name.trim() || mod.name,
        priceDeltaCents: Math.round((parseFloat(price) || 0) * 100),
        active: active ?? mod.active,
      });
      await onChange();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const del = () => {
    Alert.alert('Eliminar', `Eliminar "${mod.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteModifier(token, mod.id);
            await onChange();
          } catch (e: any) {
            Alert.alert('Erro', e?.message ?? 'Falha');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 8, opacity: mod.active ? 1 : 0.5 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input theme={theme} placeholder="Nome" value={name} onChange={setName} onBlur={() => save()} style={{ flex: 2 }} />
        <Input theme={theme} placeholder="€" value={price} onChange={setPrice} onBlur={() => save()} keyboard="decimal-pad" style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>+{formatCents(mod.priceDeltaCents)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ color: theme.text }}>Ativo</Text>
          <Switch value={mod.active} onValueChange={(v) => save(v)} />
          <Button label="Eliminar" variant="danger" size="sm" onPress={del} />
        </View>
      </View>
    </View>
  );
}

function Input({
  theme,
  placeholder,
  value,
  onChange,
  onBlur,
  keyboard,
  style,
}: {
  theme: Theme;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  keyboard?: 'default' | 'decimal-pad';
  style?: object;
}) {
  return (
    <TextInput
      placeholder={placeholder}
      placeholderTextColor={theme.textMuted}
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      keyboardType={keyboard ?? 'default'}
      style={[{ backgroundColor: theme.surfaceAlt, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10 }, style]}
    />
  );
}
