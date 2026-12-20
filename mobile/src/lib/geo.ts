import * as Location from 'expo-location';
export type Pt = { latitude: number; longitude: number };
export async function addressOf(p: Pt): Promise<string> {
  try {
    const [a] = await Location.reverseGeocodeAsync(p);
    const s = [a?.street, a?.name, a?.district ?? a?.city].filter(Boolean).join(', ');
    if (s) return s;
  } catch {}
  return `${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`;
}
