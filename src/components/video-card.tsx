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
