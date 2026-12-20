# Odamlar bilan sinov (yopiq pilot) rejasi

## 1. Bosqichlar
1. **Staging (1-3 kun):** o'zingiz + 2-3 ishonchli odam, 1 ta telefon haydovchi, 1 ta yuk jo'natuvchi. Maqsad: butun yo'lni (buyurtma → qabul → yetkazish kodi → yakun) real telefonlarda, real GPS bilan bosib o'tish.
2. **Yopiq pilot (2 hafta, Namangan):** 5-10 tasdiqlangan haydovchi (Labo/Gazel avval), 10-20 yuk jo'natuvchi. Tanishlar, bozor/do'kon egalari, mebel ustaxonalari.
3. **Kengaytirish:** faqat pilot metrikalari yaxshi bo'lsa va quyidagi "pilotdan oldin" ro'yxati yopilgach.

## 2. Ilovani odamlarga tarqatish
- **Android (eng oson):** `cd mobile && npm i -g eas-cli && eas login && eas init`, keyin
  `eas build -p android --profile preview` → tayyor **APK havolasi**; uni Telegram orqali yuborasiz, odamlar o'rnatadi.
  Android xaritasi uchun Google Maps API kalit kerak: `app.json` → `REPLACE_WITH_GOOGLE_MAPS_ANDROID_KEY`.
- **iPhone:** TestFlight (Apple Developer akkaunti, yiliga ~$99). `eas build -p ios --profile production` va `eas submit -p ios`. Sinovchilarni e-pochta bilan taklif qilasiz. Bundle ID: `uz.example.cargo` ni o'zingiznikiga almashtiring (iOS va Android ikkalasida).
- `mobile/eas.json` dagi `EXPO_PUBLIC_API_HOST` = sizning API domeningiz.
- Sertifikat pinning: avval pinsiz sinang; keyin ikkita SPKI pin olib `EXPO_PUBLIC_SPKI_PINS` ga qo'ying (Caddy sertifikati yangilanganda pin buzilmasligi uchun zaxira pin shart).

## 3. Haydovchilarni tasdiqlash (pilotda qo'lda)
Hujjat yuklash hali yo'q, shuning uchun haydovchi bilan yuzma-yuz uchrashing: guvohnoma, texnik pasport, mashina va davlat raqamini ko'ring → `/admin` sahifasida "Tasdiqlash". Faqat shundan keyin u buyurtma ola oladi.

## 4. Sinov stsenariylari (har bir release oldidan)
- [ ] Ro'yxatdan o'tish (SMS keladi / bypass kodi), 4 ta tilga o'tish, so'm formati to'g'ri
- [ ] Haydovchi: anketa → "kutilmoqda" → admin tasdiqlaydi → "Yangilash" → onlayn
- [ ] Yuk jo'natuvchi: ikki nuqta → yuk/mashina tanlash → narx → buyurtma
- [ ] Haydovchida buyurtma paydo bo'ladi (WebSocket yoki 12 soniyada polling), qabul qilish
- [ ] Ikkita haydovchi bir buyurtmani bir vaqtda qabul qiladi → faqat bittasi oladi
- [ ] Yuk jo'natuvchi xaritada haydovchini jonli ko'radi
- [ ] Noto'g'ri yetkazish kodi rad etiladi, to'g'risi qabul qilinadi, "Yuk qabul qilindi" → yakun
- [ ] Internet uzilib qaytganda ilova o'zi tiklanadi (ikkala rol)
- [ ] Bekor qilish: yuk jo'natuvchi (olishdan oldin), haydovchi "voz kechish" → buyurtma qayta qidiruvga tushadi
- [ ] Namangandan tashqari nuqta tanlansa tushunarli xato chiqadi
- [ ] Past tezlikdagi 3G da ilova ishlaydi

## 5. Pilotda qo'lda boshqariladigan narsalar
- **To'lov:** ilovada to'lov yo'q; haydovchiga naqd yoki o'tkazma. Komissiyani haftalik qo'lda hisoblang (`trips.fare_uzs`, `commission_bps`).
- **Qo'llab-quvvatlash:** Telegram guruh yoki telefon raqam. Har bir shikoyatni yozib boring.
- **Navigatsiya:** haydovchi "Xaritada ochish" orqali Google Maps'ga o'tadi. Joylashuv faqat ilova ochiq va ekran yoniq paytda uzatiladi (ilova onlayn paytda ekranni o'chirmaydi).

## 6. Pilotdan oldin hal qilinadigan masalalar
- **Huquqiy:** foydalanish shartlari va maxfiylik siyosati (App Store/Google Play talab qiladi), joylashuv va ma'lumot yig'ishga rozilik, haydovchi bilan oddiy shartnoma (mas'uliyat, yuk shikastlanishi, sug'urta). Yurist bilan.
- **Ma'lumotlar:** serverni O'zbekistonda joylashtirish talabini aniqlashtiring.
- **Tariflar:** `db/seed.sql` dagi narxlar namunaviy. Raqobatchilar va haydovchilar bilan gaplashib to'g'rilang (`tariffs` jadvali, kod o'zgarmaydi).
- **Pilot tugagach:** `OTP_BYPASS_PHONES` ni bo'shating, parollarni almashtiring.

## 7. Nimani kuzatish
```sql
-- bajarilgan / bekor qilingan reyslar, o'rtacha topilish vaqti
SELECT status, count(*), round(avg(extract(epoch FROM matched_at - created_at))) AS sec_to_match
FROM trips WHERE created_at > now() - interval '7 days' GROUP BY status;
```
Loglar: `docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f api`. Server tushib qolsa: `curl https://api.../readyz`.

## 8. Orqaga qaytish
Yangi versiya muammo qilsa: oldingi zip/commit'ni qayta oching va `up -d --build`. Baza sxemasi o'zgarganda avval `scripts/backup.sh`.
