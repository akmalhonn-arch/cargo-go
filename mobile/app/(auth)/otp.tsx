import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Field, H, Muted, Screen } from '../../src/components/ui';
import { ApiError, verifyOtp } from '../../src/api/client';
import { t } from '../../src/i18n';
import { useSession } from '../../src/state/session';

export default function Otp() {
  const { phone, role } = useLocalSearchParams<{ phone: string; role: 'shipper' | 'driver' }>();
  const router = useRouter(); const { signIn } = useSession();
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { const r = await verifyOtp(phone!, code.trim(), role!); await signIn(r.accessToken, r.refreshToken); }
    catch (e) { Alert.alert(e instanceof ApiError && e.status === 401 ? t('badCode') : t('error')); } finally { setBusy(false); }
  };
  return (
    <Screen logout={false}>
      <View style={{ padding: 16 }}>
        <H>{t('code')}</H><Muted>{phone}</Muted>
        <Field value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoFocus textContentType="oneTimeCode" />
        <Btn title={t('enter')} onPress={go} busy={busy} disabled={code.length !== 6} />
        <Btn title={t('back')} kind="ghost" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
