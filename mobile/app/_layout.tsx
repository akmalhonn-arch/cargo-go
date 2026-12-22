import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../src/state/session';

function Gate() {
  const { me, ready } = useSession(); const seg = useSegments(); const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const g = seg[0];
    const target = !me || me.role === 'admin' ? '(auth)' : me.role === 'driver' ? '(driver)' : '(shipper)';
    if (g !== target) router.replace((target === '(auth)' ? '/(auth)/phone' : `/${target}`) as any);
  }, [ready, me, seg]);
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return <Stack screenOptions={{ headerShown: false }} />;
}
export default function Root() { return <SafeAreaProvider><SessionProvider><Gate /></SessionProvider></SafeAreaProvider>; }
