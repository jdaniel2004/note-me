import { Stack } from 'expo-router';
import { View } from 'react-native';
import { useTheme } from '@/theme';
import { Header } from '@/Header';
import { AdminNav } from '@/AdminNav';

export default function AdminLayout() {
  const { theme } = useTheme();
  // Header + nav are rendered once here so they persist (and don't reflow) as
  // you move between backoffice pages.
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Header title="Backoffice" />
      <AdminNav />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }} />
    </View>
  );
}
