import React, { createContext, useContext, useMemo, useState } from 'react';

type Lang = 'pt' | 'en';

const dict = {
  pt: {
    'login.title': 'NoteMe',
    'login.email': 'Email',
    'login.password': 'Palavra-passe',
    'login.submit': 'Entrar',
    'login.error': 'Credenciais inválidas',
    'pos.rooms': 'Salas',
    'pos.tables': 'Mesas',
    'pos.categories': 'Categorias',
    'pos.products': 'Produtos',
    'pos.search': 'Procurar produto…',
    'pos.order': 'Pedido',
    'pos.check': 'Conta',
    'pos.send': 'Enviar para cozinha',
    'pos.empty': 'Sem itens',
    'pos.outOfStock': 'Sem stock',
    'pos.available': 'disp.',
    'pos.offlineQueued.title': 'Guardado offline',
    'pos.offlineQueued.body': 'Sem ligação. O pedido será enviado automaticamente.',
    'offline.badge': 'Offline',
    'offline.pending': 'por enviar',
    'kds.title': 'Cozinha',
    'kds.empty': 'Sem pedidos',
    'kds.done': 'Pronto',
    'kds.cancel': 'Cancelar',
    'kds.cancelReason': 'Motivo do cancelamento',
    'common.logout': 'Sair',
    'common.table': 'Mesa',
    'common.confirm': 'Confirmar',
    'common.cancel': 'Cancelar',
    'common.theme': 'Tema',
  },
  en: {
    'login.title': 'NoteMe',
    'login.email': 'Email',
    'login.password': 'Password',
    'login.submit': 'Sign in',
    'login.error': 'Invalid credentials',
    'pos.rooms': 'Rooms',
    'pos.tables': 'Tables',
    'pos.categories': 'Categories',
    'pos.products': 'Products',
    'pos.search': 'Search product…',
    'pos.order': 'Order',
    'pos.check': 'Check',
    'pos.send': 'Send to kitchen',
    'pos.empty': 'No items',
    'pos.outOfStock': 'Out of stock',
    'pos.available': 'avail.',
    'pos.offlineQueued.title': 'Saved offline',
    'pos.offlineQueued.body': 'No connection. The order will be sent automatically.',
    'offline.badge': 'Offline',
    'offline.pending': 'pending',
    'kds.title': 'Kitchen',
    'kds.empty': 'No orders',
    'kds.done': 'Done',
    'kds.cancel': 'Cancel',
    'kds.cancelReason': 'Cancellation reason',
    'common.logout': 'Log out',
    'common.table': 'Table',
    'common.confirm': 'Confirm',
    'common.cancel': 'Cancel',
    'common.theme': 'Theme',
  },
} as const;

type Key = keyof (typeof dict)['pt'];

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>('pt');
  const value = useMemo<I18nContextValue>(
    () => ({ lang, setLang, t: (key) => dict[lang][key] ?? key }),
    [lang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
