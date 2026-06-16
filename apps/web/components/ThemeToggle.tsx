'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const current = (document.documentElement.dataset.theme as 'light' | 'dark') ?? 'light';
    setTheme(current);
  }, []);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('noteme-theme', next);
    } catch {
      /* ignore */
    }
    setTheme(next);
  };

  return (
    <button className="btn secondary" onClick={toggle} aria-label="Alternar tema">
      {theme === 'dark' ? '☀ Claro' : '☾ Escuro'}
    </button>
  );
}
