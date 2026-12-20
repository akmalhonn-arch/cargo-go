INSERT INTO regions(code,country_code,name,timezone,center,service_radius_m) VALUES
('namangan','UZ','{"uz-Latn":"Namangan","uz-Cyrl":"Наманган","ru":"Наманган","en":"Namangan"}','Asia/Tashkent',
 ST_SetSRID(ST_MakePoint(71.6726,41.0011),4326)::geography, 60000);

-- Coordinates approximate; verify and complete the full district list before launch.
INSERT INTO districts(region_id,name,center)
SELECT r.id, d.n::jsonb, ST_SetSRID(ST_MakePoint(d.lng,d.lat),4326)::geography FROM regions r, (VALUES
 ('{"uz-Latn":"Namangan shahri","uz-Cyrl":"Наманган шаҳри","ru":"город Наманган","en":"Namangan city"}',71.6726,41.0011),
 ('{"uz-Latn":"Chust","uz-Cyrl":"Чуст","ru":"Чуст","en":"Chust"}',71.2370,41.0020),
 ('{"uz-Latn":"Pop","uz-Cyrl":"Поп","ru":"Поп","en":"Pop"}',71.1090,40.8730),
 ('{"uz-Latn":"Chortoq","uz-Cyrl":"Чортоқ","ru":"Чартак","en":"Chartak"}',71.8200,41.0700),
 ('{"uz-Latn":"Uychi","uz-Cyrl":"Уйчи","ru":"Уйчи","en":"Uychi"}',71.9300,41.0800)
) AS d(n,lng,lat) WHERE r.code='namangan';

INSERT INTO truck_types(code,name,max_weight_kg,max_volume_m3,sort) VALUES
('labo','{"uz-Latn":"Labo","uz-Cyrl":"Лабо","ru":"Лабо (мини-грузовик)","en":"Labo mini-truck"}',700,4,1),
('gazelle','{"uz-Latn":"Gazel","uz-Cyrl":"Газель","ru":"Газель","en":"Gazelle box truck"}',1500,12,2),
('flatbed','{"uz-Latn":"Ochiq kuzov","uz-Cyrl":"Очиқ кузов","ru":"Бортовой","en":"Flatbed"}',5000,30,3),
('tipper','{"uz-Latn":"Samosval","uz-Cyrl":"Самосвал","ru":"Самосвал","en":"Tipper"}',10000,8,4),
('reefer','{"uz-Latn":"Refrijerator","uz-Cyrl":"Рефрижератор","ru":"Рефрижератор","en":"Refrigerated"}',3000,20,5),
('curtain','{"uz-Latn":"Tentli","uz-Cyrl":"Тентли","ru":"Тентованный","en":"Curtain-sider"}',10000,40,6),
('heavy','{"uz-Latn":"Og‘ir yuk","uz-Cyrl":"Оғир юк","ru":"Тяжеловоз","en":"Heavy haul"}',20000,80,7);

INSERT INTO cargo_types(code,name) VALUES
('pallets','{"uz-Latn":"Paletlar","uz-Cyrl":"Паллеталар","ru":"Паллеты","en":"Pallets"}'),
('construction','{"uz-Latn":"Qurilish materiallari","uz-Cyrl":"Қурилиш материаллари","ru":"Стройматериалы","en":"Construction materials"}'),
('furniture','{"uz-Latn":"Mebel","uz-Cyrl":"Мебел","ru":"Мебель","en":"Furniture"}'),
('produce','{"uz-Latn":"Qishloq xo‘jaligi mahsuloti","uz-Cyrl":"Қишлоқ хўжалиги маҳсулоти","ru":"Сельхозпродукция","en":"Agricultural produce"}'),
('fragile','{"uz-Latn":"Mo‘rt yuk","uz-Cyrl":"Мўрт юк","ru":"Хрупкий груз","en":"Fragile goods"}'),
('boxed','{"uz-Latn":"Qutidagi yuk","uz-Cyrl":"Қутидаги юк","ru":"Коробочный груз","en":"Boxed freight"}');

INSERT INTO cargo_truck_compat
SELECT c.id, t.id FROM cargo_types c CROSS JOIN truck_types t WHERE
  t.code IN ('labo','gazelle','curtain')
  OR (t.code='flatbed' AND c.code IN ('pallets','construction','furniture','boxed'))
  OR (t.code='tipper'  AND c.code IN ('construction','produce'))
  OR (t.code='reefer'  AND c.code IN ('produce','fragile','boxed'))
  OR (t.code='heavy'   AND c.code IN ('construction','pallets'));

INSERT INTO region_truck_types(region_id,truck_type_id) SELECT r.id,t.id FROM regions r, truck_types t WHERE r.code='namangan';

-- Illustrative tariffs (UZS). Tune from real market data; editable by admins per region.
INSERT INTO tariffs(region_id,truck_type_id,base_uzs,per_km_uzs,min_fare_uzs)
SELECT r.id,t.id,v.b,v.k,v.m FROM regions r JOIN truck_types t ON true JOIN (VALUES
 ('labo',15000,2500,25000),('gazelle',25000,3500,40000),('flatbed',60000,6000,90000),
 ('tipper',80000,7000,120000),('reefer',50000,5500,80000),('curtain',70000,6500,100000),('heavy',150000,10000,250000)
) AS v(code,b,k,m) ON v.code=t.code WHERE r.code='namangan';
