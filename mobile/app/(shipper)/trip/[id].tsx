import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, post } from '../../../src/api/client';
import { Btn, C, Card, Muted, Screen } from '../../../src/components/ui';
import { formatUZS } from '../../../src/lib/format';
import { t } from '../../../src/i18n';
import { socket } from '../../../src/realtime/socket';

export default function ShipperTrip() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter();
  const [trip, setTrip] = useState<any>(null); const [pos, setPos] = useState<{ latitude: number; longitude: number } | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/trips/${id}`).then(setTrip).catch(() => {}), [id]);
  useEffect(() => {
    load(); const poll = setInterval(load, 10000);          // fallback if the socket drops
    const a = socket.on('trip.updated', (d) => d.tripId === id && load());
    const b = socket.on('trip.driver_location', (d) => d.tripId === id && setPos({ latitude: d.lat, longitude: d.lng }));
    const c = socket.on('_open', load);
    return () => { clearInterval(poll); a(); b(); c(); };
  }, [id, load]);
  const act = async (path: string) => { setBusy(true); try { setTrip(await post(`/trips/${id}/${path}`)); } catch { Alert.alert(t('error')); } finally { setBusy(false); } };
  if (!trip) return <Screen><Muted>…</Muted></Screen>;
  const live = ['matched', 'en_route_pickup', 'loading', 'in_transit'].includes(trip.status);
  return (
    <Screen>
      <MapView style={{ flex: 1 }} initialRegion={{ latitude: trip.pickup_lat, longitude: trip.pickup_lng, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
        <Marker coordinate={{ latitude: trip.pickup_lat, longitude: trip.pickup_lng }} pinColor="green" />
        <Marker coordinate={{ latitude: trip.dropoff_lat, longitude: trip.dropoff_lng }} pinColor="red" />
        {pos && live && <Marker coordinate={pos} title="🚚" pinColor="blue" />}
      </MapView>
      <View style={{ padding: 14 }}>
        <Card>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.text }}>{t('status.' + trip.status)}</Text>
          <Muted>{formatUZS(trip.fare_uzs)} · {trip.distance_km} {t('km')}</Muted>
          {live && trip.deliveryOtp ? <><Muted>{t('deliveryCode')}</Muted><Text style={{ fontSize: 36, fontWeight: '800', letterSpacing: 8, color: C.primary }}>{trip.deliveryOtp}</Text></> : null}
        </Card>
        {['requested', 'matched', 'en_route_pickup'].includes(trip.status) && <Btn kind="danger" title={t('cancel')} onPress={() => act('cancel')} busy={busy} />}
        {trip.status === 'delivered' && <Btn title={t('confirm')} onPress={() => act('confirm')} busy={busy} />}
        <Btn kind="ghost" title={t('back')} onPress={() => router.replace('/(shipper)' as any)} />
      </View>
    </Screen>
  );
}
