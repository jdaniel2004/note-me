import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Permission } from '@noteme/shared';
import { useTheme } from './theme';
import { useI18n } from './i18n';
import { useAuth } from './auth';
import { useOnline } from './offline/net';
import { useOutbox } from './offline/outbox';

export function Header({ title }: { title: string }) {
  const { theme, override, setOverride } = useTheme();
  const { t, lang, setLang } = useI18n();
  const { user, logout, has } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const online = useOnline();
  const { pending } = useOutbox();

  const cycleTheme = () =>
    setOverride(override === 'system' ? 'light' : override === 'light' ? 'dark' : 'system');

  const isAdmin =
    has(Permission.ADMIN_ANALYTICS) ||
    has(Permission.ADMIN_SETTINGS) ||
    has(Permission.ADMIN_USERS);

  // Top-level surfaces this user can access.
  const surfaces: { key: string; label: string; href: Href; active: boolean }[] = [];
  if (has(Permission.POS_USE)) {
    surfaces.push({
      key: 'pos',
      label: 'POS',
      href: '/canvas',
      active:
        ['/canvas', '/order'].includes(pathname) ||
        pathname.startsWith('/check') ||
        pathname.startsWith('/order'),
    });
  }
  if (has(Permission.KDS_USE)) {
    surfaces.push({ key: 'kds', label: 'Cozinha', href: '/kds', active: pathname === '/kds' });
  }
  if (isAdmin) {
    surfaces.push({
      key: 'admin',
      label: 'Backoffice',
      href: '/admin',
      active: pathname.startsWith('/admin'),
    });
  }

  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: 10,
        paddingHorizontal: 16,
        backgroundColor: theme.surface,
        borderBottomWidth: 1,
        borderBottomColor: theme.border,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexShrink: 1, paddingRight: 8 }}>
          <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>
            {title}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {user ? (
              <Text numberOfLines={1} style={{ fontSize: 12, color: theme.textMuted }}>
                {user.name} · {user.role}
              </Text>
            ) : null}
            {!online ? (
              <Text style={{ fontSize: 11, color: theme.warning, fontWeight: '700' }}>● {t('offline.badge')}</Text>
            ) : null}
            {pending > 0 ? (
              <Text style={{ fontSize: 11, color: theme.primary, fontWeight: '700' }}>
                {pending} {t('offline.pending')}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={lang.toUpperCase()} onPress={() => setLang(lang === 'pt' ? 'en' : 'pt')} />
          <Chip label={override === 'system' ? 'A' : override === 'light' ? '☀' : '☾'} onPress={cycleTheme} />
          <Chip label={t('common.logout')} onPress={logout} danger />
        </View>
      </View>

      {/* Surface switcher — only when the user can reach more than one surface. */}
      {surfaces.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {surfaces.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => router.navigate(s.href)}
              style={{
                flex: 1,
                paddingVertical: 9,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: s.active ? theme.primary : theme.surfaceAlt,
              }}
            >
              <Text style={{ color: s.active ? theme.primaryText : theme.text, fontWeight: '700' }}>
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Chip({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: danger ? theme.danger : theme.surfaceAlt,
      }}
    >
      <Text style={{ color: danger ? theme.primaryText : theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
