export type Locale = 'uz-Latn' | 'uz-Cyrl' | 'ru' | 'en';
export const LOCALES: { id: Locale; label: string }[] = [{ id: 'uz-Latn', label: 'O‘zbekcha' }, { id: 'uz-Cyrl', label: 'Ўзбекча' }, { id: 'ru', label: 'Русский' }, { id: 'en', label: 'English' }];
const IDX: Record<Locale, number> = { 'uz-Latn': 0, 'uz-Cyrl': 1, ru: 2, en: 3 };
// key: [uz-Latn, uz-Cyrl, ru, en]
const D: Record<string, [string, string, string, string]> = {
  phone: ['Telefon raqam', 'Телефон рақам', 'Номер телефона', 'Phone number'],
  sendCode: ['Kod yuborish', 'Код юбориш', 'Отправить код', 'Send code'],
  code: ['SMS kod', 'СМС код', 'Код из SMS', 'SMS code'],
  enter: ['Kirish', 'Кириш', 'Войти', 'Sign in'],
  asShipper: ['Yuk jo‘natmoqchiman', 'Юк жўнатмоқчиман', 'Я отправляю груз', 'I ship cargo'],
  asDriver: ['Haydovchiman', 'Ҳайдовчиман', 'Я водитель', 'I am a driver'],
  badCode: ['Kod noto‘g‘ri', 'Код нотўғри', 'Неверный код', 'Wrong code'],
  error: ['Xatolik yuz berdi', 'Хатолик юз берди', 'Произошла ошибка', 'Something went wrong'],
  setPickup: ['Olib ketish joyini belgilash', 'Олиб кетиш жойини белгилаш', 'Указать место забора', 'Set pickup'],
  setDropoff: ['Yetkazish joyini belgilash', 'Етказиш жойини белгилаш', 'Указать место доставки', 'Set drop-off'],
  moveMap: ['Xaritani suring, belgi kerakli joyda tursin', 'Харитани суринг, белги керакли жойда турсин', 'Двигайте карту, чтобы метка встала на место', 'Move the map so the pin is on the spot'],
  cargo: ['Yuk turi', 'Юк тури', 'Тип груза', 'Cargo type'],
  truck: ['Mashina turi', 'Машина тури', 'Тип машины', 'Truck type'],
  weight: ['Og‘irligi (kg)', 'Оғирлиги (кг)', 'Вес (кг)', 'Weight (kg)'],
  getQuote: ['Narxni hisoblash', 'Нархни ҳисоблаш', 'Рассчитать цену', 'Get price'],
  fare: ['Narx', 'Нарх', 'Цена', 'Fare'],
  order: ['Buyurtma berish', 'Буюртма бериш', 'Заказать', 'Place order'],
  back: ['Orqaga', 'Орқага', 'Назад', 'Back'],
  'status.requested': ['Haydovchi qidirilmoqda', 'Ҳайдовчи қидирилмоқда', 'Ищем водителя', 'Finding a driver'],
  'status.matched': ['Haydovchi topildi', 'Ҳайдовчи топилди', 'Водитель найден', 'Driver assigned'],
  'status.en_route_pickup': ['Haydovchi yo‘lda', 'Ҳайдовчи йўлда', 'Водитель едет к вам', 'Driver on the way'],
  'status.loading': ['Yuk ortilmoqda', 'Юк ортилмоқда', 'Идёт погрузка', 'Loading'],
  'status.in_transit': ['Yuk yo‘lda', 'Юк йўлда', 'Груз в пути', 'In transit'],
  'status.delivered': ['Yetkazildi', 'Етказилди', 'Доставлено', 'Delivered'],
  'status.completed': ['Yakunlandi', 'Якунланди', 'Завершено', 'Completed'],
  'status.cancelled': ['Bekor qilindi', 'Бекор қилинди', 'Отменено', 'Cancelled'],
  deliveryCode: ['Yetkazish kodi — yukni qabul qiluvchiga ayting', 'Етказиш коди — юкни қабул қилувчига айтинг', 'Код доставки — назовите получателю', 'Delivery code — give it to the receiver'],
  cancel: ['Bekor qilish', 'Бекор қилиш', 'Отменить', 'Cancel'],
  confirm: ['Yuk qabul qilindi', 'Юк қабул қилинди', 'Груз получен', 'Cargo received'],
  active: ['Faol buyurtma', 'Фаол буюртма', 'Активный заказ', 'Active order'],
  online: ['Ishdaman (onlayn)', 'Ишдаман (онлайн)', 'Я на линии', 'I am online'],
  offers: ['Yaqin buyurtmalar', 'Яқин буюртмалар', 'Ближайшие заказы', 'Nearby orders'],
  noOffers: ['Hozircha buyurtma yo‘q', 'Ҳозирча буюртма йўқ', 'Пока нет заказов', 'No orders yet'],
  accept: ['Qabul qilish', 'Қабул қилиш', 'Принять', 'Accept'],
  plate: ['Davlat raqami', 'Давлат рақами', 'Госномер', 'Plate number'],
  submit: ['Yuborish', 'Юбориш', 'Отправить', 'Submit'],
  pending: ['Ma‘lumotlaringiz tekshirilmoqda. Tasdiqlangach ishlay olasiz.', 'Маълумотларингиз текширилмоқда. Тасдиқлангач ишлай оласиз.', 'Данные на проверке. После подтверждения можно работать.', 'Your details are being verified. You can start once approved.'],
  rejected: ['Arizangiz rad etildi.', 'Аризангиз рад этилди.', 'Заявка отклонена.', 'Your application was rejected.'],
  refresh: ['Yangilash', 'Янгилаш', 'Обновить', 'Refresh'],
  logout: ['Chiqish', 'Чиқиш', 'Выйти', 'Log out'],
  'next.matched': ['Olish joyiga yo‘ldaman', 'Олиш жойига йўлдаман', 'Еду к месту забора', 'Heading to pickup'],
  'next.en_route_pickup': ['Yuk ortishni boshladim', 'Юк ортишни бошладим', 'Начал погрузку', 'Started loading'],
  'next.loading': ['Yo‘lga chiqdim', 'Йўлга чиқдим', 'Выехал с грузом', 'On my way'],
  'next.in_transit': ['Yetkazdim (kod kerak)', 'Етказдим (код керак)', 'Доставил (нужен код)', 'Delivered (code needed)'],
  release: ['Buyurtmadan voz kechish', 'Буюртмадан воз кечиш', 'Отказаться от заказа', 'Give up the order'],
  navigate: ['Xaritada ochish', 'Харитада очиш', 'Открыть навигатор', 'Open navigation'],
  needAdmin: ['Admin paneldan foydalaning: /admin', 'Админ панелдан фойдаланинг: /admin', 'Используйте админ-панель: /admin', 'Please use the admin panel: /admin'],
  sum: ['so‘m', 'сўм', 'сум', 'UZS'], km: ['km', 'км', 'км', 'km'], min: ['daq', 'дақ', 'мин', 'min'],
};
let current: Locale = 'uz-Latn';
export const setLocale = (l: Locale) => { current = l; };
export const t = (k: string) => D[k]?.[IDX[current]] ?? D[k]?.[3] ?? k;
/** Catalog names from the server: { "uz-Latn":…, "uz-Cyrl":…, "ru":…, "en":… } */
export const pick = (names: Record<string, string>) => names?.[current] ?? names?.['uz-Latn'] ?? names?.en ?? '';
