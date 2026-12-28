import * as auth from "./auth";
import * as files from "./files";
import { HttpError, json } from "./http";
import * as live from "./live";
import * as videos from "./videos";

export async function handle(request: Request) {
  try {
    const parts = new URL(request.url).pathname.split("/api/")[1]?.split("/") ?? [];
    const [a, b, c, d] = parts;
    const method = request.method;
    const read = method === "GET" || method === "HEAD";
    // Cross-site pages cannot set a custom header without a CORS preflight, which we never grant.
    if (!read && request.headers.get("x-itube") !== "1") throw new HttpError(403, "not_allowed");

    if (read) {
      if (a === "me") return auth.me(request);
      if (a === "catalog") return videos.catalog(request);
      if (a === "media" && b) return await files.media(request, b);
      if (a === "live") return b ? live.info(request, b) : live.list(request);
      if (a === "videos" && b && c === "comments") return videos.listComments(request, b);
    }
    if (method === "POST") {
      if (a === "register") return await auth.register(request);
      if (a === "login") return await auth.login(request);
      if (a === "verify") return await auth.verifyCode(request);
      if (a === "logout") return auth.logout(request);
      if (a === "videos" && b && c === "comments") return await videos.postComment(request, b);
      if (a === "videos") return b && c === "view" ? videos.addView(b) : await videos.createVideo(request);
      if (a === "live") return b && c ? await live.action(request, b, c) : await live.create(request);
    }
    if (method === "PUT" && a === "upload") return await files.upload(request);
    if (method === "PATCH" && a === "videos" && b) return await videos.updateVideo(request, b);
    if (method === "PATCH" && a === "channel") return await videos.updateChannel(request);
    if (method === "DELETE" && a === "videos" && b && c === "comments" && d) return videos.deleteComment(request, b, d);
    if (method === "DELETE" && a === "videos" && b) return await videos.deleteVideo(request, b);
    throw new HttpError(404, "not_found");
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code }, error.status);
    console.error("[itube]", error);
    const path = new URL(request.url).pathname;
    const isCommentWrite = request.method === "POST" && /^\/api\/videos\/[^/]+\/comments\/?$/.test(path);
    if (isCommentWrite) {
      const message = error instanceof Error ? error.message : String(error);
      if (/SQLITE_READONLY|readonly database/i.test(message)) return json({ error: "comment_storage_readonly" }, 500);
      if (/no such table: comments/i.test(message)) return json({ error: "comment_table_missing" }, 500);
      if (/no such column/i.test(message)) return json({ error: "comment_schema_mismatch" }, 500);
      if (/SQLITE_BUSY|database is locked/i.test(message)) return json({ error: "comment_storage_busy" }, 503);
      if (/FOREIGN KEY constraint failed/i.test(message)) return json({ error: "comment_video_missing" }, 409);
      if (/NOT NULL constraint failed/i.test(message)) return json({ error: "comment_db_not_null" }, 500);
      if (/UNIQUE constraint failed/i.test(message)) return json({ error: "comment_db_unique" }, 500);
      if (/CHECK constraint failed/i.test(message)) return json({ error: "comment_db_check" }, 500);
      if (/database or disk is full/i.test(message)) return json({ error: "comment_storage_full" }, 500);
      if (/disk I\/O error/i.test(message)) return json({ error: "comment_storage_io" }, 500);
      if (/unable to open database file/i.test(message)) return json({ error: "comment_storage_unavailable" }, 500);

      // Keep the raw exception in server logs, but expose a safe machine-readable
      // identifier so the client can report the actual SQLite/runtime error class.
      const details = error && typeof error === "object"
        ? error as { code?: unknown; name?: unknown }
        : {};
      const rawDiagnostic = typeof details.code === "string"
        ? details.code
        : typeof details.name === "string"
          ? details.name
          : "unknown";
      const diagnostic = rawDiagnostic.toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 48) || "unknown";
      return json({ error: `comment_save_failed_${diagnostic}` }, 500);
    }
    return json({ error: "server" }, 500);
  }
}
