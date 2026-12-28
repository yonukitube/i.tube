import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATA_DIR = resolve(process.env.ITUBE_DATA_DIR?.trim() || "storage");
export const FILES_DIR = join(DATA_DIR, "files");

type Value = string | number | null;

const SCHEMA = `
pragma journal_mode = wal;
pragma foreign_keys = on;
create table if not exists users (
  id text primary key, username text not null, username_key text not null unique,
  pass_hash text not null, totp_secret text not null, totp_enabled integer not null default 0,
  totp_last_step integer not null default 0, created_at integer not null
);
create table if not exists channels (
  user_id text primary key references users(id) on delete cascade,
  name text not null, about text not null default '', avatar text
);
create table if not exists sessions (
  token_hash text primary key, user_id text not null references users(id) on delete cascade,
  kind text not null, expires integer not null, attempts integer not null default 0
);
create table if not exists recovery (
  user_id text not null references users(id) on delete cascade, code_hash text not null
);
create table if not exists uploads (
  file text primary key, user_id text not null references users(id) on delete cascade,
  kind text not null, mime text not null, created integer not null
);
create table if not exists videos (
  id text primary key, user_id text not null references users(id) on delete cascade,
  title text not null, description text not null default '', category text not null,
  short integer not null default 0, visibility text not null, file text not null,
  thumb text, duration integer not null default 0, views integer not null default 0,
  created_at integer not null
);
create table if not exists comments (
  id text primary key,
  video_id text not null references videos(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  name text not null,
  text text not null,
  created_at integer not null
);
create index if not exists comments_video_idx on comments(video_id, created_at desc);
`;

const holder = globalThis as typeof globalThis & { __itubeDb__?: DatabaseSync };

function db() {
  if (!holder.__itubeDb__) {
    mkdirSync(FILES_DIR, { recursive: true });
    const instance = new DatabaseSync(join(DATA_DIR, "itube.db"));
    instance.exec(SCHEMA);
    holder.__itubeDb__ = instance;
  }
  return holder.__itubeDb__;
}

export function all<T>(sql: string, ...params: Value[]) {
  return db().prepare(sql).all(...params) as T[];
}

export function get<T>(sql: string, ...params: Value[]) {
  return db().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: Value[]) {
  return db().prepare(sql).run(...params);
}
