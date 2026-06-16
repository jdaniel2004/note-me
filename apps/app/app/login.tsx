import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/auth';
import { ApiError, API_URL } from '@/api';

export default function Login() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const { login } = useAuth();
  const [email, setEmail] = useState('waiter@demo.pt');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setError(t('login.error'));
      } else if (e instanceof ApiError) {
        setError(e.message);
      } else {
        // Network/CORS failure — backend unreachable.
        setError(`Sem ligação ao servidor (${API_URL})`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 24 }}
    >
      <Text style={{ fontSize: 40, fontWeight: '800', color: theme.text, textAlign: 'center', marginBottom: 32 }}>
        {t('login.title')}
      </Text>

      <View style={{ gap: 12 }}>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder={t('login.email')}
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          style={{
            backgroundColor: theme.surface,
            color: theme.text,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 12,
            padding: 14,
            fontSize: 16,
          }}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder={t('login.password')}
          placeholderTextColor={theme.textMuted}
          secureTextEntry
          style={{
            backgroundColor: theme.surface,
            color: theme.text,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 12,
            padding: 14,
            fontSize: 16,
          }}
        />

        {error ? <Text style={{ color: theme.danger }}>{error}</Text> : null}

        <Pressable
          onPress={onSubmit}
          disabled={busy}
          style={{
            backgroundColor: theme.primary,
            borderRadius: 12,
            padding: 16,
            alignItems: 'center',
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? (
            <ActivityIndicator color={theme.primaryText} />
          ) : (
            <Text style={{ color: theme.primaryText, fontWeight: '700', fontSize: 16 }}>
              {t('login.submit')}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
