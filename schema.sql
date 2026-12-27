-- Applied at the first connection, every time: each statement does nothing when its table exists.
create table if not exists users (
  id bigint generated always as identity primary key,
  github_id bigint not null unique,
  login text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  hash text primary key,
  user_id bigint not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists tokens (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  name text not null,
  hash text not null unique,
  ending text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create table if not exists packages (
  name text primary key,
  created_at timestamptz not null default now()
);
create table if not exists owners (
  package text not null references packages,
  user_id bigint not null references users,
  primary key (package, user_id)
);
create table if not exists versions (
  package text not null references packages,
  version text not null,
  sha256 text not null,
  description text not null,
  readme text not null,
  entry text not null,
  dependencies jsonb not null,
  files jsonb not null,
  size integer not null,
  archive bytea not null,
  published_by bigint not null references users,
  published_at timestamptz not null default now(),
  primary key (package, version)
);
create index if not exists versions_by_time on versions (published_at desc);
create index if not exists versions_by_publisher on versions (published_by, published_at);

-- Later additions. A column is added once; its values stay.
alter table users alter column github_id drop not null;
alter table users add column if not exists kind text not null default 'person';
alter table users add column if not exists display_name text;
alter table users add column if not exists bio text not null default '';
alter table users add column if not exists verified_at timestamptz;
alter table users add column if not exists blocked_at timestamptz;
create unique index if not exists users_by_login on users (kind, lower(login));
-- The account the language's own packages belong to. Nobody can sign in to a team; maintainers make its tokens.
insert into users (kind, login, display_name, bio, verified_at)
  values ('team', 'lynx', 'Team Lynx', 'The people who make Lynx and Den.', now()) on conflict do nothing;
-- Its first name
update users set display_name = 'Team Lynx' where kind = 'team' and login = 'lynx' and display_name = 'Lynx Team';

alter table tokens add column if not exists admin boolean not null default false;
alter table tokens add column if not exists expires_at timestamptz;
-- A `den login` that waits for its approval in the browser
create table if not exists logins (
  code text primary key,
  secret_hash text not null unique,
  device text not null,
  admin boolean not null,
  user_id bigint references users on delete cascade,
  expires_at timestamptz not null
);

alter table versions add column if not exists license text not null default '';
alter table versions add column if not exists repository text not null default '';
alter table versions add column if not exists keywords jsonb not null default '[]';
alter table versions add column if not exists exported integer;
alter table versions add column if not exists documented integer;
-- What lists and search show, copied from the latest version
alter table packages add column if not exists latest text;
alter table packages add column if not exists description text not null default '';
alter table packages add column if not exists keywords jsonb not null default '[]';
alter table packages add column if not exists updated_at timestamptz;
create index if not exists packages_by_update on packages (updated_at desc);

create table if not exists downloads (
  package text not null,
  version text not null,
  day date not null,
  count integer not null,
  primary key (package, version, day)
);
-- Versions that maintainers removed. Nobody can publish other content under the same number.
create table if not exists removed (package text not null, version text not null, primary key (package, version));
create table if not exists settings (key text primary key, value jsonb not null);
-- What maintainers did
create table if not exists audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  detail jsonb not null
);
