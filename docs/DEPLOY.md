# Serverga joylash (VPS + Docker)

> Eslatma: backend jonli PostGIS + Redis bilan sinovdan o'tgan (`npm run e2e`) va production build ishga tushishi tekshirilgan.
> `docker-compose.prod.yml` va Caddy sozlamalarini men Docker'siz muhitda yozdim, ya'ni birinchi marta serveringizda ishga tushadi. Shuning uchun avval kichik "staging" serverda sinab ko'ring.

## 0. Nima kerak
- **Server**: Ubuntu 22.04/24.04, kamida 2 vCPU / 4 GB RAM / 40 GB disk. Shaxsiy ma'lumotlar qonuni sababli O'zbekistondagi data-markaz afzal (yurist bilan tasdiqlang).
- **Domen** (masalan `api.sizningdomen.uz`) va uning DNS sozlamalariga kirish.
- **SMS**: Eskiz.uz akkaunti (shartnoma, jo'natuvchi nomi va SMS shabloni moderatsiyadan o'tishi kerak, bu bir necha kun olishi mumkin). Shu vaqtgacha pilot uchun `OTP_BYPASS_PHONES` ishlating (3-bo'lim).

## 1. Server tayyorlash
```bash
ssh root@SERVER_IP
apt update && apt -y upgrade
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable   # db va redis tashqariga ochilmaydi
```
Domeningizda **A record**: `api.sizningdomen.uz → SERVER_IP` (Caddy HTTPS sertifikatini o'zi oladi).

## 2. Loyihani yuklash
```bash
scp cargo-go.zip root@SERVER_IP:/opt/ && ssh root@SERVER_IP
cd /opt && apt -y install unzip && unzip cargo-go.zip && cd cargo-go
```

## 3. Sozlamalar
```bash
cp .env.prod.example .env.prod && nano .env.prod
```
Sirlarni `.env.prod.example` ichidagi buyruqlar bilan yarating (`openssl rand ...`). Parollarda `@ : /` belgilari bo'lmasin (hex ishlating).
- **`PII_KEY` ni alohida joyga zaxiralang.** Yo'qolsa, telefon raqamlari va davlat raqamlarini tiklab bo'lmaydi.
- `SMS_PROVIDER=eskiz` va Eskiz login/parol. SMS hali tayyor bo'lmasa, pilot uchun: `OTP_BYPASS_PHONES=+9989XXXXXXXX,...` (10 tagacha ishonchli sinovchi) va `OTP_BYPASS_CODE=6 xonali kod`. Bu telefonlar SMS'siz kirishadi. Pilot tugagach bo'shatib qo'ying. Production rejimda `SMS_PROVIDER=console` ishlamaydi.

## 4. Ishga tushirish
```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
docker compose --env-file .env.prod -f docker-compose.prod.yml ps        # hammasi "healthy/running"
curl https://api.sizningdomen.uz/readyz                                  # {"ok":true}
```
Baza sxemasi va Namangan ma'lumotlari faqat **birinchi** ishga tushishda avtomatik yuklanadi.

## 5. Admin yaratish
1. Brauzerda `https://api.sizningdomen.uz/admin` oching, o'z telefoningiz bilan kirishga urinib ko'ring (kod keladi, shu bilan akkaunt yaratiladi; "admin emas" deb chiqishi normal).
2. Serverda: `./scripts/make-admin-prod.sh +998901234567`
3. `/admin` sahifasiga qayta kiring: haydovchilarni tasdiqlash va faol reyslarni ko'rish shu yerda.

(Ixtiyoriy) `/admin` ni faqat o'z IP'ingizdan ochish: `Caddyfile` ga
`@admin path /admin*` + `@bad not remote_ip 1.2.3.4` + `respond @bad 403` qo'shing.

## 6. Zaxira nusxa va yangilash
```bash
crontab -e   →   0 3 * * *  cd /opt/cargo-go && ./scripts/backup.sh
git pull / yangi zip ochib: docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```
Zaxira nusxani serverdan **tashqariga** ham ko'chirib turing. Hech bo'lmasa haftada bir marta tiklab ko'ring.

## 7. Mobil ilovani serverga ulash
`mobile/eas.json` dagi `EXPO_PUBLIC_API_HOST` ni `api.sizningdomen.uz` ga o'zgartiring (hamma narsa `docs/PILOT_PLAN.md` da).
