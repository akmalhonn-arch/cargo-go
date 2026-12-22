import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Switch, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { api, ApiError, post } from '../../src/api/client';
import { Btn, C, Card, Chip, Field, H, Muted, Screen } from '../../src/components/ui';
import { formatUZS } from '../../src/lib/format';
import { pick, t } from '../../src/i18n';
import { socket } from '../../src/realtime/socket';
import { useSession } from '../../src/state/session';

function Onboard({ onDone }: { onDone: () => void }) {
  const [trucks, setTrucks] = useState<any[]>([]); const [truck, setTruck] = useState(''); const [plate, setPlate] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api('/catalog').then((c) => setTrucks(c.truckTypes)).catch(() => {}); }, []);
  const go = async () => { setBusy(true); try { await post('/driver/onboard', { truckTypeId: truck, plate }); onDone(); } catch { Alert.alert(t('error')); } finally { setBusy(false); } };
  return (
    <View style={{ padding: 16 }}>
      <H>{t('truck')}</H>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{trucks.map((x) => <Chip key={x.id} label={pick(x.name)} on={x.id === truck} onPress={() => setTruck(x.id)} />)}</View>
      <H>{t('plate')}</H><Field value={plate} onChangeText={setPlate} autoCapitalize="characters" maxLength={12} placeholder="01 A 123 BC" />
      <Btn title={t('submit')} onPress={go} disabled={!truck || plate.length < 5} busy={busy} />
    </View>
  );
}

function Work() {
  const router = useRouter();
  const [online, setOnline] = useState(false); const [offers, setOffers] = useState<any[]>([]); const [active, setActive] = useState<any>(null);
  const here = useRef<{ lat: number; lng: number } | null>(null);
  const watcher = useRef<Location.LocationSubscription | null>(null);
  useKeepAwake(online ? 'shift' : 'idle-off');   // pilot: foreground tracking, so keep the screen on while online

  const poll = useCallback(async () => {
    try {
      const { trips } = await api('/trips'); setActive(trips.find((x: any) => ['matched', 'en_route_pickup', 'loading', 'in_transit'].includes(x.status)) ?? null);
      if (here.current) { const n = await api(`/trips/nearby?lat=${here.current.lat}&lng=${here.current.lng}&radiusKm=15`); setOffers(n.trips); }
    } catch {}
  }, []);

  const goOnline = async (on: boolean) => {
    if (!on) { watcher.current?.remove(); watcher.current = null; socket.send('shift.set', { online: false }); setOnline(false); setOffers([]); return; }
    const p = await Location.requestForegroundPermissionsAsync(); if (!p.granted) return Alert.alert('Location');
    socket.send('shift.set', { online: true }); setOnline(true);
    watcher.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 10 }, (l) => {
      here.current = { lat: l.coords.latitude, lng: l.coords.longitude };
      socket.send('driver.location', { lat: l.coords.latitude, lng: l.coords.longitude, heading: l.coords.heading ?? undefined, speed: l.coords.speed ?? undefined });
    });
  };

  useEffect(() => {
    poll(); const iv = setInterval(poll, 12000);
    const a = socket.on('dispatch.offer', () => poll());
    const b = socket.on('_open', () => { if (online) socket.send('shift.set', { online: true }); poll(); });   // resume shift after reconnect
    const c = socket.on('error', (d) => d?.code === 'driver_not_eligible' && Alert.alert(d.code));
    return () => { clearInterval(iv); a(); b(); c(); watcher.current?.remove(); };
  }, [online, poll]);

  const accept = async (id: string) => {
    try { await post(`/trips/${id}/accept`); router.push(`/(driver)/trip/${id}` as any); }
    catch (e) { Alert.alert(e instanceof ApiError ? e.code : t('error')); poll(); }
  };
  return (
    <View style={{ flex: 1, padding: 14 }}>
      <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>{t('online')}</Text><Switch value={online} onValueChange={goOnline} /></View></Card>
      {active && <Btn title={`${t('active')}: ${t('status.' + active.status)}`} onPress={() => router.push(`/(driver)/trip/${active.id}` as any)} />}
      <H>{t('offers')}</H>
      <FlatList data={active ? [] : offers} keyExtractor={(x) => x.id} ListEmptyComponent={<Muted>{t('noOffers')}</Muted>} renderItem={({ item }) => (
        <Card>
          <Text style={{ fontSize: 20, fontWeight: '800', color: C.text }}>{formatUZS(item.fare_uzs)}</Text>
          <Muted>🟢 {item.pickup_address}</Muted><Muted>🔴 {item.dropoff_address}</Muted><Muted>{item.distance_km} {t('km')}</Muted>
          <Btn title={t('accept')} onPress={() => accept(item.id)} />
        </Card>)} />
    </View>
  );
}

export default function Driver() {
  const { me, refreshMe } = useSession(); const d = me?.driver;
  return (
    <Screen>
      {!d?.onboarded ? <Onboard onDone={refreshMe} />
        : d.verification === 'approved' ? <Work />
        : <View style={{ padding: 16 }}><Muted>{d.verification === 'rejected' ? t('rejected') : t('pending')}</Muted><Btn title={t('refresh')} onPress={refreshMe} /></View>}
    </Screen>
  );
}
