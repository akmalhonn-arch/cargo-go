import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { api, ApiError, newKey, post } from '../../src/api/client';
import { Btn, C, Card, Chip, Field, H, Muted, Screen } from '../../src/components/ui';
import { FALLBACK_CENTER } from '../../src/config';
import { addressOf, Pt } from '../../src/lib/geo';
import { formatUZS } from '../../src/lib/format';
import { pick, t } from '../../src/i18n';

type Step = 'pickup' | 'dropoff' | 'details';
export default function Booking() {
  const router = useRouter(); const map = useRef<MapView>(null);
  const [cat, setCat] = useState<any>(null);
  const [center, setCenter] = useState<Pt>(FALLBACK_CENTER);
  const [step, setStep] = useState<Step>('pickup');
  const [pickup, setPickup] = useState<(Pt & { address: string }) | null>(null);
  const [dropoff, setDropoff] = useState<(Pt & { address: string }) | null>(null);
  const [cargoId, setCargoId] = useState<string>(''); const [truckId, setTruckId] = useState<string>(''); const [weight, setWeight] = useState('');
  const [quote, setQuote] = useState<any>(null); const [busy, setBusy] = useState(false); const [active, setActive] = useState<any>(null);
  const key = useRef(newKey());

  useEffect(() => { (async () => {
    const c = await api('/catalog'); setCat(c);
    map.current?.animateToRegion({ latitude: c.region.lat, longitude: c.region.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 });
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.granted) { const l = await Location.getCurrentPositionAsync({}); map.current?.animateToRegion({ latitude: l.coords.latitude, longitude: l.coords.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 }); }
    } catch {}
    const { trips } = await api('/trips'); setActive(trips.find((x: any) => !['completed', 'cancelled'].includes(x.status)) ?? null);
  })().catch(() => {}); }, []);

  const cargo = cat?.cargoTypes.find((c: any) => c.id === cargoId);
  const trucks = (cat?.truckTypes ?? []).filter((x: any) => (!cargo || x.compatible_cargo.includes(cargo.code)) && (!weight || +weight <= x.max_weight_kg));
  const body = () => ({ pickup, dropoff, truckTypeId: truckId, cargoTypeId: cargoId, weightKg: parseInt(weight, 10) });
  const ready = !!(pickup && dropoff && cargoId && truckId && parseInt(weight, 10) > 0);
  useEffect(() => { setQuote(null); }, [cargoId, truckId, weight, pickup, dropoff]);

  const confirmPoint = async () => {
    setBusy(true); const p = { ...center, address: await addressOf(center) }; setBusy(false);
    if (step === 'pickup') { setPickup(p); setStep('dropoff'); } else { setDropoff(p); setStep('details'); }
  };
  const getQuote = async () => { setBusy(true); try { setQuote(await post('/trips/quote', body())); } catch (e) { Alert.alert(e instanceof ApiError ? e.code : t('error')); } finally { setBusy(false); } };
  const order = async () => {
    setBusy(true);
    try { const trip = await post('/trips', body(), key.current); key.current = newKey(); router.replace(`/(shipper)/trip/${trip.id}` as any); }
    catch (e) { Alert.alert(e instanceof ApiError ? e.code : t('error')); } finally { setBusy(false); }
  };

  return (
    <Screen>
      <View style={{ flex: step === 'details' ? 0.35 : 1 }}>
        <MapView ref={map} style={{ flex: 1 }} showsUserLocation initialRegion={{ ...FALLBACK_CENTER, latitudeDelta: 0.08, longitudeDelta: 0.08 }} onRegionChangeComplete={(r: Region) => setCenter({ latitude: r.latitude, longitude: r.longitude })}>
          {pickup && <Marker coordinate={pickup} pinColor="green" />}
          {dropoff && <Marker coordinate={dropoff} pinColor="red" />}
        </MapView>
        {step !== 'details' && <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 34, marginBottom: 34 }}>📍</Text></View>}
      </View>
      {step !== 'details' ? (
        <View style={{ padding: 14 }}>
          {active && <Btn kind="ghost" title={`${t('active')}: ${t('status.' + active.status)}`} onPress={() => router.push(`/(shipper)/trip/${active.id}` as any)} />}
          <Muted>{t('moveMap')}</Muted>
          <Btn title={step === 'pickup' ? t('setPickup') : t('setDropoff')} onPress={confirmPoint} busy={busy} />
        </View>
      ) : (
        <ScrollView style={{ flex: 0.65 }} contentContainerStyle={{ padding: 14 }}>
          <Card><Muted>🟢 {pickup?.address}</Muted><Muted>🔴 {dropoff?.address}</Muted><Btn kind="ghost" title={t('back')} onPress={() => { setStep('pickup'); setPickup(null); setDropoff(null); }} /></Card>
          <H>{t('cargo')}</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cat?.cargoTypes.map((c: any) => <Chip key={c.id} label={pick(c.name)} on={c.id === cargoId} onPress={() => { setCargoId(c.id); setTruckId(''); }} />)}</View>
          <H>{t('weight')}</H>
          <Field value={weight} onChangeText={(v) => { setWeight(v.replace(/\D/g, '')); setTruckId(''); }} keyboardType="number-pad" />
          <H>{t('truck')}</H>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{trucks.map((x: any) => <Chip key={x.id} label={`${pick(x.name)} · ${x.max_weight_kg} kg`} on={x.id === truckId} onPress={() => setTruckId(x.id)} />)}</View>
          {quote ? (
            <Card>
              <Text style={{ fontSize: 26, fontWeight: '800', color: C.text }}>{formatUZS(quote.fareUzs)}</Text>
              <Muted>{quote.distanceKm} {t('km')} · ~{quote.etaMin} {t('min')}</Muted>
              <Btn title={t('order')} onPress={order} busy={busy} />
            </Card>
          ) : <Btn title={t('getQuote')} onPress={getQuote} disabled={!ready} busy={busy} />}
        </ScrollView>
      )}
    </Screen>
  );
}
