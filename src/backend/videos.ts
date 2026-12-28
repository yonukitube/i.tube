import { currentUser, newId, requireUser } from "./auth";
import { all, get, run } from "./db";
import { removeFile } from "./files";
import { body, HttpError, json, limit, text } from "./http";

const CATEGORIES = ["general", "animation", "scifi"];

type Row = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  short: number;
  visibility: "public" | "private";
  file: string;
  thumb: string | null;
  duration: number;
  views: number;
  created_at: number;
};

const url = (file: string | null) => (file ? `/api/media/${file}` : "");

/** Everything the viewer may see: public videos plus their own private ones. */
export function catalog(request: Request) {
  const viewer = currentUser(request)?.id ?? "";
  const videos = all<Row>(
    "select * from videos where visibility = 'public' or user_id = ? order by created_at desc",
    viewer,
  ).map((row) => ({
    id: row.id,
    channelId: row.user_id,
    title: row.title,
    description: row.description,
    category: row.category,
    short: Boolean(row.short),
    visibility: row.visibility,
    src: url(row.file),
    thumb: url(row.thumb),
    duration: row.duration,
    baseViews: row.views,
    published: new Date(row.created_at).toISOString(),
  }));
  const channels = all<{ user_id: string; username: string; name: string; about: string; avatar: string | null }>(
    "select c.*, u.username from channels c join users u on u.id = c.user_id where u.totp_enabled = 1",
  ).map((row) => ({
    id: row.user_id,
    name: row.name,
    handle: `@${row.username}`,
    about: row.about,
    avatar: url(row.avatar),
    subscribers: 0,
  }));
  return json({ videos, channels });
}

function ownUpload(userId: string, file: unknown, kind: string) {
  const name = text(file, 80);
  if (!get("select 1 from uploads where file = ? and user_id = ? and kind = ?", name, userId, kind)) {
    throw new HttpError(400, "bad_request");
  }
  return name;
}

const visibility = (value: unknown) => (value === "public" ? "public" : "private");

export async function createVideo(request: Request) {
  const user = requireUser(request);
  limit(`publish:${user.id}`, 60);
  const input = await body(request);
  const title = text(input.title, 100);
  if (!title) throw new HttpError(400, "title_required");
  const file = ownUpload(user.id, input.file, "video");
  const thumb = input.thumb ? ownUpload(user.id, input.thumb, "thumb") : null;
  const id = newId();
  run(
    `insert into videos (id, user_id, title, description, category, short, visibility, file, thumb, duration, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    user.id,
    title,
    text(input.description, 5000, true),
    CATEGORIES.includes(input.category as string) ? (input.category as string) : "general",
    input.short ? 1 : 0,
    visibility(input.visibility),
    file,
    thumb,
    Math.max(0, Math.round(Number(input.duration) || 0)),
    Date.now(),
  );
  return json({ id });
}

function ownVideo(request: Request, id: string) {
  const user = requireUser(request);
  const row = get<Row>("select * from videos where id = ? and user_id = ?", id, user.id);
  if (!row) throw new HttpError(404, "not_found");
  return row;
}

export async function updateVideo(request: Request, id: string) {
  const row = ownVideo(request, id);
  const input = await body(request);
  const title = text(input.title, 100);
  if (!title) throw new HttpError(400, "title_required");
  const thumb = input.thumb ? ownUpload(row.user_id, input.thumb, "thumb") : row.thumb;
  run(
    "update videos set title = ?, description = ?, visibility = ?, thumb = ? where id = ?",
    title,
    text(input.description, 5000, true),
    visibility(input.visibility),
    thumb,
    id,
  );
  if (thumb !== row.thumb) await removeFile(row.thumb);
  return json({ ok: true });
}

export async function deleteVideo(request: Request, id: string) {
  const row = ownVideo(request, id);
  run("delete from comments where video_id = ?", id);
  run("delete from videos where id = ?", id);
  await removeFile(row.file);
  await removeFile(row.thumb);
  return json({ ok: true });
}

export function addView(id: string) {
  run("update videos set views = views + 1 where id = ? and visibility = 'public'", id);
  return json({ ok: true });
}

function visibleVideo(request: Request, id: string) {
  const row = get<Row>("select * from videos where id = ?", id);
  if (!row) throw new HttpError(404, "not_found");
  const viewer = currentUser(request)?.id ?? "";
  if (row.visibility !== "public" && row.user_id !== viewer) throw new HttpError(404, "not_found");
  return row;
}

function authorName(userId: string, username: string) {
  const channel = get<{ name: string }>("select name from channels where user_id = ?", userId);
  const name = channel?.name.trim();
  return name || username;
}

export function listComments(request: Request, videoId: string) {
  visibleVideo(request, videoId);
  const viewer = currentUser(request)?.id ?? "";
  const comments = all<{ id: string; user_id: string; name: string; body: string; created_at: number }>(
    "select id, user_id, name, body, created_at from comments where video_id = ? order by created_at desc limit 200",
    videoId,
  ).map((row) => ({
    id: row.id,
    name: row.name,
    text: row.body,
    at: row.created_at,
    mine: row.user_id === viewer && viewer !== "",
  }));
  return json({ comments });
}

export async function postComment(request: Request, videoId: string) {
  const user = requireUser(request);
  visibleVideo(request, videoId);
  limit(`comment:${user.id}`, 40, 10 * 60 * 1000);
  const input = await body(request);
  const message = text(input.text, 400);
  if (!message) throw new HttpError(400, "comment_required");
  const id = newId();
  const at = Date.now();
  const name = authorName(user.id, user.username);
  run(
    "insert into comments (id, video_id, user_id, name, body, created_at) values (?, ?, ?, ?, ?, ?)",
    id,
    videoId,
    user.id,
    name,
    message,
    at,
  );
  return json({ comment: { id, name, text: message, at, mine: true } });
}

export function deleteComment(request: Request, videoId: string, commentId: string) {
  const user = requireUser(request);
  const row = get<{ user_id: string }>(
    "select user_id from comments where id = ? and video_id = ?",
    commentId,
    videoId,
  );
  if (!row) throw new HttpError(404, "not_found");
  if (row.user_id !== user.id) throw new HttpError(403, "not_allowed");
  run("delete from comments where id = ?", commentId);
  return json({ ok: true });
}

export async function updateChannel(request: Request) {
  const user = requireUser(request);
  const input = await body(request);
  const name = text(input.name, 40);
  if (!name) throw new HttpError(400, "name_required");
  const old = get<{ avatar: string | null }>("select avatar from channels where user_id = ?", user.id)?.avatar ?? null;
  const avatar = input.avatar ? ownUpload(user.id, input.avatar, "avatar") : old;
  run("update channels set name = ?, about = ?, avatar = ? where user_id = ?", name, text(input.about, 1000, true), avatar, user.id);
  if (avatar !== old) await removeFile(old);
  return json({ ok: true });
}
