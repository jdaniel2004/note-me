'use client';

import { useActionState } from 'react';
import { loginAction, type LoginState } from '@/app/actions';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div className="card" style={{ width: 380 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <strong style={{ fontSize: 26 }}>NoteMe</strong>
          <ThemeToggle />
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Backoffice — inicie sessão
        </p>
        <form action={action}>
          <div className="field">
            <label className="label" htmlFor="email">
              Email
            </label>
            <input className="input" id="email" name="email" type="email" defaultValue="owner@demo.pt" />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">
              Palavra-passe
            </label>
            <input className="input" id="password" name="password" type="password" defaultValue="password123" />
          </div>
          {state.error ? (
            <p style={{ color: 'var(--danger)', fontSize: 14 }}>{state.error}</p>
          ) : null}
          <button className="btn" type="submit" disabled={pending} style={{ width: '100%', marginTop: 8 }}>
            {pending ? 'A entrar…' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
