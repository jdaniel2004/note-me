'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { API_BASE, TOKEN_COOKIE, apiSend } from '@/lib/api';

export interface LoginState {
  error?: string;
}

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');

  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });
  if (!res.ok) return { error: 'Credenciais inválidas' };

  const data = (await res.json()) as { token: string; user: { permissions: string[] } };
  if (!data.user.permissions.some((p) => p.startsWith('admin.'))) {
    return { error: 'Esta conta não tem acesso ao backoffice' };
  }
  (await cookies()).set(TOKEN_COOKIE, data.token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 12,
  });
  redirect('/dashboard');
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(TOKEN_COOKIE);
  redirect('/login');
}

export async function updateSettingsAction(formData: FormData): Promise<void> {
  const num = (k: string) => {
    const v = formData.get(k);
    return v === null || v === '' ? undefined : Number(v);
  };
  const bool = (k: string) => formData.get(k) === 'on';

  await apiSend('/admin/settings', 'PUT', {
    name: String(formData.get('name') ?? '') || undefined,
    location: String(formData.get('location') ?? ''),
    nif: String(formData.get('nif') ?? ''),
    ivaDefault: num('ivaDefault'),
    currency: String(formData.get('currency') ?? '') || undefined,
    locale: String(formData.get('locale') ?? '') || undefined,
    cancelEnabledPos: bool('cancelEnabledPos'),
    cancelEnabledKds: bool('cancelEnabledKds'),
    cancelReasonRequired: bool('cancelReasonRequired'),
    kdsWarnSeconds: num('kdsWarnSeconds'),
    kdsDangerSeconds: num('kdsDangerSeconds'),
  });
  revalidatePath('/settings');
}

export async function createUserAction(formData: FormData): Promise<void> {
  await apiSend('/admin/users', 'POST', {
    email: String(formData.get('email') ?? ''),
    name: String(formData.get('name') ?? ''),
    password: String(formData.get('password') ?? ''),
    roleId: String(formData.get('roleId') ?? '') || undefined,
  });
  revalidatePath('/users');
}

export async function setUserActiveAction(formData: FormData): Promise<void> {
  await apiSend(`/admin/users/${String(formData.get('userId'))}`, 'PATCH', {
    active: formData.get('active') === 'true',
  });
  revalidatePath('/users');
}

export async function startCheckoutAction(): Promise<void> {
  let url: string | null = null;
  try {
    const res = await apiSend<{ url: string | null }>('/billing/checkout', 'POST');
    url = res.url;
  } catch {
    redirect('/billing?error=checkout');
  }
  if (url) redirect(url);
  redirect('/billing?error=nourl');
}
