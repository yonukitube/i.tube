import { Link, createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { VideoCard } from "@/components/video-card";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useShuffled, useSite } from "@/lib/site-store";

const cats = ["all", "animation", "scifi", "short"] as const;

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    cat: cats.includes(search.cat as (typeof cats)[number]) ? (search.cat as (typeof cats)[number]) : "all",
  }),
  component: Home,
});

function Home() {
  const { cat } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { t } = useI18n();
  const history = useLibrary((state) => state.history);
  const all = useSite((state) => state.videos);
  const loaded = useSite((state) => state.loaded);
  const user = useSite((state) => state.user);
  const shuffled = useShuffled(all);
  const videos =
    cat === "all" ? shuffled : shuffled.filter((video) => (cat === "short" ? video.short : video.category === cat));
  const continueIds = history.map((item) => item.id);
  const continueVideos = continueIds
    .map((id) => all.find((video) => video.id === id))
    .filter((video) => video !== undefined);

  return (
    <Shell>
      <div className="mx-auto max-w-[1600px]">
        <div className="sticky top-14 z-20 -mx-4 flex gap-2 overflow-x-auto bg-bg px-4 py-3">
          {cats.map((item) => (
            <button
              key={item}
              type="button"
              className={`h-9 shrink-0 rounded-lg px-3 text-sm font-medium ${
                cat === item ? "bg-fg text-bg" : "bg-chip text-fg hover:bg-hover"
              }`}
              onClick={() => void navigate({ search: { cat: item } })}
            >
              {t[item]}
            </button>
          ))}
        </div>
        {continueVideos.length ? (
          <section className="mt-2">
            <h2 className="mb-3 text-lg font-medium">{t.continue}</h2>
            <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {continueVideos.slice(0, 4).map((video) => (
                <VideoCard key={video.id} video={video} />
              ))}
            </div>
          </section>
        ) : null}
        <h1 className="mb-4 mt-6 text-lg font-medium">{t.trending}</h1>
        {loaded && videos.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-muted">{t.emptyHome}</p>
            <Link to={user ? "/upload" : "/account"} className="mt-4 inline-block rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg">
              {user ? t.upload : t.signUp}
            </Link>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {videos.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
      </div>
    </Shell>
  );
}
