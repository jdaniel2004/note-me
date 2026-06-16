import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  addConversion,
  adjustStock,
  createIngredient,
  deleteIngredient,
  getIngredientsAdmin,
  removeConversion,
  type AdminIngredient,
} from '@/data';

export default function IngredientsScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [items, setItems] = useState<AdminIngredient[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [baseUnit, setBaseUnit] = useState('g');
  const [stock, setStock] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setItems(await getIngredientsAdmin(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!token || !name.trim() || !baseUnit.trim()) return;
    try {
      await createIngredient(token, { name: name.trim(), baseUnit: baseUnit.trim(), stockQty: Number(stock) || 0 });
      setName('');
      setStock('');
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
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
          <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>
              Novo ingrediente
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input theme={theme} placeholder="Nome" value={name} onChange={setName} style={{ flex: 2 }} />
              <Input theme={theme} placeholder="Unidade" value={baseUnit} onChange={setBaseUnit} style={{ flex: 1 }} />
              <Input theme={theme} placeholder="Stock" value={stock} onChange={setStock} keyboard="decimal-pad" style={{ flex: 1 }} />
            </View>
            <Button label="Adicionar ingrediente" onPress={create} disabled={!name.trim()} />
          </View>

          {items.map((ing) => (
            <IngredientCard key={ing.id} ing={ing} token={token!} theme={theme} onChange={load} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function IngredientCard({
  ing,
  token,
  theme,
  onChange,
}: {
  ing: AdminIngredient;
  token: string;
  theme: Theme;
  onChange: () => Promise<void>;
}) {
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState(ing.baseUnit);
  const [convName, setConvName] = useState('');
  const [convFactor, setConvFactor] = useState('');

  const units = [ing.baseUnit, ...ing.conversions.map((c) => c.unitName)];

  const apply = async () => {
    const q = Number(qty);
    if (!q) return;
    try {
      await adjustStock(token, ing.id, { quantity: q, unitName: unit === ing.baseUnit ? undefined : unit });
      setQty('');
      await onChange();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const addConv = async () => {
    if (!convName.trim() || !Number(convFactor)) return;
    try {
      await addConversion(token, ing.id, { unitName: convName.trim(), factor: Number(convFactor) });
      setConvName('');
      setConvFactor('');
      await onChange();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };

  const del = () => {
    Alert.alert('Eliminar', `Eliminar "${ing.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteIngredient(token, ing.id);
            await onChange();
          } catch (e: any) {
            Alert.alert('Erro', e?.message ?? 'Falha');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{ing.name}</Text>
        <Text style={{ color: theme.textMuted }}>
          {ing.stockQty} {ing.baseUnit}
        </Text>
      </View>

      {/* Conversions */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {ing.conversions.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => removeConversion(token, ing.id, c.id).then(onChange)}
            style={{ backgroundColor: theme.surfaceAlt, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}
          >
            <Text style={{ color: theme.text, fontSize: 12 }}>
              1 {c.unitName} = {c.factor} {ing.baseUnit} ✕
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input theme={theme} placeholder="unidade" value={convName} onChange={setConvName} style={{ flex: 1 }} />
        <Input theme={theme} placeholder="fator" value={convFactor} onChange={setConvFactor} keyboard="decimal-pad" style={{ flex: 1 }} />
        <Button label="+conv." size="sm" variant="secondary" onPress={addConv} />
      </View>

      {/* Adjust stock */}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Input theme={theme} placeholder="± qtd" value={qty} onChange={setQty} keyboard="numbers-and-punctuation" style={{ flex: 1 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ maxWidth: 160 }}>
          {units.map((u) => (
            <Pressable
              key={u}
              onPress={() => setUnit(u)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: unit === u ? theme.primary : theme.surfaceAlt,
              }}
            >
              <Text style={{ color: unit === u ? theme.primaryText : theme.text, fontSize: 12 }}>{u}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Button label="Aplicar" size="sm" onPress={apply} />
      </View>

      <Button label="Eliminar ingrediente" variant="danger" size="sm" onPress={del} />
    </View>
  );
}

function Input({
  theme,
  placeholder,
  value,
  onChange,
  keyboard,
  style,
}: {
  theme: Theme;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'default' | 'decimal-pad' | 'numbers-and-punctuation';
  style?: object;
}) {
  return (
    <TextInput
      placeholder={placeholder}
      placeholderTextColor={theme.textMuted}
      value={value}
      onChangeText={onChange}
      keyboardType={keyboard ?? 'default'}
      style={[
        {
          backgroundColor: theme.surfaceAlt,
          color: theme.text,
          borderWidth: 1,
          borderColor: theme.border,
          borderRadius: 10,
          padding: 10,
        },
        style,
      ]}
    />
  );
}
