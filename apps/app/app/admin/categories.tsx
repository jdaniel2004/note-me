import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  createCategory,
  deleteCategory,
  getCategoriesAdmin,
  updateCategory,
  type AdminCategory,
} from '@/data';

export default function CategoriesScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setCats(await getCategoriesAdmin(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!token || !newName.trim()) return;
    setBusy(true);
    try {
      await createCategory(token, newName.trim());
      setNewName('');
      await load();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    } finally {
      setBusy(false);
    }
  };

  const rename = async (id: string, name: string) => {
    if (!token || !name.trim()) return;
    try {
      await updateCategory(token, id, name.trim());
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const remove = (id: string, name: string) => {
    Alert.alert('Eliminar categoria', `Eliminar "${name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          if (!token) return;
          try {
            await deleteCategory(token, id);
            await load();
          } catch (e: any) {
            Alert.alert('Erro', e?.message ?? 'Falha');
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
          {cats.map((c) => (
            <View
              key={c.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                backgroundColor: theme.surface,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 10,
              }}
            >
              <TextInput
                defaultValue={c.name}
                onEndEditing={(e) => rename(c.id, e.nativeEvent.text)}
                style={{ flex: 1, color: theme.text, padding: 8 }}
              />
              <Button label="Eliminar" variant="danger" size="sm" onPress={() => remove(c.id, c.name)} />
            </View>
          ))}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Nova categoria"
              placeholderTextColor={theme.textMuted}
              style={{
                flex: 1,
                backgroundColor: theme.surface,
                color: theme.text,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 12,
                padding: 12,
              }}
            />
            <Button label="Adicionar" onPress={add} loading={busy} disabled={!newName.trim()} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}
