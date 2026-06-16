import React from 'react';
import { Redirect } from 'expo-router';
import { Permission } from '@noteme/shared';
import { useAuth } from '@/auth';

/** Entry route: bounce to login or the user's home screen. */
export default function Index() {
  const { ready, user, has } = useAuth();
  if (!ready) return null;
  if (!user) return <Redirect href="/login" />;
  if (has(Permission.POS_USE)) return <Redirect href="/canvas" />;
  if (has(Permission.KDS_USE)) return <Redirect href="/kds" />;
  if (has(Permission.ADMIN_ANALYTICS) || has(Permission.ADMIN_SETTINGS) || has(Permission.ADMIN_USERS))
    return <Redirect href="/admin" />;
  return <Redirect href="/login" />;
}
