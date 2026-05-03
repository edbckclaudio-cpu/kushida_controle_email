create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  email text not null unique,
  provider text not null default 'gmail',
  imap_host text not null,
  imap_port integer not null default 993,
  imap_secure boolean not null default true,
  imap_username text not null,
  app_password text not null,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  device_key text not null unique,
  label text not null,
  ip_address text not null,
  port integer not null default 5555,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint devices_key_check check (
    device_key in ('diligencego', 'licitmasa', 'lucraja')
  )
);

create table if not exists public.device_metrics (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices(id) on delete cascade,
  platform text not null,
  followers bigint,
  subscribers bigint,
  likes bigint,
  captured_at timestamptz not null default timezone('utc', now()),
  raw_xml text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint device_metrics_platform_check check (
    platform in ('instagram', 'youtube', 'tiktok', 'linkedin', 'generic')
  )
);

create table if not exists public.captions (
  id uuid primary key default gen_random_uuid(),
  device_key text not null,
  platform text not null,
  caption_type text not null default 'general',
  content text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint captions_device_key_check check (
    device_key in ('diligencego', 'licitmasa', 'lucraja')
  ),
  constraint captions_platform_check check (
    platform in ('instagram', 'youtube', 'tiktok', 'linkedin', 'generic')
  ),
  constraint captions_type_check check (
    caption_type in ('general', 'youtube')
  ),
  unique (device_key, platform, caption_type)
);

create index if not exists idx_accounts_is_active
  on public.accounts (is_active);

create index if not exists idx_devices_is_active
  on public.devices (is_active);

create index if not exists idx_device_metrics_device_captured_at
  on public.device_metrics (device_id, captured_at desc);

create trigger trg_accounts_set_updated_at
before update on public.accounts
for each row
execute function public.set_updated_at();

create trigger trg_devices_set_updated_at
before update on public.devices
for each row
execute function public.set_updated_at();

create trigger trg_captions_set_updated_at
before update on public.captions
for each row
execute function public.set_updated_at();

insert into public.devices (device_key, label, ip_address, port, notes)
values
  ('diligencego', 'DiligenceGo', '192.168.0.114', 5555, 'Aparelho principal para CVM e diligencia.'),
  ('licitmasa', 'LicitMASA', '192.168.0.183', 5555, 'Aparelho focado em licitacoes e SICAF.'),
  ('lucraja', 'LucraJa', '192.168.0.142', 5555, 'Aparelho focado em marketplaces e comparacao de lucro.')
on conflict (device_key) do update
set
  label = excluded.label,
  ip_address = excluded.ip_address,
  port = excluded.port,
  notes = excluded.notes;

insert into public.captions (device_key, platform, caption_type, content)
values
  (
    'diligencego',
    'generic',
    'general',
    'Gratis vc consegue fazer as consultas no app, e com premium tem muito mais por 49,99! #cvm #fusoeseaquisicoes #Advocacia40 #DadosAbertos https://diligence-go-v2.vercel.app/'
  ),
  (
    'diligencego',
    'youtube',
    'youtube',
    'Consultas CVM no app! Gratis ou Premium. #cvm #investimentos #dados'
  ),
  (
    'licitmasa',
    'generic',
    'general',
    'Gratis seu guia para cadastro no #SICAF https://www.licitmasa.com.br/guia ! #licitacoes #PNCP #ObrasPublicas #contratopublico'
  ),
  (
    'licitmasa',
    'youtube',
    'youtube',
    'Veja propostas no app! Obras e PNCP. #licitacoes #gov #obras'
  ),
  (
    'lucraja',
    'generic',
    'general',
    '2 consultas gratis, e as proximas 1 real por consulta. https://lucra-ja.vercel.app/guia.html #vendasonline #viverdevendas #mercadolivre #olx #enjoei #marketplace'
  ),
  (
    'lucraja',
    'youtube',
    'youtube',
    'Baixe o app e calcule seu lucro no Marketplace! #vendas #lucro #mktp'
  )
on conflict (device_key, platform, caption_type) do update
set
  content = excluded.content,
  updated_at = timezone('utc', now());
