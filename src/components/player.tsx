import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Settings,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Video } from "@/data/catalog";
import { formatDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

type PlayerProps = {
  video: Video;
  startAt: number;
  autoplayNext: boolean;
  onAutoplayNext: (value: boolean) => void;
  onProgress: (seconds: number) => void;
  onEndedAdvance: () => void;
  theater: boolean;
  onTheater: () => void;
  onPrev?: () => void;
  onNext?: () => void;
};

function lockLandscape() {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: "landscape") => Promise<void>;
  };
  return orientation?.lock?.("landscape");
}

type Zone = "left" | "right" | "center";

export function Player({
  video,
  startAt,
  autoplayNext,
  onAutoplayNext,
  onProgress,
  onEndedAdvance,
  theater,
  onTheater,
  onPrev,
  onNext,
}: PlayerProps) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number>(0);
  const holdTimer = useRef<number>(0);
  const lastTap = useRef(0);
  const lastZone = useRef<Zone>("center");
  const holding = useRef(false);
  const rateBeforeHold = useRef(1);
  const sought = useRef(false);
  const startRef = useRef(startAt);
  startRef.current = startAt;

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(video.duration);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [forcedMute, setForcedMute] = useState(false);
  const [rate, setRate] = useState(1);
  const [controls, setControls] = useState(true);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState(false);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState(6);
  const [fs, setFs] = useState(false);
  const [tilted, setTilted] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [boost, setBoost] = useState(false);
  const [flash, setFlash] = useState<10 | -10 | 0>(0);
  const [hydrated, setHydrated] = useState(() => useLibrary.persist.hasHydrated());

  useEffect(() => {
    sought.current = false;
    setForcedMute(false);
    setBoost(false);
    setFlash(0);
    setTilted(false);
  }, [video.id, attempt]);

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    setError(false);
    setEnded(false);
    setPlaying(false);
    setTime(0);
    const onMeta = () => {
      if (Number.isFinite(media.duration)) setDuration(media.duration);
    };
    const onTime = () => {
      setTime(media.currentTime);
      if (media.buffered.length) setBuffered(media.buffered.end(media.buffered.length - 1));
    };
    const onPlay = () => {
      setPlaying(true);
      setEnded(false);
    };
    const onPause = () => setPlaying(false);
    const onEnd = () => {
      setPlaying(false);
      setEnded(true);
      setCountdown(6);
      setControls(true);
    };
    const onErr = () => setError(true);
    media.addEventListener("loadedmetadata", onMeta);
    media.addEventListener("timeupdate", onTime);
    media.addEventListener("play", onPlay);
    media.addEventListener("pause", onPause);
    media.addEventListener("ended", onEnd);
    media.addEventListener("error", onErr);
    return () => {
      media.removeEventListener("loadedmetadata", onMeta);
      media.removeEventListener("timeupdate", onTime);
      media.removeEventListener("play", onPlay);
      media.removeEventListener("pause", onPause);
      media.removeEventListener("ended", onEnd);
      media.removeEventListener("error", onErr);
    };
  }, [video.id, video.src, video.duration, attempt]);

  useEffect(() => useLibrary.persist.onFinishHydration(() => setHydrated(true)), []);

  useEffect(() => {
    const media = mediaRef.current;
    if (media) media.muted = muted;
  }, [muted, video.id, attempt]);

  useEffect(() => {
    const media = mediaRef.current;
    if (!hydrated || !media || sought.current) return;
    let started = false;
    const begin = () => {
      if (started || sought.current) return;
      if (!Number.isFinite(media.duration) || media.duration <= 0) return;
      const at = startRef.current;
      if (at > 4 && at < media.duration * 0.9) media.currentTime = at;
      sought.current = true;
      started = true;
      setDuration(media.duration);
      const phone = window.matchMedia("(pointer: coarse)").matches;
      if (phone) {
        media.muted = true;
        setMuted(true);
        setForcedMute(true);
      }
      void media.play().catch(async () => {
        media.muted = true;
        setMuted(true);
        setForcedMute(true);
        try {
          await media.play();
        } catch {
          setPlaying(false);
        }
      });
    };
    begin();
    media.addEventListener("loadedmetadata", begin);
    return () => media.removeEventListener("loadedmetadata", begin);
  }, [hydrated, startAt, video.id, attempt]);

  useEffect(() => {
    if (!playing) {
      setControls(true);
      return;
    }
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControls(false), 1500);
  }, [playing, video.id]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const media = mediaRef.current;
      if (media && !media.paused && media.currentTime > 0) onProgress(media.currentTime);
    }, 2000);
    return () => window.clearInterval(id);
  }, [onProgress, video.id]);

  useEffect(() => {
    if (!ended || !autoplayNext) return;
    if (countdown <= 0) {
      onEndedAdvance();
      return;
    }
    const id = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [ended, autoplayNext, countdown, onEndedAdvance]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const media = mediaRef.current;
      if (!media) return;
      if (event.key === " " || event.key === "k") {
        event.preventDefault();
        void toggle();
      } else if (event.key === "ArrowRight") {
        nudge(10);
      } else if (event.key === "ArrowLeft") {
        nudge(-10);
      } else if (event.key === "f") {
        void toggleFs();
      } else if (event.key === "m") {
        setMuted((value) => !value);
        setForcedMute(false);
      } else if (event.key === "t") {
        onTheater();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const media = mediaRef.current;
    if (media) media.volume = volume;
  }, [volume]);

  useEffect(() => {
    const media = mediaRef.current;
    if (media && !holding.current) media.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    const sync = () => {
      const active = document.fullscreenElement === boxRef.current;
      setFs(active);
      if (!active) {
        setTilted(false);
        try {
          screen.orientation?.unlock();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(hideTimer.current);
    window.clearTimeout(holdTimer.current);
  }, []);

  function reveal() {
    // A tap should reveal the controls, never toggle them closed. Some mobile
    // browsers synthesize mouse events after pointer events; treating those as
    // a second tap used to make the controls disappear almost immediately.
    setControls(true);
    window.clearTimeout(hideTimer.current);
    const media = mediaRef.current;
    if (media && !media.paused) {
      hideTimer.current = window.setTimeout(() => setControls(false), 1500);
    }
  }

  function nudge(delta: number) {
    const media = mediaRef.current;
    if (!media) return;
    const limit = Number.isFinite(media.duration) ? media.duration : duration;
    media.currentTime = Math.min(limit || 0, Math.max(0, media.currentTime + delta));
    setTime(media.currentTime);
    setFlash(delta > 0 ? 10 : -10);
    window.setTimeout(() => setFlash(0), 600);
  }

  async function toggle() {
    const media = mediaRef.current;
    if (!media) return;
    if (media.paused) {
      try {
        await media.play();
      } catch {
        setError(true);
      }
    } else media.pause();
  }

  function releaseBoost() {
    window.clearTimeout(holdTimer.current);
    if (!holding.current) return;
    holding.current = false;
    const media = mediaRef.current;
    if (media) media.playbackRate = rateBeforeHold.current || rate;
    setBoost(false);
  }

  function zoneOf(event: React.PointerEvent): Zone {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return "center";
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.38) return "left";
    if (x > 0.62) return "right";
    return "center";
  }

  function onGestureDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    holding.current = false;
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const media = mediaRef.current;
      if (!media || media.paused) return;
      holding.current = true;
      rateBeforeHold.current = media.playbackRate || rate;
      media.playbackRate = 2;
      setBoost(true);
    }, 280);
  }

  function onGestureUp(event: React.PointerEvent<HTMLDivElement>) {
    window.clearTimeout(holdTimer.current);
    if (holding.current) {
      releaseBoost();
      return;
    }
    const zone = zoneOf(event);
    const now = performance.now();
    if (now - lastTap.current < 300 && lastZone.current === zone && zone !== "center") {
        lastTap.current = 0;
      nudge(zone === "right" ? 10 : -10);
      return;
    }
    lastTap.current = now;
    lastZone.current = zone;
    if (forcedMute) {
      setMuted(false);
      setForcedMute(false);
      const media = mediaRef.current;
      if (media) media.muted = false;
    }
    // Reveal immediately. Do not invert the current visibility state: a
    // synthesized follow-up event on touch devices must not close the menu.
    reveal();
  }

  async function toggleFs() {
    const box = boxRef.current;
    if (!box) return;
    if (document.fullscreenElement || tilted) {
      setTilted(false);
      try {
        screen.orientation?.unlock();
      } catch {
        // ignore
      }
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setFs(false);
      return;
    }
    const phone = window.matchMedia("(pointer: coarse)").matches;
    let entered = false;
    let locked = false;
    try {
      if (box.requestFullscreen) {
        const pending = box.requestFullscreen();
        const lock = lockLandscape()?.then(
          () => {
            locked = true;
          },
          () => undefined,
        );
        await pending;
        entered = true;
        setFs(true);
        await lock;
      }
    } catch {
      entered = false;
      setFs(false);
    }
    if (!entered && phone) {
      setTilted(true);
      setFs(true);
      setControls(true);
      return;
    }
    if (entered && !locked && phone && window.matchMedia("(orientation: portrait)").matches) {
      try {
        await lockLandscape();
      } catch {
        // Fullscreen is up; the browser refused to rotate the device.
      }
    }
  }

  function scrub(clientX: number, target: HTMLDivElement) {
    const media = mediaRef.current;
    if (!media || !duration) return;
    const rect = target.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    media.currentTime = ratio * duration;
    setTime(media.currentTime);
  }

  const played = duration ? (time / duration) * 100 : 0;
  const buff = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const showChrome = controls || !playing || ended || settings;

  return (
    <div
      ref={boxRef}
      dir="ltr"
      className={`player-stage relative aspect-video overflow-hidden bg-black ${tilted ? "force-landscape" : ""}`}
      onMouseMove={reveal}
    >
      <video
        key={`${video.id}-${attempt}`}
        ref={mediaRef}
        className="pointer-events-none h-full w-full object-contain"
        poster={video.thumb || undefined}
        src={video.src}
        playsInline
        autoPlay
        preload="auto"
      />
      {!error && !ended ? (
        <div
          className="absolute inset-0 z-[1]"
          onPointerDown={onGestureDown}
          onPointerUp={onGestureUp}
          onPointerCancel={releaseBoost}
          onContextMenu={(event) => event.preventDefault()}
        />
      ) : null}
      {flash !== 0 ? (
        <div
          className={`pointer-events-none absolute inset-y-0 z-[2] flex w-2/5 items-center justify-center bg-white/15 text-2xl font-medium ${
            flash > 0 ? "end-0" : "start-0"
          }`}
        >
          <span className="flex items-center gap-2 rounded-full bg-black/55 px-4 py-2">
            {flash > 0 ? <RotateCw className="size-6" /> : <RotateCcw className="size-6" />}
            {flash > 0 ? "+10" : "−10"}
          </span>
        </div>
      ) : null}
      {boost ? (
        <div className="pointer-events-none absolute top-4 left-1/2 z-[2] -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-sm font-medium">
          2×
        </div>
      ) : null}
      {forcedMute && playing ? (
        <button
          type="button"
          className="absolute start-3 top-3 z-[3] rounded-full bg-fg px-3 py-2 text-xs font-medium text-bg"
          onClick={() => {
            setMuted(false);
            setForcedMute(false);
          }}
        >
          {t.unmute}
        </button>
      ) : null}
      {error ? (
        <div className="absolute inset-0 z-[3] grid place-items-center bg-black/80 p-6 text-center">
          <div>
            <p className="text-sm text-fg">{t.playerError}</p>
            <button
              type="button"
              className="mt-4 rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg"
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t.retry}
            </button>
          </div>
        </div>
      ) : null}
      {ended && !error ? (
        <div className="absolute inset-0 z-[3] grid place-items-center bg-black/75 p-6 text-center">
          <div>
            <p className="text-sm text-muted">
              {t.ended} <span className="tabular-nums text-fg">{autoplayNext ? countdown : "—"}</span>
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg" onClick={onEndedAdvance}>
                {t.playNow}
              </button>
              <button
                type="button"
                className="rounded-full bg-surface px-4 py-2 text-sm font-medium"
                onClick={() => {
                  setEnded(false);
                  const media = mediaRef.current;
                  if (media) {
                    media.currentTime = 0;
                    void media.play();
                  }
                }}
              >
                {t.cancel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div
        className={`absolute inset-x-0 bottom-0 z-[3] bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-10 transition-opacity ${
          showChrome ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div
          className="group/bar relative mb-2 h-1 cursor-pointer rounded-full bg-white/30"
          onPointerDown={(event) => {
            event.stopPropagation();
            const target = event.currentTarget;
            target.setPointerCapture(event.pointerId);
            scrub(event.clientX, target);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event.clientX, event.currentTarget);
          }}
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: `${buff}%` }} />
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${played}%` }} />
        </div>
        <div className="flex items-center gap-0.5 text-fg">
          <IconButton label={t.previous} disabled={!onPrev} onClick={() => onPrev?.()}>
            <SkipBack className="size-5" />
          </IconButton>
          <IconButton label={playing ? "Pause" : "Play"} onClick={() => void toggle()}>
            {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
          </IconButton>
          <IconButton label={t.nextVideo} disabled={!onNext} onClick={() => onNext?.()}>
            <SkipForward className="size-5" />
          </IconButton>
          <IconButton
            label={muted || volume === 0 ? "Unmute" : "Mute"}
            onClick={() => {
              setForcedMute(false);
              setMuted((value) => !value);
            }}
          >
            {muted || volume === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </IconButton>
          <input
            className="vol-range hidden w-20 sm:block"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            aria-label="Volume"
            onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              setMuted(next === 0);
              setForcedMute(false);
            }}
          />
          <span className="ms-1 text-xs tabular-nums text-fg">
            {formatDuration(time)} / {formatDuration(duration)}
          </span>
          <span className="flex-1" />
          <label className="me-1 hidden items-center gap-2 text-xs text-fg sm:flex">
            <input type="checkbox" checked={autoplayNext} onChange={(event) => onAutoplayNext(event.target.checked)} />
            {t.autoplay}
          </label>
          <div className="relative">
            <IconButton label="Settings" onClick={() => setSettings((value) => !value)}>
              <Settings className="size-5" />
            </IconButton>
            {settings ? (
              <div className="absolute bottom-11 end-0 z-10 w-36 rounded-lg bg-elevated p-1 text-sm shadow-lg">
                {RATES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`block w-full rounded-md px-3 py-2 text-start tabular-nums hover:bg-hover ${rate === item ? "text-accent" : ""}`}
                    onClick={() => {
                      setRate(item);
                      const media = mediaRef.current;
                      if (media) media.playbackRate = item;
                      setSettings(false);
                    }}
                  >
                    {item === 1 ? "1x" : `${item}x`}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <IconButton label="Theater" onClick={onTheater}>
            {theater ? <Minimize className="size-5" /> : <RectangleHorizontal className="size-5" />}
          </IconButton>
          <IconButton
            label="Picture in picture"
            onClick={() => {
              const media = mediaRef.current;
              if (media && document.pictureInPictureEnabled) void media.requestPictureInPicture().catch(() => undefined);
            }}
          >
            <PictureInPicture2 className="size-5" />
          </IconButton>
          <IconButton label="Fullscreen" onClick={() => void toggleFs()}>
            {fs || tilted ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function IconButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className="grid size-11 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
