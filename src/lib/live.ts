import { api } from "@/lib/api";
import { defaultIceServers } from "@/lib/multiplayer";

type Signal = {
  from: string;
  data: { type: "join" | "leave" | "offer" | "answer" | "ice"; sdp?: string; candidate?: RTCIceCandidateInit };
};
export type ChatLine = { id: number; name: string; text: string };
type Poll = { signals: Signal[]; rejoin: boolean; onAir: boolean; viewers: number; chat: ChatLine[] };
export type LiveState = { onAir: boolean; viewers: number };

type Events = {
  onState: (state: LiveState) => void;
  onChat: (lines: ChatLine[]) => void;
  onEnded: () => void;
};

type Link = { pc: RTCPeerConnection; waiting: RTCIceCandidateInit[] };

function connection(send: (data: Signal["data"]) => void): Link {
  const pc = new RTCPeerConnection({ iceServers: defaultIceServers() });
  pc.onicecandidate = (event) => {
    if (event.candidate) send({ type: "ice", candidate: event.candidate.toJSON() });
  };
  return { pc, waiting: [] };
}

/** Candidates can arrive before the description they belong to. */
async function addCandidate(link: Link, candidate: RTCIceCandidateInit) {
  if (link.pc.remoteDescription) await link.pc.addIceCandidate(candidate);
  else link.waiting.push(candidate);
}

async function setRemote(link: Link, type: "offer" | "answer", sdp: string) {
  await link.pc.setRemoteDescription({ type, sdp });
  for (const candidate of link.waiting.splice(0)) await link.pc.addIceCandidate(candidate);
}

function pollLoop(id: string, peer: () => string, events: Events, handle: (poll: Poll) => Promise<void>) {
  let stopped = false;
  let after = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      const poll = await api<Poll>("POST", `live/${id}/poll`, { peer: peer(), after });
      if (stopped) return;
      if (poll.chat.length) {
        after = poll.chat[poll.chat.length - 1].id;
        events.onChat(poll.chat);
      }
      events.onState(poll);
      await handle(poll);
    } catch (problem) {
      if ((problem as { code?: string }).code === "stream_ended") {
        events.onEnded();
        return;
      }
      console.warn("live poll", problem);
    }
    if (!stopped) setTimeout(() => void tick(), 1000);
  };
  void tick();
  return () => {
    stopped = true;
  };
}

/** Sends the local camera/screen to every viewer that joins. */
export function hostStream(id: string, media: MediaStream, events: Events) {
  const links = new Map<string, Link>();
  const send = (to: string, data: Signal["data"]) =>
    void api("POST", `live/${id}/signal`, { peer: "host", to, data }).catch(() => undefined);
  const stop = pollLoop(id, () => "host", events, async (poll) => {
    for (const { from, data } of poll.signals) {
      try {
        if (data.type === "join") {
          const link = connection((out) => send(from, out));
          links.set(from, link);
          for (const track of media.getTracks()) link.pc.addTrack(track, media);
          await link.pc.setLocalDescription(await link.pc.createOffer());
          send(from, { type: "offer", sdp: link.pc.localDescription!.sdp });
        }
        const link = links.get(from);
        if (!link) continue;
        if (data.type === "answer" && data.sdp) await setRemote(link, "answer", data.sdp);
        if (data.type === "ice" && data.candidate) await addCandidate(link, data.candidate);
        if (data.type === "leave") {
          link.pc.close();
          links.delete(from);
        }
      } catch (problem) {
        console.warn("live host", problem);
      }
    }
  });
  return () => {
    stop();
    for (const link of links.values()) link.pc.close();
  };
}

export function watchStream(id: string, onMedia: (media: MediaStream) => void, events: Events) {
  let peer = "";
  let link: Link | null = null;
  let joining = false;
  const send = (data: Signal["data"]) =>
    void api("POST", `live/${id}/signal`, { peer, data }).catch(() => undefined);
  const stop = pollLoop(id, () => peer, events, async (poll) => {
    if (!poll.onAir) return;
    if (poll.rejoin) {
      if (joining) return;
      joining = true;
      link?.pc.close();
      link = null;
      try {
        peer = (await api<{ peer: string }>("POST", `live/${id}/join`)).peer;
      } finally {
        joining = false;
      }
      return;
    }
    for (const { data } of poll.signals) {
      try {
        if (data.type === "offer" && data.sdp) {
          const early = link && !link.pc.remoteDescription ? link.waiting : [];
          link?.pc.close();
          link = connection(send);
          link.waiting.push(...early);
          link.pc.ontrack = (event) => onMedia(event.streams[0]);
          await setRemote(link, "offer", data.sdp);
          await link.pc.setLocalDescription(await link.pc.createAnswer());
          send({ type: "answer", sdp: link.pc.localDescription!.sdp });
        }
        if (data.type === "ice" && data.candidate) {
          link ??= connection(send);
          await addCandidate(link, data.candidate);
        }
      } catch (problem) {
        console.warn("live viewer", problem);
      }
    }
  });
  return () => {
    stop();
    link?.pc.close();
  };
}
