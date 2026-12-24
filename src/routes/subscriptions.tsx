import { Link, createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Avatar, VideoCard } from "@/components/video-card";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/subscriptions")({
  component: SubsPage,
});

function SubsPage() {
  const { t } = useI18n();
  const subs = useLibrary((state) => state.subs);
  const allChannels = useSite((state) => state.channels);
  const allVideos = useSite((state) => state.videos);
  const channels = allChannels.filter((channel) => subs.includes(channel.id));
  const videos = allVideos.filter((video) => subs.includes(video.channelId));
  return (
    <Shell>
      <div className="mx-auto max-w-[1600px]">
        <h1 className="text-lg font-medium">{t.subs}</h1>
        {channels.length === 0 ? (
          <p className="py-16 text-muted">{t.emptySubs}</p>
        ) : (
          <>
            <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
              {channels.map((channel) => (
                <Link
                  key={channel.id}
                  to="/channel/$channelId"
                  params={{ channelId: channel.id }}
                  className="flex w-24 shrink-0 flex-col items-center gap-2 text-center text-xs"
                >
                  <Avatar name={channel.name} src={channel.avatar} className="size-16 text-lg" />
                  <span className="line-clamp-2">{channel.name}</span>
                </Link>
              ))}
            </div>
            <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {videos.map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
