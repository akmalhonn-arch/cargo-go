import * as SecureStore from 'expo-secure-store';
// Keychain (iOS) / Keystore (Android). Never AsyncStorage for tokens.
const opt = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const saveTokens = (a: string, r: string) => Promise.all([SecureStore.setItemAsync('at', a, opt), SecureStore.setItemAsync('rt', r, opt)]);
export const loadTokens = async () => ({ at: await SecureStore.getItemAsync('at'), rt: await SecureStore.getItemAsync('rt') });
export const clearTokens = () => Promise.all([SecureStore.deleteItemAsync('at'), SecureStore.deleteItemAsync('rt')]);
