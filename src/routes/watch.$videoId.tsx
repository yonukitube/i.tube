import { Link, createFileRoute } from "@tanstack/react-router";
import { Flag, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommentBar, Comments } from "@/components/comments";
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
  const [commentRefresh, setCommentRefresh] = useState(0);

  const creatorVideos = useMemo(() => {
    if (!video) return [];
    return videos
      .filter((item) => item.channelId === video.channelId && !item.short)
      .sort((a, b) => new Date(b.published).getTime() - new Date(a.published).getTime());
  }, [videos, video]);
  const creatorIndex = creatorVideos.findIndex((item) => item.id === videoId);
  const prevCreator = creatorIndex > 0 ? creatorVideos[creatorIndex - 1] : undefined;
  const nextCreator =
    creatorIndex >= 0 && creatorIndex < creatorVideos.length - 1 ? creatorVideos[creatorIndex + 1] : undefined;

  useEffect(() => {
    setOpenDesc(false);
    setNotice("");
    setCommentsOpen(false);
    setCommentRefresh(0);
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

  const related = relatedVideos(videos, video);
  const next = related[0];
  const subscribed = subs.includes(channel.id);
  const title = video.title;
  const description = video.description;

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
                if (next) void navigate({ to: "/watch/$videoId", params: { videoId: next.id } });
              }}
              theater={theater}
              onTheater={() => setTheater(!theater)}
              onPrevCreator={
                prevCreator
                  ? () => void navigate({ to: "/watch/$videoId", params: { videoId: prevCreator.id } })
                  : undefined
              }
              onNextCreator={
                nextCreator
                  ? () => void navigate({ to: "/watch/$videoId", params: { videoId: nextCreator.id } })
                  : undefined
              }
              hasPrevCreator={Boolean(prevCreator)}
              hasNextCreator={Boolean(nextCreator)}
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
          <CommentBar
            videoId={video.id}
            refreshKey={commentRefresh}
            onOpen={() => setCommentsOpen(true)}
          />
          {commentsOpen ? (
            <Comments
              videoId={video.id}
              open
              onClose={() => {
                setCommentsOpen(false);
                setCommentRefresh((n) => n + 1);
              }}
              onChange={() => setCommentRefresh((n) => n + 1)}
            />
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
