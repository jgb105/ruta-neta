-- Ruta Neta · esquema de base de datos para Supabase
-- Cómo usarlo: Supabase → tu proyecto → SQL Editor → New query → pega todo esto → Run.
-- Se puede ejecutar más de una vez sin romper nada.

-- 1) Ajustes del usuario (rendimiento, precio bencina, tarifas, foto del auto, etc.)
create table if not exists public.ajustes (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  foto       text,                                   -- foto del auto (imagen comprimida)
  updated_at timestamptz not null default now()
);
alter table public.ajustes add column if not exists foto text;

-- 2) Jornadas de trabajo (un día o turno de reparto)
create table if not exists public.jornadas (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha         date not null,
  plataforma    text not null default 'Booster',
  km_inicio     numeric,
  km_fin        numeric,
  hora_inicio   text,
  hora_fin      text,
  vueltas       int  not null default 0,
  pedidos       jsonb not null default '{}'::jsonb,   -- {"Peñalolén": 2, "Ñuñoa": 1}
  tarifas       jsonb not null default '{}'::jsonb,   -- copia de las tarifas vigentes ese día
  personales    jsonb not null default '[]'::jsonb,   -- [{"desc":"Casa tía","km":31}]
  propinas      numeric not null default 0,
  peajes        numeric not null default 0,
  otros_gastos  numeric not null default 0,
  precio_litro  numeric,
  rendimiento   numeric,
  desgaste_km   numeric,
  notas         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists jornadas_user_fecha on public.jornadas (user_id, fecha desc);

-- 3) Cargas de bencina (sirven para medir el rendimiento real del auto)
create table if not exists public.cargas (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha         date not null,
  odometro      numeric,
  monto         numeric not null default 0,
  precio_litro  numeric,
  litros        numeric,
  tanque_lleno  boolean not null default false,
  notas         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists cargas_user_fecha on public.cargas (user_id, fecha desc);

-- Seguridad: cada usuario sólo ve y modifica sus propios datos (Row Level Security)
alter table public.ajustes  enable row level security;
alter table public.jornadas enable row level security;
alter table public.cargas   enable row level security;

drop policy if exists "propios ajustes"  on public.ajustes;
drop policy if exists "propias jornadas" on public.jornadas;
drop policy if exists "propias cargas"   on public.cargas;

create policy "propios ajustes"  on public.ajustes  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias jornadas" on public.jornadas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propias cargas"   on public.cargas   for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
