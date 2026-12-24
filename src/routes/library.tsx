import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { VideoCard } from "@/components/video-card";
import type { Video } from "@/data/catalog";
import { useI18n, type CopyKey } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/library")({
  component: LibraryPage,
});

const tabs = ["history", "liked", "later"] as const;

function LibraryPage() {
  const { t } = useI18n();
  const videos = useSite((state) => state.videos);
  const [tab, setTab] = useState<(typeof tabs)[number]>("history");
  const history = useLibrary((state) => state.history);
  const votes = useLibrary((state) => state.votes);
  const later = useLibrary((state) => state.watchLater);
  const lists: Record<(typeof tabs)[number], { items: Video[]; empty: CopyKey }> = {
    history: {
      items: history.map((item) => videos.find((video) => video.id === item.id)).filter((video) => video !== undefined),
      empty: "emptyHistory",
    },
    liked: {
      items: videos.filter((video) => votes[video.id] === "like"),
      empty: "emptyLiked",
    },
    later: {
      items: later.map((id) => videos.find((video) => video.id === id)).filter((video) => video !== undefined),
      empty: "emptyLater",
    },
  };
  const current = lists[tab];
  return (
    <Shell>
      <div className="mx-auto max-w-[1600px]">
        <h1 className="text-lg font-medium">{t.library}</h1>
        <div className="mt-4 flex gap-2">
          {tabs.map((item) => (
            <button
              key={item}
              type="button"
              className={`h-9 rounded-lg px-3 text-sm font-medium ${tab === item ? "bg-fg text-bg" : "bg-chip hover:bg-hover"}`}
              onClick={() => setTab(item)}
            >
              {t[item]}
            </button>
          ))}
        </div>
        {current.items.length === 0 ? (
          <p className="py-16 text-muted">{t[current.empty]}</p>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {current.items.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
