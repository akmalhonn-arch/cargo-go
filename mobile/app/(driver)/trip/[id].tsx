import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError, post } from '../../../src/api/client';
import { Btn, C, Card, Field, Muted, Screen } from '../../../src/components/ui';
import { formatUZS } from '../../../src/lib/format';
import { t } from '../../../src/i18n';
import { socket } from '../../../src/realtime/socket';

const NEXT: Record<string, string> = { matched: 'en_route_pickup', en_route_pickup: 'loading', loading: 'in_transit', in_transit: 'delivered' };
export default function DriverTrip() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const [trip, setTrip] = useState<any>(null); const [otp, setOtp] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/trips/${id}`).then(setTrip).catch(() => {}), [id]);
  useEffect(() => { load(); const a = socket.on('trip.updated', (d) => d.tripId === id && load()); return a; }, [id, load]);
  if (!trip) return <Screen><Muted>…</Muted></Screen>;

  const next = NEXT[trip.status];
  const toPickup = ['matched', 'en_route_pickup', 'loading'].includes(trip.status);
  const dest = toPickup ? { lat: trip.pickup_lat, lng: trip.pickup_lng } : { lat: trip.dropoff_lat, lng: trip.dropoff_lng };
  const run = async (fn: () => Promise<any>) => { setBusy(true); try { setTrip(await fn()); } catch (e) { Alert.alert(e instanceof ApiError ? e.code : t('error')); } finally { setBusy(false); } };
  const advance = () => run(() => post(`/trips/${id}/status`, next === 'delivered' ? { to: next, otp } : { to: next }));
  const finished = ['delivered', 'completed', 'cancelled'].includes(trip.status);
  return (
    <Screen>
      <View style={{ padding: 14 }}>
        <Card>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.text }}>{t('status.' + trip.status)}</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.primary, marginVertical: 4 }}>{formatUZS(trip.fare_uzs)}</Text>
          <Muted>🟢 {trip.pickup_address}</Muted><Muted>🔴 {trip.dropoff_address}</Muted>
        </Card>
        {!finished && <Btn kind="ghost" title={t('navigate')} onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}`)} />}
        {next === 'delivered' && <Field value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={4} placeholder="••••" />}
        {next && <Btn title={t('next.' + trip.status)} onPress={advance} busy={busy} disabled={next === 'delivered' && otp.length !== 4} />}
        {trip.status === 'matched' && <Btn kind="danger" title={t('release')} onPress={() => run(() => post(`/trips/${id}/release`)).then(() => router.replace('/(driver)' as any))} />}
        {(finished || trip.status === 'requested') && <Btn kind="ghost" title={t('back')} onPress={() => router.replace('/(driver)' as any)} />}
      </View>
    </Screen>
  );
}
