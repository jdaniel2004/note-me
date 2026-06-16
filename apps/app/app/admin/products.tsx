import React, { useCallback, useEffect, useState } from 'react';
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
import { formatCents } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';
import { Button } from '@/ui/Button';
import {
  archiveProduct,
  createProduct,
  getCategoriesAdmin,
  getIngredientsAdmin,
  getModifiers,
  getProductsAdmin,
  updateProduct,
  type AdminCategory,
  type AdminIngredient,
  type AdminModifier,
  type AdminProduct,
} from '@/data';

interface Draft {
  id?: string;
  name: string;
  categoryId: string | null;
  type: 'STOCKED' | 'COMPOSED';
  priceEuros: string;
  ivaPct: string;
  active: boolean;
  stockQty: string;
  recipe: { ingredientId: string; quantity: string }[];
  modifierIds: string[];
}

function toDraft(p: AdminProduct): Draft {
  return {
    id: p.id,
    name: p.name,
    categoryId: p.categoryId,
    type: p.type,
    priceEuros: (p.priceCents / 100).toFixed(2),
    ivaPct: String(Math.round(p.ivaRate * 100)),
    active: p.active,
    stockQty: String(p.stockQty),
    recipe: p.recipeItems.map((r) => ({ ingredientId: r.ingredientId, quantity: String(r.quantity) })),
    modifierIds: p.productModifiers.map((pm) => pm.modifierId),
  };
}

const emptyDraft = (): Draft => ({
  name: '',
  categoryId: null,
  type: 'STOCKED',
  priceEuros: '',
  ivaPct: '23',
  active: true,
  stockQty: '0',
  recipe: [],
  modifierIds: [],
});

export default function ProductsScreen() {
  const { theme } = useTheme();
  const { token } = useAuth();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [ingredients, setIngredients] = useState<AdminIngredient[]>([]);
  const [modifiers, setModifiers] = useState<AdminModifier[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [p, c, i, m] = await Promise.all([
        getProductsAdmin(token),
        getCategoriesAdmin(token),
        getIngredientsAdmin(token),
        getModifiers(token),
      ]);
      setProducts(p);
      setCategories(c);
      setIngredients(i);
      setModifiers(m);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (draft) {
    return (
      <ProductEditor
        draft={draft}
        setDraft={setDraft}
        categories={categories}
        ingredients={ingredients}
        modifiers={modifiers}
        theme={theme}
        token={token!}
        onDone={async () => {
          setDraft(null);
          await load();
        }}
        onCancel={() => setDraft(null)}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {loading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 30 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
          <Button label="+ Novo produto" onPress={() => setDraft(emptyDraft())} />
          {products.map((p) => (
            <View
              key={p.id}
              style={{
                backgroundColor: theme.surface,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 14,
                opacity: p.active ? 1 : 0.5,
                gap: 10,
              }}
            >
              <Pressable onPress={() => setDraft(toDraft(p))}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{p.name}</Text>
                  <Text style={{ color: theme.text }}>{formatCents(p.priceCents)}</Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {p.category?.name ?? 'Sem categoria'} · {p.type === 'COMPOSED' ? 'Composto' : 'Stock'}
                  {p.active ? '' : ' · inativo'} · toque para editar
                </Text>
              </Pressable>
              {p.type === 'STOCKED' && p.stockTracked ? (
                <StockRow product={p} token={token!} theme={theme} onSaved={load} />
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function StockRow({
  product,
  token,
  theme,
  onSaved,
}: {
  product: AdminProduct;
  token: string;
  theme: Theme;
  onSaved: () => Promise<void>;
}) {
  const [val, setVal] = useState(String(product.stockQty));
  useEffect(() => setVal(String(product.stockQty)), [product.stockQty]);

  const save = async (n: number) => {
    setVal(String(n));
    try {
      await updateProduct(token, product.id, { stockQty: n });
      await onSaved();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha');
    }
  };
  const bump = (d: number) => save(Math.max(0, (Number(val) || 0) + d));

  const sq = {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: theme.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderTopWidth: 1,
        borderTopColor: theme.border,
        paddingTop: 10,
      }}
    >
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>Stock</Text>
      <Pressable onPress={() => bump(-1)} style={sq}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>−</Text>
      </Pressable>
      <TextInput
        value={val}
        onChangeText={setVal}
        onEndEditing={(e) => save(Math.max(0, Number(e.nativeEvent.text) || 0))}
        keyboardType="decimal-pad"
        style={{
          minWidth: 56,
          textAlign: 'center',
          backgroundColor: theme.surfaceAlt,
          color: theme.text,
          borderRadius: 8,
          paddingVertical: 8,
        }}
      />
      <Pressable onPress={() => bump(1)} style={sq}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>＋</Text>
      </Pressable>
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];

function ProductEditor({
  draft,
  setDraft,
  categories,
  ingredients,
  modifiers,
  theme,
  token,
  onDone,
  onCancel,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  categories: AdminCategory[];
  ingredients: AdminIngredient[];
  modifiers: AdminModifier[];
  theme: Theme;
  token: string;
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft({ ...draft, [k]: v });

  const save = async () => {
    const priceCents = Math.round((parseFloat(draft.priceEuros) || 0) * 100);
    const ivaRate = (parseFloat(draft.ivaPct) || 0) / 100;
    const body = {
      name: draft.name.trim(),
      categoryId: draft.categoryId,
      type: draft.type,
      priceCents,
      ivaRate,
      active: draft.active,
      stockTracked: draft.type === 'STOCKED',
      stockQty: draft.type === 'STOCKED' ? Number(draft.stockQty) || 0 : 0,
      recipe:
        draft.type === 'COMPOSED'
          ? draft.recipe
              .filter((r) => r.ingredientId && Number(r.quantity) > 0)
              .map((r) => ({ ingredientId: r.ingredientId, quantity: Number(r.quantity) }))
          : undefined,
      modifierIds: draft.modifierIds,
    };
    if (!body.name) {
      Alert.alert('Nome em falta', 'O produto precisa de um nome');
      return;
    }
    setSaving(true);
    try {
      if (draft.id) await updateProduct(token, draft.id, body);
      else await createProduct(token, body);
      await onDone();
    } catch (e: any) {
      Alert.alert('Erro', e?.message ?? 'Falha ao guardar');
    } finally {
      setSaving(false);
    }
  };

  const archive = () => {
    if (!draft.id) return;
    Alert.alert('Arquivar produto', `Arquivar "${draft.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Arquivar',
        style: 'destructive',
        onPress: async () => {
          try {
            await archiveProduct(token, draft.id!);
            await onDone();
          } catch (e: any) {
            Alert.alert('Erro', e?.message ?? 'Falha');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>
          {draft.id ? 'Editar produto' : 'Novo produto'}
        </Text>
        <Field theme={theme} label="Nome" value={draft.name} onChange={(v) => set('name', v)} />

        <Text style={label(theme)}>Categoria</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip theme={theme} label="Nenhuma" active={!draft.categoryId} onPress={() => set('categoryId', null)} />
          {categories.map((c) => (
            <Chip key={c.id} theme={theme} label={c.name} active={draft.categoryId === c.id} onPress={() => set('categoryId', c.id)} />
          ))}
        </ScrollView>

        <Text style={label(theme)}>Tipo</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip theme={theme} label="Stock próprio" active={draft.type === 'STOCKED'} onPress={() => set('type', 'STOCKED')} />
          <Chip theme={theme} label="Composto (receita)" active={draft.type === 'COMPOSED'} onPress={() => set('type', 'COMPOSED')} />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field theme={theme} label="Preço (€)" value={draft.priceEuros} onChange={(v) => set('priceEuros', v)} keyboard="decimal-pad" style={{ flex: 1 }} />
          <Field theme={theme} label="IVA (%)" value={draft.ivaPct} onChange={(v) => set('ivaPct', v)} keyboard="decimal-pad" style={{ flex: 1 }} />
        </View>

        {draft.type === 'STOCKED' ? (
          <Field theme={theme} label="Stock" value={draft.stockQty} onChange={(v) => set('stockQty', v)} keyboard="decimal-pad" />
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={label(theme)}>Receita — quantidade por dose</Text>
            {draft.recipe.map((r, idx) => {
              const ing = ingredients.find((i) => i.id === r.ingredientId);
              const setRow = (patch: Partial<{ ingredientId: string; quantity: string }>) => {
                const recipe = [...draft.recipe];
                recipe[idx] = { ...r, ...patch };
                set('recipe', recipe);
              };
              return (
                <View
                  key={idx}
                  style={{ backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1, borderColor: theme.border, padding: 12, gap: 10 }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>
                      {ing?.name ?? 'Escolher ingrediente'}
                    </Text>
                    <Pressable onPress={() => set('recipe', draft.recipe.filter((_, i) => i !== idx))}>
                      <Text style={{ color: theme.danger, fontWeight: '800', paddingHorizontal: 4 }}>✕</Text>
                    </Pressable>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {ingredients.map((i) => (
                      <Chip key={i.id} theme={theme} label={i.name} active={r.ingredientId === i.id} onPress={() => setRow({ ingredientId: i.id })} />
                    ))}
                  </ScrollView>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: theme.textMuted }}>Quantidade</Text>
                    <TextInput
                      value={r.quantity}
                      onChangeText={(v) => setRow({ quantity: v })}
                      placeholder="0"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="decimal-pad"
                      style={{ flex: 1, backgroundColor: theme.surfaceAlt, color: theme.text, borderRadius: 8, padding: 10, textAlign: 'right' }}
                    />
                    <Text style={{ color: theme.text, fontWeight: '700', minWidth: 36 }}>{ing?.baseUnit ?? ''}</Text>
                  </View>
                </View>
              );
            })}
            <Button
              label="+ Ingrediente"
              variant="secondary"
              size="sm"
              onPress={() => set('recipe', [...draft.recipe, { ingredientId: ingredients[0]?.id ?? '', quantity: '' }])}
            />
          </View>
        )}

        {modifiers.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={label(theme)}>Modificadores</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {modifiers.map((m) => {
                const on = draft.modifierIds.includes(m.id);
                return (
                  <Chip
                    key={m.id}
                    theme={theme}
                    label={m.priceDeltaCents ? `${m.name} (+${formatCents(m.priceDeltaCents)})` : m.name}
                    active={on}
                    onPress={() =>
                      set(
                        'modifierIds',
                        on
                          ? draft.modifierIds.filter((x) => x !== m.id)
                          : [...draft.modifierIds, m.id],
                      )
                    }
                  />
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text }}>Ativo</Text>
          <Switch value={draft.active} onValueChange={(v) => set('active', v)} />
        </View>

        <Button label="Guardar" fullWidth loading={saving} onPress={save} />
        {draft.id ? <Button label="Arquivar" variant="danger" fullWidth onPress={archive} /> : null}
        <Button label="Cancelar" variant="ghost" fullWidth onPress={onCancel} />
      </ScrollView>
    </View>
  );
}

const label = (theme: Theme) => ({
  color: theme.textMuted,
  fontSize: 12,
  fontWeight: '700' as const,
  textTransform: 'uppercase' as const,
});

function Field({
  theme,
  label: lbl,
  value,
  onChange,
  keyboard,
  style,
}: {
  theme: Theme;
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboard?: 'default' | 'decimal-pad';
  style?: object;
}) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>{lbl}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard ?? 'default'}
        placeholderTextColor={theme.textMuted}
        style={{ backgroundColor: theme.surface, color: theme.text, borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12 }}
      />
    </View>
  );
}

function Chip({
  theme,
  label: lbl,
  active,
  onPress,
}: {
  theme: Theme;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: active ? theme.primary : theme.surfaceAlt,
      }}
    >
      <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600' }}>{lbl}</Text>
    </Pressable>
  );
}
