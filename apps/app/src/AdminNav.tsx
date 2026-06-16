import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useTheme } from './theme';

const tabs = [
  { path: '/admin', label: 'Painel' },
  { path: '/admin/products', label: 'Produtos' },
  { path: '/admin/categories', label: 'Categorias' },
  { path: '/admin/ingredients', label: 'Ingredientes' },
  { path: '/admin/modifiers', label: 'Modificadores' },
  { path: '/admin/payment-methods', label: 'Métodos pag.' },
  { path: '/admin/settings', label: 'Definições' },
  { path: '/admin/users', label: 'Utilizadores' },
] as const;

export function AdminNav() {
  const { theme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        padding: 12,
        backgroundColor: theme.surface,
        borderBottomWidth: 1,
        borderBottomColor: theme.border,
      }}
    >
      {tabs.map((tb) => {
        const active = pathname === tb.path;
        return (
          <Pressable
            key={tb.path}
            onPress={() => router.replace(tb.path)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: active ? theme.primary : theme.surfaceAlt,
            }}
          >
            <Text style={{ color: active ? theme.primaryText : theme.text, fontWeight: '600' }}>
              {tb.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
