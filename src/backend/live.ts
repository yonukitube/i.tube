import { currentUser, newId, requireUser } from "./auth";
import { get } from "./db";
import { body, HttpError, json, limit, text } from "./http";

/**
 * Live streaming: video travels browser-to-browser over WebRTC; this module only
 * relays the handshake and the chat. State is in memory (one server process).
 */
type Signal = { from: string; data: unknown };
type Stream = {
  id: string;
  ownerId: string;
  title: string;
  mode: "camera" | "screen";
  createdAt: number;
  hostSeen: number;
  onAir: boolean;
  viewers: Map<string, { seen: number; queue: Signal[] }>;
  hostQueue: Signal[];
  chat: { id: number; name: string; text: string }[];
  chatSeq: number;
};

const HOST_TIMEOUT = 90_000; // hidden tabs may only wake once a minute
const VIEWER_TIMEOUT = 20_000;
const MAX_VIEWERS = 30;

const holder = globalThis as typeof globalThis & { __itubeLive__?: Map<string, Stream> };
const streams = (holder.__itubeLive__ ??= new Map<string, Stream>());

function prune() {
  const now = Date.now();
  for (const stream of streams.values()) {
    if (now - stream.hostSeen > HOST_TIMEOUT) streams.delete(stream.id);
    for (const [id, viewer] of stream.viewers) {
      if (now - viewer.seen > VIEWER_TIMEOUT) {
        stream.viewers.delete(id);
        stream.hostQueue.push({ from: id, data: { type: "leave" } });
      }
    }
  }
}

function find(id: string) {
  prune();
  const stream = streams.get(id);
  if (!stream) throw new HttpError(404, "stream_ended");
  return stream;
}

function channelName(userId: string) {
  return get<{ name: string }>("select name from channels where user_id = ?", userId)?.name ?? "iTube";
}

const view = (stream: Stream, viewerId: string | undefined) => ({
  id: stream.id,
  title: stream.title,
  mode: stream.mode,
  channelId: stream.ownerId,
  channelName: channelName(stream.ownerId),
  onAir: stream.onAir,
  viewers: stream.viewers.size,
  isHost: stream.ownerId === viewerId,
});

export function list(request: Request) {
  prune();
  const me = currentUser(request)?.id;
  return json({ streams: [...streams.values()].filter((s) => s.onAir || s.ownerId === me).map((s) => view(s, me)) });
}

export async function create(request: Request) {
  const user = requireUser(request);
  limit(`live:${user.id}`, 30);
  const input = await body(request);
  const title = text(input.title, 100);
  if (!title) throw new HttpError(400, "title_required");
  for (const [id, stream] of streams) if (stream.ownerId === user.id) streams.delete(id);
  const stream: Stream = {
    id: newId(),
    ownerId: user.id,
    title,
    mode: input.mode === "screen" ? "screen" : "camera",
    createdAt: Date.now(),
    hostSeen: Date.now(),
    onAir: false,
    viewers: new Map(),
    hostQueue: [],
    chat: [],
    chatSeq: 0,
  };
  streams.set(stream.id, stream);
  return json({ id: stream.id });
}

export function info(request: Request, id: string) {
  return json(view(find(id), currentUser(request)?.id));
}

function requireHost(request: Request, stream: Stream) {
  if (requireUser(request).id !== stream.ownerId) throw new HttpError(403, "not_allowed");
}

export async function action(request: Request, id: string, name: string) {
  const stream = find(id);
  if (name === "start") {
    requireHost(request, stream);
    stream.onAir = true;
    stream.hostSeen = Date.now();
    stream.viewers.clear(); // viewers re-join and get a fresh offer
    stream.hostQueue = [];
    return json({ ok: true });
  }
  if (name === "end") {
    requireHost(request, stream);
    streams.delete(id);
    return json({ ok: true });
  }
  if (name === "join") {
    if (stream.viewers.size >= MAX_VIEWERS) throw new HttpError(429, "stream_full");
    const peer = newId() + newId();
    stream.viewers.set(peer, { seen: Date.now(), queue: [] });
    stream.hostQueue.push({ from: peer, data: { type: "join" } });
    return json({ peer });
  }
  const input = await body(request);
  if (name === "chat") {
    const user = requireUser(request);
    limit(`chat:${user.id}`, 30, 60_000);
    const message = text(input.message, 300);
    if (message) {
      stream.chat.push({ id: ++stream.chatSeq, name: channelName(user.id), text: message });
      if (stream.chat.length > 150) stream.chat.shift();
    }
    return json({ ok: true });
  }
  // signal + poll: the host is proven by its session, a viewer by its unguessable peer id.
  const peer = text(input.peer, 60);
  const isHost = peer === "host";
  if (isHost) requireHost(request, stream);
  const viewer = isHost ? undefined : stream.viewers.get(peer);
  if (name === "signal") {
    if (JSON.stringify(input.data ?? null).length > 100_000) throw new HttpError(413, "too_large");
    if (isHost) stream.viewers.get(text(input.to, 60))?.queue.push({ from: "host", data: input.data });
    else if (viewer && stream.hostQueue.length < 2000) stream.hostQueue.push({ from: peer, data: input.data });
    return json({ ok: true });
  }
  if (name === "poll") {
    let signals: Signal[] = [];
    if (isHost) {
      stream.hostSeen = Date.now();
      signals = stream.hostQueue.splice(0);
    } else if (viewer) {
      viewer.seen = Date.now();
      signals = viewer.queue.splice(0);
    }
    const after = Number(input.after) || 0;
    return json({
      signals,
      rejoin: !isHost && !viewer,
      onAir: stream.onAir,
      viewers: stream.viewers.size,
      chat: stream.chat.filter((item) => item.id > after),
    });
  }
  throw new HttpError(404, "not_found");
}
