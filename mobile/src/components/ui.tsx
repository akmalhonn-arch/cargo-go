import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOCALES } from '../i18n';
import { t } from '../i18n';
import { useSession } from '../state/session';

export const C = { primary: '#1456d8', bg: '#f4f6fa', card: '#fff', text: '#121826', muted: '#667085', danger: '#c62828', ok: '#1b8a3d' };

export const Btn = ({ title, onPress, kind = 'primary', disabled, busy }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean }) => (
  <Pressable onPress={onPress} disabled={disabled || busy} style={[s.btn, kind === 'ghost' && s.ghost, kind === 'danger' && { backgroundColor: C.danger }, (disabled || busy) && { opacity: 0.5 }]}>
    {busy ? <ActivityIndicator color="#fff" /> : <Text style={[s.btnTxt, kind === 'ghost' && { color: C.primary }]}>{title}</Text>}
  </Pressable>
);
export const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: C.primary, borderColor: C.primary }]}><Text style={{ color: on ? '#fff' : C.text }}>{label}</Text></Pressable>
);
export const Field = (p: TextInputProps) => <TextInput placeholderTextColor={C.muted} {...p} style={[s.input, p.style]} />;
export const Card = ({ children }: { children: React.ReactNode }) => <View style={s.card}>{children}</View>;
export const H = ({ children }: { children: React.ReactNode }) => <Text style={s.h}>{children}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={{ color: C.muted, marginVertical: 4 }}>{children}</Text>;

export function Screen({ children, title, logout = true }: { children: React.ReactNode; title?: string; logout?: boolean }) {
  const ins = useSafeAreaInsets(); const { locale, changeLocale, signOut } = useSession();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: ins.top }}>
      <View style={s.bar}>
        <Text style={s.title}>{title ?? 'Cargo'}</Text>
        <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1 }}>
          {LOCALES.map((l) => <Pressable key={l.id} onPress={() => changeLocale(l.id)}><Text style={{ color: l.id === locale ? C.primary : C.muted, fontWeight: l.id === locale ? '700' : '400', fontSize: 12 }}>{l.label}</Text></Pressable>)}
          {logout && <Pressable onPress={signOut}><Text style={{ color: C.danger, fontSize: 12, marginLeft: 6 }}>{t('logout')}</Text></Pressable>}
        </View>
      </View>
      {children}
    </View>
  );
}
const s = StyleSheet.create({
  btn: { backgroundColor: C.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginVertical: 4 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.primary },
  btnTxt: { color: '#fff', fontWeight: '600', fontSize: 16 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: '#cfd6e4', backgroundColor: '#fff', marginRight: 6, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#cfd6e4', padding: 12, fontSize: 16, marginVertical: 4, color: C.text },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginVertical: 6 },
  h: { fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 4, color: C.text },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  title: { fontSize: 20, fontWeight: '800', color: C.primary },
});
