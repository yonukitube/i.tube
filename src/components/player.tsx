import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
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
  onPrevCreator?: () => void;
  onNextCreator?: () => void;
  hasPrevCreator?: boolean;
  hasNextCreator?: boolean;
};

export function Player({
  video,
  startAt,
  autoplayNext,
  onAutoplayNext,
  onProgress,
  onEndedAdvance,
  theater,
  onTheater,
  onPrevCreator,
  onNextCreator,
  hasPrevCreator,
  hasNextCreator,
}: PlayerProps) {
  const { t } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number>(0);
  const longPressTimer = useRef<number>(0);
  const lastTap = useRef<{ t: number; x: number }>({ t: 0, x: 0 });
  const holdRate = useRef(1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(video.duration);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [controls, setControls] = useState(true);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState(false);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState(6);
  const [fs, setFs] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [boosting, setBoosting] = useState(false);
  const [hydrated, setHydrated] = useState(() => useLibrary.persist.hasHydrated());
  const sought = useRef(false);
  const startRef = useRef(startAt);
  const autoStarted = useRef(false);
  startRef.current = startAt;

  useEffect(() => {
    sought.current = false;
    autoStarted.current = false;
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
      if (media.buffered.length) {
        setBuffered(media.buffered.end(media.buffered.length - 1));
      }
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
    if (!hydrated || !media || sought.current) return;
    const apply = () => {
      if (sought.current || !Number.isFinite(media.duration) || media.duration <= 0) return;
      const at = startRef.current;
      if (at > 4 && at < media.duration * 0.9) media.currentTime = at;
      sought.current = true;
      setDuration(media.duration);
      if (!autoStarted.current) {
        autoStarted.current = true;
        void media.play().catch(() => undefined);
      }
    };
    apply();
    media.addEventListener("loadedmetadata", apply);
    return () => media.removeEventListener("loadedmetadata", apply);
  }, [hydrated, startAt, video.id, attempt]);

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
        media.currentTime = Math.min(duration, media.currentTime + 10);
      } else if (event.key === "ArrowLeft") {
        media.currentTime = Math.max(0, media.currentTime - 10);
      } else if (event.key === "f") {
        void toggleFs();
      } else if (event.key === "m") {
        setMuted((value) => !value);
      } else if (event.key === "t") {
        onTheater();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const media = mediaRef.current;
    if (media) media.muted = muted;
  }, [muted]);

  useEffect(() => {
    const media = mediaRef.current;
    if (media) media.volume = volume;
  }, [volume]);

  useEffect(() => {
    const media = mediaRef.current;
    if (media && !boosting) media.playbackRate = rate;
  }, [rate, boosting]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setFs(active);
      if (active) {
        try {
          // Prefer landscape when entering fullscreen on mobile.
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (mode: string) => Promise<void>;
          };
          void orientation.lock?.("landscape").catch(() => undefined);
        } catch {
          // not supported
        }
      } else {
        try {
          screen.orientation?.unlock?.();
        } catch {
          // not supported
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  function reveal() {
    setControls(true);
    window.clearTimeout(hideTimer.current);
    if (playing) hideTimer.current = window.setTimeout(() => setControls(false), 2400);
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

  async function toggleFs() {
    const box = boxRef.current;
    if (!box) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      setFs(false);
    } else {
      await box.requestFullscreen();
      setFs(true);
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

  function seekBy(seconds: number) {
    const media = mediaRef.current;
    if (!media) return;
    media.currentTime = Math.min(duration, Math.max(0, media.currentTime + seconds));
    setTime(media.currentTime);
    reveal();
  }

  function handleVideoPointerDown(event: React.PointerEvent) {
    if (event.button !== 0) return;
    const media = mediaRef.current;
    if (!media) return;
    holdRate.current = media.playbackRate;
    longPressTimer.current = window.setTimeout(() => {
      media.playbackRate = 2;
      setBoosting(true);
      setControls(true);
    }, 400);
  }

  function handleVideoPointerUp(event: React.PointerEvent) {
    window.clearTimeout(longPressTimer.current);
    const media = mediaRef.current;
    if (boosting && media) {
      media.playbackRate = holdRate.current || rate;
      setBoosting(false);
      return;
    }
    const now = Date.now();
    const x = event.clientX;
    const box = boxRef.current?.getBoundingClientRect();
    const mid = box ? box.left + box.width / 2 : 0;
    if (now - lastTap.current.t < 320 && Math.abs(x - lastTap.current.x) < 40) {
      // double tap
      if (x >= mid) seekBy(10);
      else seekBy(-10);
      lastTap.current = { t: 0, x: 0 };
      return;
    }
    lastTap.current = { t: now, x };
    // single tap: toggle controls visibility (and play if not started)
    if (!playing && media?.paused) {
      void toggle();
      setControls(true);
    } else {
      setControls((v) => !v);
      if (!controls && playing) {
        window.clearTimeout(hideTimer.current);
        hideTimer.current = window.setTimeout(() => setControls(false), 2400);
      }
    }
  }

  function handleVideoPointerCancel() {
    window.clearTimeout(longPressTimer.current);
    const media = mediaRef.current;
    if (boosting && media) {
      media.playbackRate = holdRate.current || rate;
      setBoosting(false);
    }
  }

  const played = duration ? (time / duration) * 100 : 0;
  const buff = duration ? Math.min(100, (buffered / duration) * 100) : 0;

  return (
    <div
      ref={boxRef}
      dir="ltr"
      className="relative aspect-video overflow-hidden bg-black"
      onMouseMove={reveal}
      onMouseLeave={() => playing && setControls(false)}
    >
      <video
        key={`${video.id}-${attempt}`}
        ref={mediaRef}
        className="h-full w-full touch-none select-none"
        poster={video.thumb || undefined}
        src={video.src}
        playsInline
        preload="metadata"
        onPointerDown={handleVideoPointerDown}
        onPointerUp={handleVideoPointerUp}
        onPointerCancel={handleVideoPointerCancel}
        onPointerLeave={handleVideoPointerCancel}
      />
      {boosting ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="rounded-full bg-black/60 px-4 py-2 text-sm font-medium text-fg">2x</span>
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center">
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
      {!playing && !error && !ended && controls ? (
        <button
          type="button"
          aria-label="Play"
          className="absolute inset-0 grid place-items-center"
          onClick={() => void toggle()}
        >
          <span className="grid size-16 place-items-center rounded-full bg-black/55 text-fg">
            <Play className="size-8 fill-current" />
          </span>
        </button>
      ) : null}
      {ended && !error ? (
        <div className="absolute inset-0 grid place-items-center bg-black/75 p-6 text-center">
          <div>
            <p className="text-sm text-muted">
              {t.ended} <span className="tabular-nums text-fg">{autoplayNext ? countdown : "—"}</span>
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <button
                type="button"
                className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg"
                onClick={onEndedAdvance}
              >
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
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-10 transition-opacity ${
          controls || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div
          className="group/bar relative mb-2 h-1 cursor-pointer rounded-full bg-white/30"
          onPointerDown={(event) => {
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
        <div className="flex items-center gap-1 text-fg">
          <IconButton label={playing ? "Pause" : "Play"} onClick={() => void toggle()}>
            {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
          </IconButton>
          {onPrevCreator ? (
            <IconButton label={t.previous} onClick={onPrevCreator} disabled={!hasPrevCreator}>
              <SkipBack className="size-5" />
            </IconButton>
          ) : null}
          {onNextCreator ? (
            <IconButton label={t.nextVideo} onClick={onNextCreator} disabled={!hasNextCreator}>
              <SkipForward className="size-5" />
            </IconButton>
          ) : null}
          <IconButton label={muted || volume === 0 ? "Unmute" : "Mute"} onClick={() => setMuted((value) => !value)}>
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
            }}
          />
          <span className="ms-1 text-xs tabular-nums text-fg">
            {formatDuration(time)} / {formatDuration(duration)}
          </span>
          <span className="flex-1" />
          <label className="me-1 hidden items-center gap-2 text-xs text-fg sm:flex">
            <input
              type="checkbox"
              checked={autoplayNext}
              onChange={(event) => onAutoplayNext(event.target.checked)}
            />
            {t.autoplay}
          </label>
          <div className="relative">
            <IconButton label="Settings" onClick={() => setSettings((value) => !value)}>
              <Settings className="size-5" />
            </IconButton>
            {settings ? (
              <div className="absolute bottom-11 end-0 w-36 rounded-lg bg-elevated p-1 text-sm shadow-lg">
                {RATES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`block w-full rounded-md px-3 py-2 text-start tabular-nums hover:bg-hover ${
                      rate === item ? "text-accent" : ""
                    }`}
                    onClick={() => {
                      setRate(item);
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
            {fs ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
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
