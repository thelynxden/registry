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
