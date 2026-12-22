import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Btn, Chip, Field, H, Muted, Screen } from '../../src/components/ui';
import { requestOtp } from '../../src/api/client';
import { t } from '../../src/i18n';
import { useSession } from '../../src/state/session';

export default function Phone() {
  const router = useRouter(); const { me } = useSession();
  const [phone, setPhone] = useState('+998'); const [role, setRole] = useState<'shipper' | 'driver'>('shipper'); const [busy, setBusy] = useState(false);
  const go = async () => {
    const p = phone.replace(/[\s-]/g, '');
    if (!/^\+998\d{9}$/.test(p)) return Alert.alert('+998XXXXXXXXX');
    setBusy(true);
    try { await requestOtp(p); router.push({ pathname: '/(auth)/otp', params: { phone: p, role } }); }
    catch { Alert.alert(t('error')); } finally { setBusy(false); }
  };
  return (
    <Screen logout={!!me}>
      <View style={{ padding: 16 }}>
        {me?.role === 'admin' ? <Muted>{t('needAdmin')}</Muted> : null}
        <H>{t('phone')}</H>
        <Field value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoFocus maxLength={17} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 }}>
          <Chip label={t('asShipper')} on={role === 'shipper'} onPress={() => setRole('shipper')} />
          <Chip label={t('asDriver')} on={role === 'driver'} onPress={() => setRole('driver')} />
        </View>
        <Btn title={t('sendCode')} onPress={go} busy={busy} />
      </View>
    </Screen>
  );
}
