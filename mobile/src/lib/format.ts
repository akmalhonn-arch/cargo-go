import { t } from '../i18n';
/** 1250000 -> "1 250 000 so‘m" (manual: Hermes Intl support for uz is patchy). */
export const formatUZS = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')}\u00A0${t('sum')}`;
