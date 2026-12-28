import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Video } from "@/data/catalog";
import { formatAgo, formatCount, formatDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useChannel } from "@/lib/site-store";

export function Avatar({ name, src, className = "" }: { name: string; src?: string; className?: string }) {
  if (src) return <img src={src} alt="" className={`shrink-0 rounded-full bg-surface object-cover ${className}`} />;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-surface text-xs font-medium text-fg ${className}`}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function VideoCard({ video }: { video: Video }) {
  const { lang, t } = useI18n();
  const channel = useChannel(video.channelId);
  const [broken, setBroken] = useState(false);
  const title = video.title;
  return (
    <article>
      <Link
        {...(video.short
          ? { to: "/shorts" as const, search: { v: video.id } }
          : { to: "/watch/$videoId" as const, params: { videoId: video.id } })}
        className="group block rounded-md focus-visible:outline-offset-4"
      >
        <div className="relative aspect-video overflow-hidden rounded-xl bg-elevated">
          {broken || !video.thumb ? (
            <div className="grid h-full place-items-center px-4 text-center text-sm text-muted">{title}</div>
          ) : (
            <img
              src={video.thumb}
              alt=""
              className="thumb-media h-full w-full object-cover"
              onError={() => setBroken(true)}
            />
          )}
          <span className="absolute bottom-2 end-2 rounded-sm bg-black/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-fg">
            {formatDuration(video.duration)}
          </span>
          {video.visibility === "private" ? (
            <span className="absolute start-2 top-2 rounded-sm bg-black/80 px-1.5 py-0.5 text-xs font-medium">
              {t.privateBadge}
            </span>
          ) : null}
        </div>
        <div className="mt-3 flex gap-3">
          <Avatar name={channel?.name ?? "i"} src={channel?.avatar} className="size-9" />
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-start text-sm font-medium leading-snug text-balance text-fg">
              {title}
            </h3>
            <p className="mt-1 truncate text-start text-xs text-muted">{channel?.name}</p>
            <p className="truncate text-start text-xs text-muted">
              <span className="tabular-nums">{formatCount(video.baseViews, lang)}</span> {t.views}
              <span aria-hidden="true"> · </span>
              {formatAgo(video.published, lang)}
            </p>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function ShortCard({ video }: { video: Video }) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  return (
    <article>
      <Link to="/shorts" search={{ v: video.id }} className="group block rounded-md focus-visible:outline-offset-4">
        <div className="relative aspect-square overflow-hidden rounded-lg bg-elevated">
          {broken || !video.thumb ? (
            <div className="grid h-full place-items-center px-1 text-center text-[10px] leading-tight text-muted">{video.title}</div>
          ) : (
            <img src={video.thumb} alt="" className="thumb-media h-full w-full object-cover" onError={() => setBroken(true)} />
          )}
          <span className="absolute start-1 top-1 rounded-sm bg-accent px-1 py-0.5 text-[10px] font-medium text-accent-fg">{t.short}</span>
          {video.visibility === "private" ? (
            <span className="absolute end-1 top-1 rounded-sm bg-black/80 px-1 py-0.5 text-[10px] font-medium">{t.privateBadge}</span>
          ) : null}
          <span className="absolute bottom-1 end-1 rounded-sm bg-black/80 px-1 py-0.5 text-[10px] font-medium tabular-nums">
            {formatDuration(video.duration)}
          </span>
        </div>
        <h3 className="mt-1 line-clamp-2 text-start text-[11px] font-medium leading-snug">{video.title}</h3>
      </Link>
    </article>
  );
}

export function FeedGrids({ videos, longTitle }: { videos: Video[]; longTitle?: string }) {
  const { t } = useI18n();
  const shorts = videos.filter((video) => video.short);
  const longs = videos.filter((video) => !video.short);
  return (
    <>
      {shorts.length ? (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-medium">{t.shorts}</h2>
          <div className="grid max-w-3xl grid-cols-4 gap-2">
            {shorts.map((video) => (
              <ShortCard key={video.id} video={video} />
            ))}
          </div>
        </section>
      ) : null}
      {longs.length ? (
        <section>
          {longTitle ? <h2 className="mb-4 text-lg font-medium">{longTitle}</h2> : null}
          <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {longs.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

export function RelatedRow({ video }: { video: Video }) {
  const { lang, t } = useI18n();
  const channel = useChannel(video.channelId);
  const [broken, setBroken] = useState(false);
  return (
    <Link
      to="/watch/$videoId"
      params={{ videoId: video.id }}
      className="flex gap-2 rounded-lg p-1 hover:bg-elevated"
    >
      <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-elevated">
        {broken || !video.thumb ? null : (
          <img src={video.thumb} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        )}
        <span className="absolute bottom-1 end-1 rounded-sm bg-black/80 px-1 py-0.5 text-xs tabular-nums">
          {formatDuration(video.duration)}
        </span>
      </div>
      <div className="min-w-0 py-0.5">
        <h3 className="line-clamp-2 text-start text-sm font-medium leading-snug">{video.title}</h3>
        <p className="mt-1 truncate text-xs text-muted">{channel?.name}</p>
        <p className="truncate text-xs text-muted">
          <span className="tabular-nums">{formatCount(video.baseViews, lang)}</span> {t.views}
        </p>
      </div>
    </Link>
  );
}
