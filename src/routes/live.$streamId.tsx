import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { primary, secondary } from "@/components/modal";
import { Shell } from "@/components/shell";
import { api } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { hostStream, watchStream, type ChatLine, type LiveState } from "@/lib/live";
import { useSite } from "@/lib/site-store";

function captureError(t: ReturnType<typeof useI18n>["t"], mode: "camera" | "screen", problem: unknown) {
  const name = problem instanceof DOMException ? problem.name : problem instanceof Error ? problem.name : "";
  const message = problem instanceof Error ? problem.message : "";
  const insecure = !window.isSecureContext || name === "SecurityError" || /secure context|https|localhost/i.test(message);
  if (mode === "camera") {
    if (name === "NotAllowedError") return t.screenDenied;
    return insecure ? t.screenInsecure : t.mediaError;
  }
  if (insecure) return t.screenInsecure;
  if (name === "NotAllowedError" || name === "AbortError") return t.screenDenied;
  if (name === "NotSupportedError" || name === "TypeError" || !navigator.mediaDevices?.getDisplayMedia) return t.screenUnsupported;
  return t.screenUnsupported;
}

async function capture(mode: "camera" | "screen") {
  const devices = navigator.mediaDevices;
  if (!devices) throw new DOMException("mediaDevices missing", "NotSupportedError");
  if (mode === "camera") {
    return devices.getUserMedia({ video: { facingMode: "user" }, audio: true });
  }
  if (typeof devices.getDisplayMedia !== "function") {
    throw new DOMException("getDisplayMedia missing", "NotSupportedError");
  }
  const mobile = window.matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  // Screen audio is desktop-only. Asking for it on a phone rejects the whole capture
  // and used to be reported as "use HTTPS", even when the page already was HTTPS.
  if (!mobile) {
    try {
      return await devices.getDisplayMedia({ video: true, audio: true });
    } catch (problem) {
      const name = problem instanceof DOMException ? problem.name : "";
      if (name === "NotAllowedError" || name === "AbortError") throw problem;
    }
  }
  return devices.getDisplayMedia({ video: true });
}

export const Route = createFileRoute("/live/$streamId")({
  component: StreamPage,
});

type Info = LiveState & { title: string; mode: "camera" | "screen"; channelId: string; channelName: string; isHost: boolean };

function StreamPage() {
  const { streamId } = Route.useParams();
  return <Stream key={streamId} id={streamId} />;
}

function Stream({ id }: { id: string }) {
  const { t } = useI18n();
  const user = useSite((state) => state.user);
  const loaded = useSite((state) => state.loaded);
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<LiveState>({ onAir: false, viewers: 0 });
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [ended, setEnded] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [muted, setMuted] = useState(true);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const alive = useRef(true);

  const events = useRef({
    onState: (next: LiveState) => setState(next),
    onChat: (lines: ChatLine[]) => setChat((old) => [...old, ...lines.filter((l) => !old.some((o) => o.id === l.id))].slice(-150)),
    onEnded: () => setEnded(true),
  }).current;

  const stopBroadcast = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    void api<Info>("GET", `live/${id}`)
      .then((result) => !cancelled && setInfo(result))
      .catch(() => !cancelled && setEnded(true));
    return () => {
      cancelled = true;
    };
  }, [id, loaded, user?.id]);

  const viewer = info !== null && !info.isHost;
  useEffect(() => {
    if (!viewer) return;
    return watchStream(
      id,
      (media) => {
        if (video.current && video.current.srcObject !== media) {
          video.current.srcObject = media;
          void video.current.play().catch(() => undefined);
        }
      },
      events,
    );
  }, [id, viewer, events]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopBroadcast();
    };
  }, [stopBroadcast]);

  async function start() {
    if (!info) return;
    setError("");
    let media: MediaStream;
    try {
      media = await capture(info.mode);
    } catch (problem) {
      return setError(captureError(t, info.mode, problem));
    }
    try {
      if (!alive.current) throw new Error("left");
      await api("POST", `live/${id}/start`);
    } catch (problem) {
      media.getTracks().forEach((track) => track.stop());
      return setError(errorText(t, problem));
    }
    if (video.current) video.current.srcObject = media;
    const close = hostStream(id, media, events);
    // Leaving the page must end the stream and release the camera.
    cleanup.current = () => {
      close();
      media.getTracks().forEach((track) => track.stop());
      void api("POST", `live/${id}/end`).catch(() => undefined);
    };
    media.getVideoTracks()[0]?.addEventListener("ended", () => {
      stopBroadcast();
      setEnded(true);
    });
    setBroadcasting(true);
  }

  if (ended) {
    return (
      <Shell>
        <div className="py-16 text-center">
          <p>{t.streamEnded}</p>
          <Link to="/live" className={`mt-4 inline-block ${primary}`}>{t.back}</Link>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto grid max-w-[1600px] gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
            <video ref={video} autoPlay playsInline muted={info?.isHost || muted} controls={viewer} className="h-full w-full object-contain" onVolumeChange={(e) => !info?.isHost && setMuted(e.currentTarget.muted)} />
            {viewer && !state.onAir ? (
              <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">{t.waitingHost}</p>
            ) : null}
            {viewer && state.onAir && muted ? (
              <button type="button" className={`absolute start-3 top-3 ${primary}`} onClick={() => setMuted(false)}>{t.unmute}</button>
            ) : null}
          </div>
          <h1 className="mt-3 text-xl font-medium">{info?.title}</h1>
          {info ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Link to="/channel/$channelId" params={{ channelId: info.channelId }} className="text-sm font-medium">{info.channelName}</Link>
              <span className="text-sm text-muted">
                <span className="tabular-nums">{state.viewers}</span> {t.watching}
              </span>
              {info.isHost ? (
                <span className="ms-auto flex gap-2">
                  {!broadcasting ? (
                    <button type="button" className={primary} onClick={() => void start()}>{t.startStream}</button>
                  ) : null}
                  <button
                    type="button"
                    className={secondary}
                    onClick={() => {
                      stopBroadcast();
                      if (!broadcasting) void api("POST", `live/${id}/end`).catch(() => undefined);
                      setEnded(true);
                    }}
                  >
                    {t.endStream}
                  </button>
                </span>
              ) : null}
            </div>
          ) : null}
          {error ? <p className="mt-2 text-sm text-accent">{error}</p> : null}
        </div>
        <aside className="flex h-96 flex-col rounded-xl bg-elevated p-3 xl:h-[32rem]">
          <h2 className="text-sm font-medium">{t.chat}</h2>
          <ul className="mt-2 flex min-h-0 flex-1 flex-col-reverse gap-2 overflow-y-auto text-sm">
            {[...chat].reverse().map((line) => (
              <li key={line.id}>
                <span className="font-medium text-muted">{line.name}: </span>
                <bdi>{line.text}</bdi>
              </li>
            ))}
          </ul>
          {user ? (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!draft.trim()) return;
                void api("POST", `live/${id}/chat`, { message: draft })
                  .then(() => setDraft(""))
                  .catch((problem) => setError(errorText(t, problem)));
              }}
            >
              <input value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder={t.chatPh} aria-label={t.chatPh} className="h-10 min-w-0 flex-1 rounded-full bg-bg px-4 text-sm outline-none ring-1 ring-line focus:ring-fg" />
              <button type="submit" className={primary}>{t.send}</button>
            </form>
          ) : (
            <Link to="/account" className="mt-2 text-sm text-muted hover:text-fg">{t.needSignIn}</Link>
          )}
        </aside>
      </div>
    </Shell>
  );
}
