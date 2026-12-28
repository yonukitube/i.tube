import { Link, createFileRoute } from "@tanstack/react-router";
import { searchVideos } from "@/data/catalog";
import { Shell } from "@/components/shell";
import { Avatar, RelatedRow, ShortCard } from "@/components/video-card";
import { formatCount } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/results")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q.slice(0, 80) : "",
  }),
  component: ResultsPage,
});

function ResultsPage() {
  const { q } = Route.useSearch();
  const { lang, t } = useI18n();
  const all = useSite((state) => state.videos);
  const allChannels = useSite((state) => state.channels);
  const videos = searchVideos(all, allChannels, q);
  const needle = q.trim().toLowerCase();
  const channels = needle
    ? allChannels.filter((channel) => `${channel.name} ${channel.handle}`.toLowerCase().includes(needle))
    : [];

  return (
    <Shell>
      <div className="mx-auto max-w-4xl">
        <h1 className="text-lg font-medium">
          {t.results}
          {q ? <span className="text-muted"> · {q}</span> : null}
        </h1>
        {channels.length ? (
          <section className="mt-4">
            <h2 className="mb-2 text-sm text-muted">{t.channels}</h2>
            <ul className="flex flex-col gap-2">
              {channels.map((channel) => (
                <li key={channel.id}>
                  <Link
                    to="/channel/$channelId"
                    params={{ channelId: channel.id }}
                    className="flex items-center gap-3 rounded-xl p-2 hover:bg-elevated"
                  >
                    <Avatar name={channel.name} src={channel.avatar} className="size-12 text-base" />
                    <span>
                      <span className="block font-medium">{channel.name}</span>
                      <span className="block text-xs text-muted">
                        {channel.handle} · <span className="tabular-nums">{formatCount(channel.subscribers, lang)}</span>{" "}
                        {t.subscribers}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="mt-4">
          {videos.length === 0 ? <p className="py-10 text-muted">{t.emptySearch}</p> : null}
          {videos.some((video) => video.short) ? (
            <div className="mb-6 grid max-w-3xl grid-cols-4 gap-2">
              {videos.filter((video) => video.short).map((video) => (
                <ShortCard key={video.id} video={video} />
              ))}
            </div>
          ) : null}
          <div className="flex flex-col gap-3">
            {videos
              .filter((video) => !video.short)
              .map((video) => (
                <RelatedRow key={video.id} video={video} />
              ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
