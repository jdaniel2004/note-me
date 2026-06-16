import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  createPaymentMethod,
  deletePaymentMethod,
  getPaymentMethodsAdmin,
  updatePaymentMethod,
  type AdminPaymentMethod,
} from '@/data';

type Kind = 'CASH' | 'CARD' | 'OTHER';
const KINDS: { key: Kind; label: string }[] = [
  { key: 'CASH', label: 'Dinheiro' },
  { key: 'CARD', label: 'Cartão' },
  { key: 'OTHER', label: 'Outro' },
];

export default function PaymentMethodsScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [items, setItems] = useState<AdminPaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('CARD');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setItems(await getPaymentMethodsAdmin(token));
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
      await createPaymentMethod(token, { name: name.trim(), kind });
      setName('');
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const setActive = async (m: AdminPaymentMethod, active: boolean) => {
    if (!token) return;
    try {
      await updatePaymentMethod(token, m.id, { name: m.name, kind: m.kind, active });
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const del = (m: AdminPaymentMethod) => {
    Alert.alert('Eliminar', `Eliminar "${m.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          if (!token) return;
          try {
            await deletePaymentMethod(token, m.id);
            await load();
          } catch (e: any) {
            Alert.alert('Erro', e?.message ?? 'Já usado — desative em vez de eliminar');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
          {items.map((m) => (
            <View
              key={m.id}
              style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: m.active ? 1 : 0.5 }}
            >
              <View>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{m.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {KINDS.find((k) => k.key === m.kind)?.label ?? m.kind}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Switch value={m.active} onValueChange={(v) => setActive(m, v)} />
                <Button label="Eliminar" variant="danger" size="sm" onPress={() => del(m)} />
              </View>
            </View>
          ))}

          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>Novo método</Text>
            <TextInput
              placeholder="Nome (ex. MB Way)"
              placeholderTextColor={theme.textMuted}
              value={name}
              onChangeText={setName}
              style={{ backgroundColor: theme.surfaceAlt, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 10 }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {KINDS.map((k) => (
                <Pressable
                  key={k.key}
                  onPress={() => setKind(k.key)}
                  style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: kind === k.key ? theme.primary : theme.surfaceAlt }}
                >
                  <Text style={{ color: kind === k.key ? theme.primaryText : theme.text, fontWeight: '600' }}>{k.label}</Text>
                </Pressable>
              ))}
            </View>
            <Button label="Adicionar" onPress={add} disabled={!name.trim()} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}
