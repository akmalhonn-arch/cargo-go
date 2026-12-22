# Ilovani iPhone'da sinash (Expo Go)

Ilova Render'dagi serverga ulanadi (`mobile/.env` ichida manzil yozilgan). Kompyuterda faqat dasturni ishga tushirasiz, ilovaning o'zi telefonda ochiladi.

## 1. Bir martalik tayyorgarlik
1. Kompyuterga **Node.js (LTS)** o'rnating: nodejs.org → yashil «LTS» tugmasi. O'rnatgach kompyuterni qayta yoqing.
2. iPhone'ga **App Store'dan «Expo Go»** ilovasini o'rnating.
3. Yangi zip'ni oching. Ichidagi `mobile` papkasiga kiring. Ichida `package.json`, `app`, `src`, `.env` bo'lishi kerak.

## 2. Ishga tushirish
1. `mobile` papkasining **manzil satriga** (yuqorida, papka nomi turgan joy) `cmd` deb yozib Enter bosing. Qora oyna ochiladi.
2. Birinchi marta:
   ```
   npm install
   ```
   (2-5 daqiqa. Qizil «warn» yozuvlari xavfli emas.)
3. Keyin:
   ```
   npx expo start --tunnel
   ```
   Savol chiqsa (`ngrok`), **Y** bosing. Oynada **QR kod** paydo bo'ladi.
4. iPhone **kamerasi** bilan QR kodni skanerlang → «Expo Go da ochish» ni bosing. Ilova yuklanadi (birinchi marta 1-2 daqiqa).

## 3. Kirishni sinash
Render → cargo-api → Environment → `OTP_BYPASS_PHONES` ichida **ikkita raqam** bo'lishi kerak (masalan o'zingizniki va boshqasi). Kod: `OTP_BYPASS_CODE` dagi 6 raqam.
- **Yuk jo'natuvchi:** raqam 1 → «Yuk jo'natmoqchiman» → Kod yuborish → kod → Kirish. Xarita chiqadi.
- **Haydovchi:** «Chiqish» → raqam 2 → «Haydovchiman» → kod. Mashina turi va raqamini kiriting → «Tasdiqlash kutilmoqda» chiqadi.
- Brauzerda `.../admin` → o'z raqamingiz bilan kiring → haydovchini **Tasdiqlash**. Ilovada «Yangilash» → «Ishdaman» yoqing.

## 4. Muammolar
- **«Project is incompatible with this version of Expo Go»:** Expo Go'ni App Store'dan yangilang va menga yozing.
- **Qizil xato yoki «Network request failed»:** Render serveri uxlab qolgan. Brauzerda `https://cargo-api-mxoo.onrender.com/readyz` ni oching, `{"ok":true}` chiqquncha kuting (1 daqiqagacha), ilovada qayta urining.
- **`npm` topilmadi:** Node.js o'rnatilgach kompyuter qayta yoqilmagan.
- **QR ochilmasa:** buyruq oynasida `r` bosib qayta yuklang yoki Expo Go ichidan «Enter URL manually» ga oynadagi `exp://...` manzilni yozing.
