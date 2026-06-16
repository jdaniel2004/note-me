import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

/** Reactive online/offline state (NetInfo; uses navigator.onLine on web). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    NetInfo.fetch().then((state) =>
      setOnline(state.isConnected !== false && state.isInternetReachable !== false),
    );
    return () => unsub();
  }, []);
  return online;
}

/** One-shot connectivity check. */
export async function isOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected !== false && state.isInternetReachable !== false;
}
