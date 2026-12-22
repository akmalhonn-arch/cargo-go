CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('shipper','driver','admin');
CREATE TYPE trip_status AS ENUM ('requested','matched','en_route_pickup','loading','in_transit','delivered','completed','cancelled');

-- Region = tenant. Everything city-specific lives in rows, never in code.
CREATE TABLE regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  country_code char(2) NOT NULL,
  name jsonb NOT NULL,                       -- {"uz-Latn":..,"uz-Cyrl":..,"ru":..,"en":..}
  timezone text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'UZS',
  default_locale text NOT NULL DEFAULT 'uz-Latn',
  center geography(Point,4326) NOT NULL,
  service_radius_m int NOT NULL,             -- swap for a polygon column when needed
  is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE districts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES regions(id),
  name jsonb NOT NULL,
  center geography(Point,4326) NOT NULL
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_hash text UNIQUE NOT NULL,           -- HMAC for lookup
  phone_enc bytea NOT NULL,                  -- AES-256-GCM
  role user_role NOT NULL,
  region_id uuid NOT NULL REFERENCES regions(id),
  display_name text,
  locale text NOT NULL DEFAULT 'uz-Latn',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  token_hash text UNIQUE NOT NULL,           -- sha256, never the raw token
  device_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON refresh_tokens(family_id);

CREATE TABLE truck_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name jsonb NOT NULL,
  max_weight_kg int NOT NULL,
  max_volume_m3 numeric NOT NULL,
  sort int NOT NULL DEFAULT 0
);
CREATE TABLE cargo_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name jsonb NOT NULL
);
CREATE TABLE cargo_truck_compat (
  cargo_type_id uuid REFERENCES cargo_types(id),
  truck_type_id uuid REFERENCES truck_types(id),
  PRIMARY KEY (cargo_type_id, truck_type_id)
);
CREATE TABLE region_truck_types (
  region_id uuid REFERENCES regions(id),
  truck_type_id uuid REFERENCES truck_types(id),
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (region_id, truck_type_id)
);
CREATE TABLE tariffs (                       -- per region + truck type
  region_id uuid REFERENCES regions(id),
  truck_type_id uuid REFERENCES truck_types(id),
  base_uzs int NOT NULL,
  per_km_uzs int NOT NULL,
  min_fare_uzs int NOT NULL,
  commission_bps int NOT NULL DEFAULT 1000,  -- 10.00 %
  PRIMARY KEY (region_id, truck_type_id)
);

CREATE TABLE driver_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  region_id uuid NOT NULL REFERENCES regions(id),
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending','approved','rejected')),
  verified_by uuid REFERENCES users(id),
  verified_at timestamptz
);
CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES users(id),
  truck_type_id uuid NOT NULL REFERENCES truck_types(id),
  plate_enc bytea NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended'))
);
CREATE TABLE documents (                     -- files live in object storage; served via signed, short-lived URLs
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL,                        -- driver_license | tech_passport | id_card | cargo_photo
  storage_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id uuid NOT NULL REFERENCES regions(id),
  shipper_id uuid NOT NULL REFERENCES users(id),
  driver_id uuid REFERENCES users(id),
  status trip_status NOT NULL DEFAULT 'requested',
  cargo_type_id uuid NOT NULL REFERENCES cargo_types(id),
  truck_type_id uuid NOT NULL REFERENCES truck_types(id),
  weight_kg int NOT NULL CHECK (weight_kg > 0),
  volume_m3 numeric,
  note text,
  photo_doc_id uuid REFERENCES documents(id),
  pickup geography(Point,4326) NOT NULL,
  pickup_address text,
  pickup_geohash text NOT NULL,
  dropoff geography(Point,4326) NOT NULL,
  dropoff_address text,
  distance_km numeric(7,1) NOT NULL,
  eta_min int NOT NULL,
  fare_uzs int NOT NULL,
  commission_bps int NOT NULL,
  delivery_otp_enc bytea NOT NULL,           -- proof of delivery code, encrypted
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  matched_at timestamptz, picked_up_at timestamptz, delivered_at timestamptz,
  completed_at timestamptz, cancelled_at timestamptz,
  UNIQUE (shipper_id, idempotency_key)
);
CREATE INDEX trips_pickup_gix ON trips USING gist (pickup);
CREATE INDEX trips_open_idx ON trips (region_id, truck_type_id, pickup_geohash) WHERE status = 'requested';
CREATE INDEX trips_shipper_idx ON trips (shipper_id, created_at DESC);
CREATE INDEX trips_driver_idx ON trips (driver_id, created_at DESC);
-- A driver can hold only one in-progress job; enforced atomically by the database.
CREATE UNIQUE INDEX one_active_trip_per_driver ON trips (driver_id)
  WHERE status IN ('matched','en_route_pickup','loading','in_transit');

CREATE TABLE trip_events (
  id bigserial PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES trips(id),
  actor_id uuid,
  actor_role text NOT NULL,
  from_status trip_status,
  to_status trip_status NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON trip_events(trip_id);

CREATE TABLE audit_log (                     -- append-only: revoke UPDATE/DELETE from the app role
  id bigserial PRIMARY KEY,
  actor_id uuid, action text NOT NULL, entity text NOT NULL, entity_id text,
  meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
