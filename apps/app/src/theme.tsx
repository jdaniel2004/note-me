import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

export interface Theme {
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  danger: string;
  warning: string;
  success: string;
}

const light: Theme = {
  mode: 'light',
  bg: '#f1f5f9',
  surface: '#ffffff',
  surfaceAlt: '#f8fafc',
  border: '#e2e8f0',
  text: '#0f172a',
  textMuted: '#64748b',
  primary: '#2563eb',
  primaryText: '#ffffff',
  danger: '#dc2626',
  warning: '#d97706',
  success: '#16a34a',
};

const dark: Theme = {
  mode: 'dark',
  bg: '#0f172a',
  surface: '#1e293b',
  surfaceAlt: '#334155',
  border: '#334155',
  text: '#f1f5f9',
  textMuted: '#94a3b8',
  primary: '#3b82f6',
  primaryText: '#ffffff',
  danger: '#ef4444',
  warning: '#f59e0b',
  success: '#22c55e',
};

type Override = 'system' | 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  override: Override;
  setOverride: (o: Override) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [override, setOverride] = useState<Override>('system');
  const mode = override === 'system' ? (system ?? 'light') : override;
  const theme = mode === 'dark' ? dark : light;
  const value = useMemo(() => ({ theme, override, setOverride }), [theme, override]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
