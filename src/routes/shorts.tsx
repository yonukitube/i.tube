import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, MessageSquare, Play, Share2, ThumbsDown, ThumbsUp, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Comments } from "@/components/comments";
import { Shell } from "@/components/shell";
import { Avatar } from "@/components/video-card";
import type { Video } from "@/data/catalog";
import { formatCount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useChannel, useCountView, useShuffled, useSite } from "@/lib/site-store";

export const Route = createFileRoute("/shorts")({
  validateSearch: (search: Record<string, unknown>): { v?: string } =>
    typeof search.v === "string" ? { v: search.v } : {},
  component: ShortsPage,
});

function ShortsPage() {
  const { t } = useI18n();
  const { v } = Route.useSearch();
  const all = useSite((state) => state.videos);
  const loaded = useSite((state) => state.loaded);
  const shuffled = useShuffled(all);
  const shorts = shuffled.filter((video) => video.short);
  // The short that was clicked (if any) goes first; the rest stay random.
  const ordered = [...shorts.filter((video) => video.id === v), ...shorts.filter((video) => video.id !== v)];
  const [rounds, setRounds] = useState(1);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [comments, setComments] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const slides = Array.from({ length: ordered.length > 1 ? rounds : 1 }, (_, round) =>
    ordered.map((video) => ({ video, key: `${round}-${video.id}` })),
  ).flat();

  // Endless feed: add another lap before the user reaches the end.
  useEffect(() => {
    if (ordered.length > 1 && active >= slides.length - 2) setRounds((value) => value + 1);
  }, [active, slides.length, ordered.length]);

  function move(step: number) {
    const node = scroller.current;
    node?.scrollTo({ top: (active + step) * node.clientHeight, behavior: "smooth" });
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        move(event.key === "ArrowDown" ? 1 : -1);
      } else if (event.key === "m") setMuted((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const nav = "grid size-12 place-items-center rounded-full bg-surface hover:bg-hover disabled:opacity-30";

  return (
    <Shell immersive>
      <div className="relative -mx-4">
        <div
          ref={scroller}
          className="h-[calc(100dvh-7.5rem)] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] lg:h-[calc(100dvh-3.5rem)]"
          onScroll={(event) => {
            const node = event.currentTarget;
            const index = Math.round(node.scrollTop / node.clientHeight);
            if (index !== active) {
              setActive(index);
              setComments(false);
            }
          }}
        >
          {loaded && slides.length === 0 ? <p className="py-16 text-center text-muted">{t.emptyShorts}</p> : null}
          {slides.map((slide, index) => (
            <div key={slide.key} className="flex h-full snap-start snap-always justify-center px-2 py-2">
              <Short
                video={slide.video}
                active={index === active}
                near={Math.abs(index - active) <= 1}
                muted={muted}
                onMute={() => setMuted((value) => !value)}
                comments={comments && index === active}
                onComments={setComments}
              />
            </div>
          ))}
        </div>
        {slides.length > 1 ? (
          <div className="absolute end-6 top-1/2 hidden -translate-y-1/2 flex-col gap-3 md:flex">
            <button type="button" className={nav} aria-label={t.previous} disabled={active === 0} onClick={() => move(-1)}>
              <ChevronUp className="size-6" />
            </button>
            <button type="button" className={nav} aria-label={t.nextVideo} disabled={active >= slides.length - 1} onClick={() => move(1)}>
              <ChevronDown className="size-6" />
            </button>
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

function Short({
  video,
  active,
  near,
  muted,
  onMute,
  comments,
  onComments,
}: {
  video: Video;
  active: boolean;
  near: boolean;
  muted: boolean;
  onMute: () => void;
  comments: boolean;
  onComments: (open: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const channel = useChannel(video.channelId);
  const user = useSite((state) => state.user);
  const vote = useLibrary((state) => state.votes[video.id]);
  const setVote = useLibrary((state) => state.vote);
  const subscribed = useLibrary((state) => state.subs.includes(video.channelId));
  const toggleSub = useLibrary((state) => state.toggleSub);
  const remember = useLibrary((state) => state.remember);
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  useCountView(active ? video.id : undefined);

  useEffect(() => {
    const media = ref.current;
    if (!media) return;
    if (active) {
      setPaused(false);
      void media.play().catch(() => setPaused(true));
      remember(video.id, 0);
    } else {
      media.pause();
      media.currentTime = 0;
    }
  }, [active, near, video.id, remember]);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted, near]);

  function toggle() {
    const media = ref.current;
    if (!media) return;
    if (media.paused) {
      void media.play().catch(() => undefined);
      setPaused(false);
    } else {
      media.pause();
      setPaused(true);
    }
  }

  const round = "grid size-11 place-items-center rounded-full bg-black/50";

  return (
    <section className="relative aspect-[9/16] h-full max-w-full overflow-hidden rounded-2xl bg-black">
      {near ? (
        <video
          ref={ref}
          src={video.src}
          poster={video.thumb || undefined}
          playsInline
          loop
          muted={muted}
          preload="auto"
          onClick={toggle}
          onTimeUpdate={(event) => {
            const media = event.currentTarget;
            setProgress(media.duration ? (media.currentTime / media.duration) * 100 : 0);
          }}
          className="h-full w-full object-contain"
        />
      ) : null}
      {paused && active ? (
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="grid size-16 place-items-center rounded-full bg-black/55">
            <Play className="size-8 fill-current" />
          </span>
        </span>
      ) : null}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pe-20">
        <div className="flex items-center gap-2">
          <Link to="/channel/$channelId" params={{ channelId: video.channelId }} className="flex min-w-0 items-center gap-2">
            <Avatar name={channel?.name ?? "i"} src={channel?.avatar} className="size-9" />
            <span className="truncate text-sm font-medium">{channel?.name}</span>
          </Link>
          {user?.id !== video.channelId ? (
            <button
              type="button"
              className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium ${subscribed ? "bg-surface" : "bg-fg text-bg"}`}
              onClick={() => toggleSub(video.channelId)}
            >
              {subscribed ? t.subscribed : t.subscribe}
            </button>
          ) : null}
        </div>
        <p className="mt-2 line-clamp-2 text-sm font-medium">{video.title}</p>
        <p className="text-xs text-muted">
          <span className="tabular-nums">{formatCount(video.baseViews, lang)}</span> {t.views}
        </p>
      </div>
      <div className="absolute bottom-6 end-3 flex flex-col gap-2">
        <button type="button" aria-label={t.liked} aria-pressed={vote === "like"} className={round} onClick={() => setVote(video.id, "like")}>
          <ThumbsUp className={`size-5 ${vote === "like" ? "fill-current text-accent" : ""}`} />
        </button>
        <button type="button" aria-label={t.dislike} aria-pressed={vote === "dislike"} className={round} onClick={() => setVote(video.id, "dislike")}>
          <ThumbsDown className={`size-5 ${vote === "dislike" ? "fill-current" : ""}`} />
        </button>
        <button type="button" aria-label={t.comments} className={round} onClick={() => onComments(true)}>
          <MessageSquare className="size-5" />
        </button>
        <button
          type="button"
          aria-label={copied ? t.copied : t.share}
          className={round}
          onClick={() => {
            void navigator.clipboard?.writeText(`${window.location.origin}/shorts?v=${video.id}`).then(() => setCopied(true));
          }}
        >
          <Share2 className={`size-5 ${copied ? "text-accent" : ""}`} />
        </button>
        <button type="button" aria-label={muted ? "Unmute" : "Mute"} className={round} onClick={onMute}>
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <Link to="/watch/$videoId" params={{ videoId: video.id }} className="grid h-11 place-items-center rounded-full bg-fg px-2 text-xs font-medium text-bg">
          {t.watch}
        </Link>
      </div>
      <div dir="ltr" className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
        <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
      </div>
      {comments ? (
        <div className="absolute inset-x-0 bottom-0 max-h-[70%] overflow-y-auto rounded-t-2xl bg-elevated p-4">
          <button type="button" className="float-end grid size-9 place-items-center" aria-label={t.close} onClick={() => onComments(false)}>
            <X className="size-5" />
          </button>
          <Comments videoId={video.id} />
        </div>
      ) : null}
    </section>
  );
}
