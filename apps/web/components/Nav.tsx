'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/dashboard', label: 'Painel' },
  { href: '/settings', label: 'Definições' },
  { href: '/users', label: 'Utilizadores' },
  { href: '/billing', label: 'Faturação' },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
      {links.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            style={{
              padding: '8px 14px',
              borderRadius: 999,
              fontWeight: 600,
              background: active ? 'var(--primary)' : 'transparent',
              color: active ? 'var(--primary-text)' : 'var(--text)',
            }}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
