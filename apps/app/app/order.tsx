import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatCents, type CreateOrderDto } from '@noteme/shared';
import { useTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/auth';
import { ApiError } from '@/api';
import { Header } from '@/Header';
import { Button } from '@/ui/Button';
import { useTableReadyNotifications } from '@/notifications';
import { cachedGet } from '@/offline/cache';
import { enqueueOrder } from '@/offline/outbox';
import {
  getCategories,
  getCounterTable,
  getProducts,
  sendOrder,
  type Category,
  type Product,
} from '@/data';

interface CartLine {
  key: string;
  productId: string;
  quantity: number;
  modifierIds: string[];
  notes?: string;
}

const lineKey = (productId: string, modifierIds: string[], notes?: string) =>
  `${productId}|${[...modifierIds].sort().join(',')}|${notes ?? ''}`;

export default function OrderScreen() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const { token } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ tableId?: string; label?: string }>();

  const [table, setTable] = useState<{ id: string; label: string } | null>(
    params.tableId ? { id: String(params.tableId), label: String(params.label ?? 'Mesa') } : null,
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [customizing, setCustomizing] = useState<Product | null>(null);

  useTableReadyNotifications(token);

  useEffect(() => {
    if (table || !token) return;
    getCounterTable(token)
      .then((c) => setTable({ id: c.id, label: c.label }))
      .catch(() => Alert.alert('Erro', 'Não foi possível abrir o balcão'));
  }, [token, table]);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [c, p] = await Promise.all([
        cachedGet('categories', () => getCategories(token)),
        cachedGet('products', () => getProducts(token)),
      ]);
      setCategories(c);
      setProducts(p);
      setCategoryId((prev) => prev ?? c[0]?.id ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const productById = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return products.filter((p) => p.name.toLowerCase().includes(q));
    return products.filter((p) => !categoryId || p.categoryId === categoryId);
  }, [products, categoryId, query]);

  const lineUnitCents = (line: CartLine): number => {
    const p = productById.get(line.productId);
    if (!p) return 0;
    const mods = p.modifiers
      .filter((m) => line.modifierIds.includes(m.id))
      .reduce((s, m) => s + m.priceDeltaCents, 0);
    return p.priceCents + mods;
  };

  const cartTotal = useMemo(
    () => lines.reduce((s, l) => s + lineUnitCents(l) * l.quantity, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, productById],
  );
  const cartCount = lines.reduce((a, l) => a + l.quantity, 0);

  const qtyOfProduct = (productId: string) =>
    lines.filter((l) => l.productId === productId).reduce((a, l) => a + l.quantity, 0);

  const addLine = (p: Product, modifierIds: string[], quantity: number, notes?: string) => {
    if (p.makeable !== null && qtyOfProduct(p.id) + quantity > p.makeable) {
      Alert.alert(t('pos.outOfStock'), p.name);
      return false;
    }
    const key = lineKey(p.id, modifierIds, notes);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + quantity } : l));
      }
      return [...prev, { key, productId: p.id, quantity, modifierIds, notes }];
    });
    return true;
  };

  const changeQty = (key: string, delta: number) =>
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );

  const onPressProduct = (p: Product) => {
    // Products with modifiers open the customizer; otherwise quick-add 1.
    if (p.modifiers.length > 0) setCustomizing(p);
    else addLine(p, [], 1);
  };

  const send = async () => {
    if (!token || !table || cartCount === 0) return;
    setSending(true);
    const dto: CreateOrderDto = {
      tableId: table.id,
      items: lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        modifierIds: l.modifierIds,
        notes: l.notes,
      })),
    };
    try {
      await sendOrder(token, dto);
      setLines([]);
      Alert.alert('OK', t('pos.send'));
      await load();
    } catch (e) {
      if (e instanceof ApiError) {
        Alert.alert(t('pos.outOfStock'), e.message);
      } else {
        await enqueueOrder(dto);
        setLines([]);
        Alert.alert(t('pos.offlineQueued.title'), t('pos.offlineQueued.body'));
      }
    } finally {
      setSending(false);
    }
  };

  if (loading || !table) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Header title={t('pos.order')} />
        <ActivityIndicator color={theme.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title={`${t('pos.order')} · ${table.label}`} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 150 }}>
        {/* Search */}
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('pos.search')}
          placeholderTextColor={theme.textMuted}
          style={{
            backgroundColor: theme.surface,
            color: theme.text,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 12,
            padding: 12,
          }}
        />

        {!query.trim() ? (
          <Section theme={theme} label={t('pos.categories')}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.map((c) => (
                <Chip key={c.id} theme={theme} label={c.name} active={c.id === categoryId} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          </Section>
        ) : null}

        <Section theme={theme} label={t('pos.products')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {visible.map((p) => {
              const soldOut = p.makeable !== null && p.makeable <= 0;
              const inCart = qtyOfProduct(p.id);
              return (
                <Pressable
                  key={p.id}
                  disabled={soldOut}
                  onPress={() => onPressProduct(p)}
                  style={{
                    width: 150,
                    backgroundColor: theme.surface,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.border,
                    padding: 12,
                    opacity: soldOut ? 0.4 : 1,
                  }}
                >
                  <View style={{ height: 60, borderRadius: 10, backgroundColor: theme.surfaceAlt, marginBottom: 8 }} />
                  <Text numberOfLines={1} style={{ color: theme.text, fontWeight: '700' }}>{p.name}</Text>
                  <Text style={{ color: theme.textMuted }}>{formatCents(p.priceCents)}</Text>
                  {p.makeable !== null ? (
                    <Text style={{ color: soldOut ? theme.danger : theme.success, fontSize: 12 }}>
                      {p.makeable} {t('pos.available')}
                    </Text>
                  ) : null}
                  {inCart ? <Text style={{ color: theme.primary, fontWeight: '800', marginTop: 4 }}>× {inCart}</Text> : null}
                </Pressable>
              );
            })}
            {visible.length === 0 ? <Text style={{ color: theme.textMuted }}>—</Text> : null}
          </View>
        </Section>

        <Section theme={theme} label={`${t('pos.order')} (${cartCount})`}>
          {cartCount === 0 ? (
            <Text style={{ color: theme.textMuted }}>{t('pos.empty')}</Text>
          ) : (
            lines.map((l) => {
              const p = productById.get(l.productId);
              if (!p) return null;
              const modNames = p.modifiers.filter((m) => l.modifierIds.includes(m.id)).map((m) => m.name);
              return (
                <View key={l.key} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.text, flex: 1 }}>{p.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 10 }}>
                      <Pressable onPress={() => changeQty(l.key, -1)} style={stepBtn(theme)}>
                        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>−</Text>
                      </Pressable>
                      <Text style={{ color: theme.text, minWidth: 18, textAlign: 'center' }}>{l.quantity}</Text>
                      <Pressable onPress={() => changeQty(l.key, 1)} style={stepBtn(theme)}>
                        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>+</Text>
                      </Pressable>
                    </View>
                    <Text style={{ color: theme.text, width: 80, textAlign: 'right' }}>
                      {formatCents(lineUnitCents(l) * l.quantity)}
                    </Text>
                  </View>
                  {modNames.length > 0 || l.notes ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {modNames.join(', ')}
                      {modNames.length && l.notes ? ' · ' : ''}
                      {l.notes ? `“${l.notes}”` : ''}
                    </Text>
                  ) : null}
                </View>
              );
            })
          )}
        </Section>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>{formatCents(cartTotal)}</Text>
        <Button label={t('pos.check')} variant="secondary" onPress={() => router.push({ pathname: '/check/[tableId]', params: { tableId: table.id } })} />
        <Button label={t('pos.send')} loading={sending} disabled={cartCount === 0} onPress={send} style={{ flex: 1 }} />
      </View>

      {customizing ? (
        <CustomizeModal
          product={customizing}
          theme={theme}
          onClose={() => setCustomizing(null)}
          onAdd={(mods, qty, note) => {
            const ok = addLine(customizing, mods, qty, note || undefined);
            if (ok) setCustomizing(null);
          }}
        />
      ) : null}
    </View>
  );
}

type Theme = ReturnType<typeof useTheme>['theme'];
const stepBtn = (theme: Theme) => ({
  width: 32,
  height: 32,
  borderRadius: 8,
  backgroundColor: theme.surfaceAlt,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
});

function CustomizeModal({
  product,
  theme,
  onClose,
  onAdd,
}: {
  product: Product;
  theme: Theme;
  onClose: () => void;
  onAdd: (modifierIds: string[], quantity: number, note: string) => void;
}) {
  const [mods, setMods] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);

  const toggle = (id: string) =>
    setMods((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
        <Pressable
          onPress={() => {}}
          style={{ backgroundColor: theme.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, gap: 14 }}
        >
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 18 }}>{product.name}</Text>

          {product.modifiers.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' }}>Modificadores</Text>
              {product.modifiers.map((m) => {
                const on = mods.includes(m.id);
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => toggle(m.id)}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: on ? theme.primary : theme.border, backgroundColor: on ? theme.surfaceAlt : theme.surface }}
                  >
                    <Text style={{ color: theme.text }}>{on ? '☑' : '☐'} {m.name}</Text>
                    {m.priceDeltaCents ? <Text style={{ color: theme.textMuted }}>+{formatCents(m.priceDeltaCents)}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Nota (ex. sem cebola)"
            placeholderTextColor={theme.textMuted}
            style={{ backgroundColor: theme.surfaceAlt, color: theme.text, borderRadius: 10, padding: 12 }}
          />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ color: theme.textMuted }}>Quantidade</Text>
            <Pressable onPress={() => setQty((q) => Math.max(1, q - 1))} style={stepBtn(theme)}>
              <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>−</Text>
            </Pressable>
            <Text style={{ color: theme.text, fontSize: 16, minWidth: 22, textAlign: 'center' }}>{qty}</Text>
            <Pressable onPress={() => setQty((q) => q + 1)} style={stepBtn(theme)}>
              <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800' }}>+</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancelar" variant="ghost" onPress={onClose} />
            <Button label="Adicionar" onPress={() => onAdd(mods, qty, note.trim())} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Section({ theme, label, children }: { theme: Theme; label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.textMuted, fontWeight: '700', textTransform: 'uppercase', fontSize: 12 }}>{label}</Text>
      {children}
    </View>
  );
}

function Chip({ theme, label, active, onPress }: { theme: Theme; label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: active ? theme.primary : theme.surface, borderWidth: 1, borderColor: active ? theme.primary : theme.border }}
    >
      <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
