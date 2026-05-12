create table users (
  steam_id text primary key,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table servers (
  id uuid primary key default gen_random_uuid(),
  owner_steam_id text not null references users(steam_id),
  name text not null,
  image_url text,
  bind_token text not null unique,
  plugin_token_hash text,
  plugin_status text not null default 'pending',
  last_plugin_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table server_staff (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  steam_id text not null references users(steam_id),
  role text not null check (role in ('owner', 'admin', 'chat_moderator')),
  invited_by_steam_id text references users(steam_id),
  created_at timestamptz not null default now(),
  unique (server_id, steam_id)
);

create table players (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  steam_id text not null,
  display_name text not null,
  avatar_url text,
  ip inet,
  country_code text,
  grid_square text,
  online boolean not null default false,
  joined_at timestamptz,
  session_started_at timestamptz,
  session_seconds integer not null default 0,
  kills integer not null default 0,
  deaths integer not null default 0,
  hit_head integer not null default 0,
  hit_body integer not null default 0,
  hit_limbs integer not null default 0,
  team jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (server_id, steam_id)
);

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  player_steam_id text,
  scope text not null check (scope in ('global', 'server', 'private')),
  target_steam_id text,
  message text not null,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  reporter_steam_id text not null,
  target_steam_id text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at timestamptz not null default now(),
  closed_by_steam_id text,
  closed_at timestamptz
);

create table punishments (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  target_steam_id text not null,
  type text not null check (type in ('ban', 'mute')),
  reason text not null,
  duration text not null,
  active boolean not null default true,
  created_by_steam_id text not null references users(steam_id),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_by_steam_id text references users(steam_id),
  revoked_at timestamptz
);

create table combat_events (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references servers(id) on delete cascade,
  attacker_steam_id text,
  victim_steam_id text not null,
  weapon text,
  hit_area text check (hit_area in ('head', 'body', 'limbs', 'unknown')),
  distance_meters numeric(8, 2),
  grid_square text,
  created_at timestamptz not null default now()
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  server_id uuid references servers(id) on delete cascade,
  actor_steam_id text,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_staff_steam on server_staff (steam_id);
create index idx_players_server_online on players (server_id, online);
create index idx_chat_server_created on chat_messages (server_id, created_at desc);
create index idx_reports_server_status on reports (server_id, status);
create index idx_punishments_server_active on punishments (server_id, active);
create index idx_combat_server_created on combat_events (server_id, created_at desc);
