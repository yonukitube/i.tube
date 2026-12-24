import { createReadStream } from "node:fs";
import { open, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { currentUser, newId, requireUser } from "./auth";
import { all, FILES_DIR, get, run } from "./db";
import { HttpError, json } from "./http";

const maxVideo = (Number(process.env.ITUBE_MAX_VIDEO_MB) || 1024) * 1024 * 1024;
const maxImage = 5 * 1024 * 1024;

type Kind = "video" | "thumb" | "avatar";

/** Decides the type from the file's first bytes; the client's name and mime are never trusted. */
function sniff(head: Buffer, kind: Kind): [ext: string, mime: string] | null {
  const ascii = (from: number, to: number) => head.toString("latin1", from, to);
  if (kind === "video") {
    if (ascii(4, 8) === "ftyp") return ["mp4", "video/mp4"];
    if (head.readUInt32BE(0) === 0x1a45dfa3) return ["webm", "video/webm"];
    if (ascii(0, 4) === "OggS") return ["ogv", "video/ogg"];
    return null;
  }
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return ["jpg", "image/jpeg"];
  if (ascii(1, 4) === "PNG") return ["png", "image/png"];
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return ["webp", "image/webp"];
  if (ascii(0, 4) === "GIF8") return ["gif", "image/gif"];
  return null;
}

export async function removeFile(file: string | null | undefined) {
  if (!file) return;
  run("delete from uploads where file = ?", file);
  await rm(join(FILES_DIR, file), { force: true });
}

/** Drop uploads older than a day that nothing ever used. */
async function sweep() {
  const stale = all<{ file: string }>(
    `select file from uploads where created < ? and file not in (select file from videos)
     and file not in (select thumb from videos where thumb is not null)
     and file not in (select avatar from channels where avatar is not null)`,
    Date.now() - 24 * 60 * 60 * 1000,
  );
  for (const row of stale) await removeFile(row.file);
}

export async function upload(request: Request) {
  const user = requireUser(request);
  const kind = new URL(request.url).searchParams.get("kind") as Kind;
  if (!["video", "thumb", "avatar"].includes(kind) || !request.body) throw new HttpError(400, "bad_request");
  const max = kind === "video" ? maxVideo : maxImage;
  await sweep();
  const id = newId();
  const temp = join(FILES_DIR, `${id}.part`);
  const handle = await open(temp, "w");
  let size = 0;
  let head = Buffer.alloc(0);
  try {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > max) throw new HttpError(413, "too_large");
      if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16)]);
      await handle.write(chunk);
    }
    const type = head.length >= 12 ? sniff(head, kind) : null;
    if (!type) throw new HttpError(415, "bad_type");
    const file = `${id}.${type[0]}`;
    await rename(temp, join(FILES_DIR, file));
    run("insert into uploads (file, user_id, kind, mime, created) values (?, ?, ?, ?, ?)", file, user.id, kind, type[1], Date.now());
    return json({ file });
  } finally {
    await handle.close();
    await rm(temp, { force: true });
  }
}

/** Serves media with Range support. Files of private videos go to their owner only. */
export async function media(request: Request, file: string) {
  if (!/^[\w-]+\.[a-z0-9]+$/.test(file)) throw new HttpError(404, "not_found");
  const row = get<{ user_id: string; mime: string }>("select user_id, mime from uploads where file = ?", file);
  if (!row) throw new HttpError(404, "not_found");
  const isPublic =
    get("select 1 from videos where (file = ? or thumb = ?) and visibility = 'public'", file, file) ||
    get("select 1 from channels where avatar = ?", file);
  if (!isPublic && currentUser(request)?.id !== row.user_id) throw new HttpError(404, "not_found");

  const path = join(FILES_DIR, file);
  const { size } = await stat(path);
  const headers: Record<string, string> = {
    "content-type": row.mime,
    "accept-ranges": "bytes",
    "x-content-type-options": "nosniff",
    "cache-control": isPublic ? "public, max-age=300" : "private, no-store",
  };
  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else start = Math.max(0, size - Number(range[2]));
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    status = 206;
    headers["content-range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["content-length"] = String(end - start + 1);
  const stream = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
  return new Response(stream, { status, headers });
}
