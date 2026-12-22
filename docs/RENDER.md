# Render'da tezkor sinov (staging)

Bu yo'l **faqat sinash uchun**: bir necha daqiqada API, baza va Redis ishga tushadi. Haqiqiy ishga tushirish uchun `docs/DEPLOY.md` (VPS).

## Render bepul tarifi haqida (hozirgi hujjatlar bo'yicha tekshirilgan)
- **Bepul web servis 15 daqiqa trafiksiz qolsa uxlaydi**, keyingi so'rovda uyg'onishi ~1 daqiqa oladi. Ilova birinchi ochilganda "kutib" turadi; uxlab turganda haydovchilarga buyurtma yetib bormaydi.
- **Bepul Postgres 30 kundan keyin tugaydi** (1 GB, zaxira nusxa yo'q). 14 kunlik imkoniyatdan keyin o'chiriladi.
- **Bepul Redis (Key Value)** xotirada ishlaydi; qayta ishga tushsa ma'lumoti yo'qoladi. Bizda unda faqat vaqtinchalik narsalar (OTP, cheklovlar, haydovchi smenasi) turadi, shuning uchun qayta yoqilgach haydovchi "onlayn" tugmasini qayta bosadi.
- Haqiqiy odamlar bilan sinov uchun `render.yaml` dagi `cargo-api` rejasini `starter` ($7/oy atrofida) qiling, shunda uxlamaydi.
- Render Postgres PostGIS ni qo'llab-quvvatlaydi (sxema o'zi `CREATE EXTENSION postgis` qiladi).

## Qadamlar
1. **GitHub'ga yuklang** (private repo yetadi). Zip'ni oching va:
   ```bash
   cd cargo-go && git init && git add . && git commit -m "cargo" 
   git branch -M main && git remote add origin https://github.com/<siz>/cargo-go.git && git push -u origin main
   ```
2. **PII_KEY yarating** (32 bayt base64), saqlab qo'ying:
   ```bash
   openssl rand -base64 32
   # yoki: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
3. Render → **New + → Blueprint** → repo'ni tanlang. Render `render.yaml` ni o'qib 3 ta narsa yaratadi (cargo-db, cargo-redis, cargo-api) va quyidagilarni so'raydi:
   | O'zgaruvchi | Nima yozasiz |
   |---|---|
   | `PII_KEY` | 2-qadamdagi qiymat |
   | `OTP_BYPASS_PHONES` | sinovchi telefonlar vergul bilan, masalan `+998901112233,+998909998877` (**o'zingizniki ham shu yerda bo'lsin**) |
   | `OTP_BYPASS_CODE` | istalgan 6 raqam, masalan `482913` (hamma sinovchilar shu kod bilan kiradi) |
   | `ADMIN_PHONES` | o'zingizning telefoningiz (admin bo'ladi) |
4. **Apply** bosing. Birinchi build 5-10 daqiqa. Tugagach `https://cargo-api-XXXX.onrender.com/readyz` → `{"ok":true}`. Manzilni (`...onrender.com`) yozib oling.
5. **Admin panel:** `https://cargo-api-XXXX.onrender.com/admin` → telefoningiz + `OTP_BYPASS_CODE` bilan kiring.
6. **Mobil ilova:** `mobile/.env` da `EXPO_PUBLIC_API_HOST=cargo-api-XXXX.onrender.com` (https'siz), keyin
   `cd mobile && npm i && npx expo install --fix && npx expo start`. Telefonda Expo Go bilan skanerlang. Android xaritasi Expo Go'da ishlaydi; o'z APK'ingiz uchun `docs/PILOT_PLAN.md`.

## Sinash tartibi (1 kishi ham bo'ladi)
Ikkita telefon yoki bitta telefon + admin panel:
1. A telefonda **Yuk jo'natuvchi** sifatida kiring (bypass raqam + kod).
2. B telefonda **Haydovchi** sifatida kiring → anketa (mashina turi, raqam).
3. Kompyuterda `/admin` → haydovchini **Tasdiqlash**.
4. B telefonda "Yangilash" → "Ishdaman" yoqing (joylashuvga ruxsat bering).
5. A telefonda xaritada ikki nuqta (Namangan ichida) → yuk, mashina → narx → buyurtma.
6. B telefonda buyurtma chiqadi → qabul → bosqichlar → A telefondagi 4 xonali kodni kiriting → A telefonda "Yuk qabul qilindi".

## Muammo bo'lsa
- Servis ishga tushmasa: Render → cargo-api → **Logs**. `PII_KEY must be 32 bytes base64` chiqsa, kalit noto'g'ri formatda.
- Ilova "xatolik" desa va servis uxlayotgan bo'lsa: brauzerda `/readyz` ni oching, 1 daqiqa kuting.
- `sms_unavailable`: raqam `OTP_BYPASS_PHONES` ichida emas (SMS hali ulanmagan).
- Bepul baza muddati tugashidan oldin yangi boshlang yoki VPS'ga o'ting.

## Xavfsizlik
`OTP_BYPASS_CODE` hammaga bir xil kod beradi. Faqat ishonchli sinovchilarga bering, sinov tugagach `OTP_BYPASS_PHONES` ni o'chiring va Eskiz'ni ulang (`SMS_PROVIDER=eskiz`). Haqiqiy foydalanuvchilar ma'lumotini bepul bazada saqlamang.
