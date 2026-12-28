import { Link, createFileRoute } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { field, primary } from "@/components/modal";
import { Shell } from "@/components/shell";
import { api } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/live/")({
  component: LivePage,
});

type Item = { id: string; title: string; channelName: string; viewers: number; onAir: boolean };

function LivePage() {
  const { t } = useI18n();
  const navigate = Route.useNavigate();
  const user = useSite((state) => state.user);
  const loaded = useSite((state) => state.loaded);
  const [streams, setStreams] = useState<Item[] | null>(null);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("camera");
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () =>
      void api<{ streams: Item[] }>("GET", "live")
        .then((result) => setStreams(result.streams))
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Shell>
      <div className="mx-auto max-w-[1600px]">
        <h1 className="text-lg font-medium">{t.live}</h1>
        {user ? (
          <form
            className="mt-4 flex max-w-xl flex-col gap-3 rounded-2xl bg-elevated p-4 ring-1 ring-line"
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              try {
                const { id } = await api<{ id: string }>("POST", "live", { title, mode });
                await navigate({ to: "/live/$streamId", params: { streamId: id } });
              } catch (problem) {
                setError(errorText(t, problem));
              }
            }}
          >
            <h2 className="text-sm font-medium">{t.goLive}</h2>
            <input className={field} value={title} maxLength={100} required placeholder={t.streamTitle} aria-label={t.streamTitle} onChange={(e) => setTitle(e.target.value)} />
            <select className={field} value={mode} aria-label={t.goLive} onChange={(e) => setMode(e.target.value)}>
              <option value="camera">{t.camera}</option>
              <option value="screen">{t.screen}</option>
            </select>
            {mode === "screen" ? <p className="text-xs leading-relaxed text-muted">{t.screenHint}</p> : null}
            {error ? <p className="text-sm text-accent">{error}</p> : null}
            <button type="submit" className={primary}>{t.next}</button>
          </form>
        ) : loaded ? (
          <Link to="/account" className={`mt-4 inline-block ${primary}`}>{t.signIn}</Link>
        ) : null}
        {streams?.length === 0 ? <p className="py-10 text-muted">{t.noStreams}</p> : null}
        <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {streams?.map((stream) => (
            <Link key={stream.id} to="/live/$streamId" params={{ streamId: stream.id }} className="block">
              <div className="relative grid aspect-video place-items-center rounded-xl bg-elevated">
                <Radio className="size-10 text-accent" />
                <span className="absolute bottom-2 end-2 rounded-sm bg-accent px-1.5 py-0.5 text-xs font-medium">{t.live}</span>
              </div>
              <h3 className="mt-3 line-clamp-2 text-sm font-medium">{stream.title}</h3>
              <p className="mt-1 text-xs text-muted">
                {stream.channelName} · <span className="tabular-nums">{stream.viewers}</span> {t.watching}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </Shell>
  );
}
