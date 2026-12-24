import * as auth from "./auth";
import * as files from "./files";
import { HttpError, json } from "./http";
import * as live from "./live";
import * as videos from "./videos";

export async function handle(request: Request) {
  try {
    const parts = new URL(request.url).pathname.split("/api/")[1]?.split("/") ?? [];
    const [a, b, c] = parts;
    const method = request.method;
    const read = method === "GET" || method === "HEAD";
    // Cross-site pages cannot set a custom header without a CORS preflight, which we never grant.
    if (!read && request.headers.get("x-itube") !== "1") throw new HttpError(403, "not_allowed");

    if (read) {
      if (a === "me") return auth.me(request);
      if (a === "catalog") return videos.catalog(request);
      if (a === "media" && b) return await files.media(request, b);
      if (a === "live") return b ? live.info(request, b) : live.list(request);
    }
    if (method === "POST") {
      if (a === "register") return await auth.register(request);
      if (a === "login") return await auth.login(request);
      if (a === "verify") return await auth.verifyCode(request);
      if (a === "logout") return auth.logout(request);
      if (a === "videos") return b && c === "view" ? videos.addView(b) : await videos.createVideo(request);
      if (a === "live") return b && c ? await live.action(request, b, c) : await live.create(request);
    }
    if (method === "PUT" && a === "upload") return await files.upload(request);
    if (method === "PATCH" && a === "videos" && b) return await videos.updateVideo(request, b);
    if (method === "PATCH" && a === "channel") return await videos.updateChannel(request);
    if (method === "DELETE" && a === "videos" && b) return await videos.deleteVideo(request, b);
    throw new HttpError(404, "not_found");
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.code }, error.status);
    console.error("[itube]", error);
    return json({ error: "server" }, 500);
  }
}
