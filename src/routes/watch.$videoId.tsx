import { Link, createFileRoute } from "@tanstack/react-router";
import { Flag, MessageSquare, Share2, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Comments, useVideoComments } from "@/components/comments";
import { OwnerControls } from "@/components/owner-controls";
import { Player } from "@/components/player";
import { Shell } from "@/components/shell";
import { Avatar, RelatedRow } from "@/components/video-card";
import { relatedVideos } from "@/data/catalog";
import { formatAgo, formatCount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useChannel, useCountView, useSite } from "@/lib/site-store";

export const Route = createFileRoute("/watch/$videoId")({
  component: WatchPage,
});

function WatchPage() {
  const { videoId } = Route.useParams();
  const videos = useSite((state) => state.videos);
  const loaded = useSite((state) => state.loaded);
  const user = useSite((state) => state.user);
  const video = videos.find((item) => item.id === videoId);
  useCountView(video?.id);
  const { lang, t } = useI18n();
  const navigate = Route.useNavigate();
  const channel = useChannel(video?.channelId);
  const vote = useLibrary((state) => (video ? state.votes[video.id] : undefined));
  const setVote = useLibrary((state) => state.vote);
  const subs = useLibrary((state) => state.subs);
  const toggleSub = useLibrary((state) => state.toggleSub);
  const later = useLibrary((state) => (video ? state.watchLater.includes(video.id) : false));
  const toggleLater = useLibrary((state) => state.toggleLater);
  const remember = useLibrary((state) => state.remember);
  const progress = useLibrary((state) => (video ? state.progress[video.id] || 0 : 0));
  const report = useLibrary((state) => state.report);
  const reported = useLibrary((state) => (video ? state.reported.includes(video.id) : false));
  const theater = useLibrary((state) => state.theater);
  const setTheater = useLibrary((state) => state.setTheater);
  const [openDesc, setOpenDesc] = useState(false);
  const [notice, setNotice] = useState("");
  const [autoplay, setAutoplay] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const thread = useVideoComments(videoId);

  useEffect(() => {
    setOpenDesc(false);
    setNotice("");
    setCommentsOpen(false);
    return () => setTheater(false);
  }, [videoId, setTheater]);

  const onProgress = useCallback(
    (seconds: number) => {
      remember(videoId, seconds);
    },
    [remember, videoId],
  );

  if (!loaded && !video) return <Shell>{null}</Shell>;

  if (!video || !channel) {
    return (
      <Shell>
        <div className="mx-auto max-w-lg py-16 text-center">
          <p>{t.notFound}</p>
          <Link to="/" search={{ cat: "all" }} className="mt-4 inline-block rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg">
            {t.back}
          </Link>
        </div>
      </Shell>
    );
  }

  const related = relatedVideos(videos, video).filter((item) => !item.short);
  const playlist = videos
    .filter((item) => item.channelId === video.channelId && (video.short ? item.short : !item.short))
    .sort((a, b) => +new Date(b.published) - +new Date(a.published));
  const at = playlist.findIndex((item) => item.id === video.id);
  const creatorPrev = at > 0 ? playlist[at - 1] : undefined;
  const creatorNext = at >= 0 && at < playlist.length - 1 ? playlist[at + 1] : undefined;
  const next = creatorNext ?? related[0];
  const subscribed = subs.includes(channel.id);
  const title = video.title;
  const description = video.description;
  const latest = thread.comments[0];
  const go = (id: string) => void navigate({ to: "/watch/$videoId", params: { videoId: id } });

  return (
    <Shell>
      <div className={`mx-auto grid gap-6 ${theater ? "max-w-none" : "max-w-[1600px] xl:grid-cols-[minmax(0,1fr)_24rem]"}`}>
        <div className={theater ? "-mx-4" : ""}>
          <div className={theater ? "" : "overflow-hidden rounded-xl"}>
            <Player
              video={video}
              startAt={progress}
              autoplayNext={autoplay}
              onAutoplayNext={setAutoplay}
              onProgress={onProgress}
              onEndedAdvance={() => {
                if (next) go(next.id);
              }}
              theater={theater}
              onTheater={() => setTheater(!theater)}
              onPrev={creatorPrev ? () => go(creatorPrev.id) : undefined}
              onNext={creatorNext ? () => go(creatorNext.id) : undefined}
            />
          </div>
          <h1 className="mt-3 text-start text-xl font-medium leading-snug text-balance">{title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link to="/channel/$channelId" params={{ channelId: channel.id }} className="flex min-w-0 items-center gap-3">
              <Avatar name={channel.name} src={channel.avatar} className="size-10 text-sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{channel.name}</span>
                <span className="block text-xs text-muted">
                  <span className="tabular-nums">{formatCount(channel.subscribers + (subscribed ? 1 : 0), lang)}</span>{" "}
                  {t.subscribers}
                </span>
              </span>
            </Link>
            <button
              type="button"
              className={`h-9 rounded-full px-4 text-sm font-medium ${
                subscribed ? "bg-surface text-fg" : "bg-fg text-bg"
              }`}
              onClick={() => toggleSub(channel.id)}
            >
              {subscribed ? t.subscribed : t.subscribe}
            </button>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded-full bg-surface">
                <button type="button" className="flex h-9 items-center gap-2 px-3 text-sm" onClick={() => setVote(video.id, "like")}>
                  <ThumbsUp className={`size-4 ${vote === "like" ? "fill-current" : ""}`} />
                </button>
                <span className="w-px bg-line" />
                <button type="button" className="grid h-9 w-11 place-items-center" onClick={() => setVote(video.id, "dislike")}>
                  <ThumbsDown className={`size-4 ${vote === "dislike" ? "fill-current" : ""}`} />
                </button>
              </div>
              <button
                type="button"
                className="flex h-9 items-center gap-2 rounded-full bg-surface px-3 text-sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
                  setNotice(t.copied);
                }}
              >
                <Share2 className="size-4" />
                {t.share}
              </button>
              <button
                type="button"
                className="h-9 rounded-full bg-surface px-3 text-sm"
                onClick={() => toggleLater(video.id)}
              >
                {later ? t.saved : t.save}
              </button>
              <button
                type="button"
                className="flex h-9 items-center gap-2 rounded-full bg-surface px-3 text-sm"
                onClick={() => {
                  report(video.id);
                  setNotice(t.reported);
                }}
              >
                <Flag className="size-4" />
                {reported ? t.reported : t.report}
              </button>
            </div>
          </div>
          {notice ? <p className="mt-2 text-xs text-muted">{notice}</p> : null}
          {user?.id === video.channelId ? <OwnerControls video={video} /> : null}
          <section className="mt-4 rounded-xl bg-elevated p-3 text-sm">
            <p className="font-medium">
              <span className="tabular-nums">{formatCount(video.baseViews, lang)}</span> {t.views}
              <span aria-hidden="true"> · </span>
              {formatAgo(video.published, lang)}
            </p>
            <p className={`mt-2 whitespace-pre-wrap text-pretty leading-relaxed ${openDesc ? "" : "line-clamp-2"}`}>
              {description}
            </p>
            <button type="button" className="mt-2 text-sm font-medium" onClick={() => setOpenDesc((value) => !value)}>
              {openDesc ? t.less : t.more}
            </button>
          </section>
          <button
            type="button"
            className="mt-4 flex w-full items-center gap-3 rounded-xl bg-elevated px-3 py-3 text-start"
            onClick={() => setCommentsOpen(true)}
          >
            <MessageSquare className="size-5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted">{t.latestComment}</span>
              <span className="block truncate text-sm">
                {latest ? (
                  <>
                    <span className="font-medium">{latest.name}</span>
                    <span className="text-muted"> · </span>
                    {latest.text}
                  </>
                ) : (
                  t.commentBarEmpty
                )}
              </span>
            </span>
            <span className="tabular-nums text-xs text-muted">{thread.comments.length}</span>
          </button>
          {commentsOpen ? (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={() => setCommentsOpen(false)}>
              <div
                className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-bg p-4 shadow-lg sm:rounded-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                <button type="button" className="float-end grid size-9 place-items-center" aria-label={t.close} onClick={() => setCommentsOpen(false)}>
                  <X className="size-5" />
                </button>
                <Comments videoId={video.id} />
              </div>
            </div>
          ) : null}
        </div>
        <aside className={theater ? "xl:max-w-xl" : ""}>
          <h2 className="mb-2 text-sm font-medium">{t.related}</h2>
          <div className="flex flex-col gap-2">
            {related.map((item) => (
              <RelatedRow key={item.id} video={item} />
            ))}
          </div>
          <p className="mt-4 text-xs text-subtle">{t.keys}</p>
        </aside>
      </div>
    </Shell>
  );
}
