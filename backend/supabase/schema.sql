-- Skema Supabase (Postgres) untuk PanenSelaras (selaras dengan lib/types.ts & lib/store.ts).
--
-- Aplikasi demo berjalan persisten di file lokal `data/db.json` (lib/store.ts).
-- Jalankan skema ini di SQL Editor Supabase bila ingin migrasi ke Postgres,
-- lalu sambungkan getState()/saveState()/resetState() di lib/store.ts memakai
-- @supabase/supabase-js (SUPABASE_SERVICE_ROLE_KEY hanya di server).

create extension if not exists pgcrypto;

-- Lokasi pembeli (Dapur MBG)
create table if not exists buyer_locations (
  id         text primary key,               -- 'mbg-magelang'
  name       text not null,
  address    text not null,
  lat        double precision not null,
  lng        double precision not null,
  created_at timestamptz not null default now()
);

-- Kelompok tani (lintas kelompok untuk fallback Lapis 2)
create table if not exists farmer_groups (
  id                text primary key,        -- 'harapan-makmur', 'subur-lestari'
  name              text not null,
  village           text not null,
  leader_name       text not null,
  leader_account_id text not null,
  lat               double precision not null,
  lng               double precision not null,
  created_at        timestamptz not null default now()
);

-- Petani anggota kelompok tani
create table if not exists farmers (
  id         text primary key,               -- 'slamet', 'rina', ...
  group_id   text not null references farmer_groups(id),
  name       text not null,
  village    text not null,
  land_ha    numeric not null default 0,
  stock      jsonb not null default '{}',    -- {"cabai-rawit": 100, "tomat": 120, ...} kg
  lat        double precision not null,      -- koordinat titik jemput Leaflet/OSRM
  lng        double precision not null,
  label_side text check (label_side in ('left','right','top')),
  created_at timestamptz not null default now()
);

-- Akun pengguna terpisah per peran
create table if not exists user_accounts (
  id            text primary key,
  email         text not null unique,
  role          text not null check (role in ('pembeli','ketua','petani','juri')),
  name          text not null,
  farmer_id     text references farmers(id),
  group_id      text references farmer_groups(id),
  buyer_id      text references buyer_locations(id),
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- Pesanan pembeli (Fase 2 — Panen Patungan + validasi bertingkat + pelacakan kirim)
create table if not exists orders (
  id                     text primary key,   -- 'PS-ORD-001'
  buyer_id               text not null references buyer_locations(id),
  commodity              text not null check (commodity in ('cabai-rawit','tomat','kangkung','bayam')),
  total_kg               integer not null check (total_kg > 0),
  original_total_kg      integer,
  shortfall_kg           integer,
  price_per_kg           integer not null check (price_per_kg > 0),
  proposed_price_per_kg  integer not null check (proposed_price_per_kg > 0),
  delivery_date          date not null,
  primary_group_id       text not null references farmer_groups(id),
  used_backup_group      boolean not null default false,
  status                 text not null default 'menunggu-kuota'
                         check (status in (
                           'menunggu-kuota',
                           'menunggu-konfirmasi-mbg',
                           'menunggu-ketua',
                           'menunggu-kontrak',
                           'kontrak-terbit',
                           'gagal'
                         )),
  delivery_status        text not null default 'belum'
                         check (delivery_status in ('belum','disiapkan','dijemput','dalam-perjalanan','diterima')),
  delivery_updated_at    timestamptz,
  chairman_note          text,
  chairman_confirmed_at  timestamptz,
  buyer_feedback         text,
  ai_summary             text,
  revision               integer not null default 1,
  contract_no            text,               -- 'PS-KTR-001'
  created_at             timestamptz not null default now()
);

-- Kuota per petani untuk satu pesanan (Gerbang 2)
create table if not exists quotas (
  id         uuid primary key default gen_random_uuid(),
  order_id   text not null references orders(id) on delete cascade,
  farmer_id  text not null references farmers(id),
  kg         integer not null check (kg >= 0),
  max_kg     integer check (max_kg >= 0),    -- kunci batas bila petani pilih sanggup sebagian
  status     text not null default 'menunggu'
             check (status in ('menunggu','disetujui','keluar')),
  updated_at timestamptz not null default now(),
  unique (order_id, farmer_id)
);

-- Jadwal tanam berselang (Fase 1 — Rencana Tanam)
create table if not exists schedules (
  id         text primary key,               -- 'PS-JDW-001'
  buyer_id   text not null references buyer_locations(id),
  commodity  text not null check (commodity in ('cabai-rawit','tomat','kangkung','bayam')),
  weekly_kg  integer not null check (weekly_kg > 0),
  weather    jsonb not null default '[]',    -- prakiraan per minggu (Open-Meteo / estimasi)
  status     text not null default 'menunggu' check (status in ('menunggu','disetujui')),
  revision   integer not null default 1,
  created_at timestamptz not null default now()
);

-- Item jadwal per petani (Gerbang 1)
create table if not exists schedule_items (
  id           uuid primary key default gen_random_uuid(),
  schedule_id  text not null references schedules(id) on delete cascade,
  farmer_id    text not null references farmers(id),
  plant_week   integer not null,
  plant_date   date not null,
  harvest_date date not null,
  kg           integer not null check (kg >= 0),
  status       text not null default 'menunggu'
               check (status in ('menunggu','disetujui','keluar')),
  updated_at   timestamptz not null default now()
);

-- Log agent: satu baris per pemanggilan tool
create table if not exists agent_logs (
  id         bigint generated always as identity primary key,
  tool       text not null,
  input      text not null,
  output     text not null,
  created_at timestamptz not null default now()
);

-- Notifikasi per akun
create table if not exists notifications (
  id         bigint generated always as identity primary key,
  account_id text not null,
  text       text not null,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_quotas_order on quotas(order_id);
create index if not exists idx_schedule_items_schedule on schedule_items(schedule_id);
create index if not exists idx_agent_logs_created on agent_logs(created_at desc);
create index if not exists idx_notifications_account on notifications(account_id, created_at desc);

-- Data awal pembeli, kelompok tani, dan petani (sesuai lib/store.ts)
insert into buyer_locations (id, name, address, lat, lng) values
  ('mbg-magelang', 'Dapur MBG Nusantara', 'Jl. Pemuda No. 45, Magelang Tengah', -7.562, 110.274)
on conflict (id) do nothing;

insert into farmer_groups (id, name, village, leader_name, leader_account_id, lat, lng) values
  ('harapan-makmur', 'Kelompok Tani Desa Sukamaju', 'Desa Sukamaju & Karangrejo', 'Pak Hendra', 'ketua', -7.547, 110.271),
  ('subur-lestari',  'Kelompok Tani Desa Tamanagung',  'Desa Tamanagung, Muntilan',  'Bu Yuni',    'ketua-subur', -7.596, 110.282)
on conflict (id) do nothing;

insert into farmers (id, group_id, name, village, land_ha, stock, lat, lng, label_side) values
  ('slamet', 'harapan-makmur', 'Pak Slamet', 'Desa Sukamaju',   0.8,  '{"cabai-rawit":100,"tomat":120,"kangkung":200,"bayam":150}', -7.542, 110.244, 'top'),
  ('rina',   'harapan-makmur', 'Bu Rina',    'Desa Sukamaju',   0.6,  '{"cabai-rawit":90,"tomat":100,"kangkung":180,"bayam":140}',  -7.557, 110.258, 'left'),
  ('dedi',   'harapan-makmur', 'Pak Dedi',   'Desa Karangrejo', 0.7,  '{"cabai-rawit":85,"tomat":90,"kangkung":160,"bayam":120}',   -7.534, 110.281, 'top'),
  ('sari',   'harapan-makmur', 'Bu Sari',    'Desa Karangrejo', 0.5,  '{"cabai-rawit":75,"tomat":80,"kangkung":140,"bayam":110}',   -7.553, 110.303, 'right'),
  ('budi',   'subur-lestari',  'Pak Budi',   'Desa Tamanagung', 0.9,  '{"cabai-rawit":120,"tomat":140,"kangkung":180,"bayam":150}', -7.594, 110.292, 'right'),
  ('wati',   'subur-lestari',  'Bu Wati',    'Desa Tamanagung', 0.65, '{"cabai-rawit":95,"tomat":110,"kangkung":160,"bayam":130}',  -7.601, 110.268, 'left')
on conflict (id) do nothing;
