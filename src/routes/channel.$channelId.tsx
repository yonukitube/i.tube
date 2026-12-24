import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { field, Modal, primary, secondary } from "@/components/modal";
import { Shell } from "@/components/shell";
import { Avatar, VideoCard } from "@/components/video-card";
import type { Channel } from "@/data/catalog";
import { api, uploadFile } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { errorText, useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useChannel, useSite } from "@/lib/site-store";

export const Route = createFileRoute("/channel/$channelId")({
  component: ChannelPage,
});

function ChannelPage() {
  const { channelId } = Route.useParams();
  const channel = useChannel(channelId);
  const all = useSite((state) => state.videos);
  const loaded = useSite((state) => state.loaded);
  const user = useSite((state) => state.user);
  const { lang, t } = useI18n();
  const subs = useLibrary((state) => state.subs);
  const toggleSub = useLibrary((state) => state.toggleSub);
  const [editing, setEditing] = useState(false);
  if (!channel) {
    return (
      <Shell>{loaded ? <p className="py-16 text-center">{t.notFound}</p> : null}</Shell>
    );
  }
  const videos = all.filter((video) => video.channelId === channel.id);
  const subscribed = subs.includes(channel.id);
  const owner = user?.id === channel.id;
  return (
    <Shell>
      <div className="mx-auto max-w-[1600px]">
        <div className="h-28 rounded-2xl bg-surface sm:h-40" />
        <div className="-mt-8 flex flex-wrap items-end gap-4 px-2">
          <Avatar name={channel.name} src={channel.avatar} className="size-20 text-2xl ring-4 ring-bg" />
          <div className="min-w-0 flex-1 pb-1">
            <h1 className="text-2xl font-medium">{channel.name}</h1>
            <p className="text-sm text-muted">
              <bdi>{channel.handle}</bdi> · <span className="tabular-nums">{formatCount(channel.subscribers + (subscribed ? 1 : 0), lang)}</span>{" "}
              {t.subscribers} · {videos.length} {t.videos}
            </p>
          </div>
          {owner ? (
            <div className="mb-1 flex gap-2">
              <button type="button" className={secondary} onClick={() => setEditing(true)}>{t.editChannel}</button>
              <Link to="/upload" className={primary}>{t.upload}</Link>
            </div>
          ) : (
            <button
              type="button"
              className={`mb-1 h-9 rounded-full px-4 text-sm font-medium ${subscribed ? "bg-surface" : "bg-fg text-bg"}`}
              onClick={() => toggleSub(channel.id)}
            >
              {subscribed ? t.subscribed : t.subscribe}
            </button>
          )}
        </div>
        <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-pretty text-muted">{channel.about}</p>
        <h2 className="mb-4 mt-8 text-lg font-medium">{t.videos}</h2>
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {videos.map((video) => (
            <VideoCard key={video.id} video={video} />
          ))}
        </div>
        <Link to="/" search={{ cat: "all" }} className="mt-8 inline-block text-sm text-muted hover:text-fg">
          {t.back}
        </Link>
      </div>
      {editing && owner ? <EditChannel channel={channel} onClose={() => setEditing(false)} /> : null}
    </Shell>
  );
}

function EditChannel({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const { t } = useI18n();
  const refresh = useSite((state) => state.refresh);
  const [name, setName] = useState(channel.name);
  const [about, setAbout] = useState(channel.about);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState(channel.avatar);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={t.editChannel}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            const avatar = image ? await uploadFile("avatar", image) : undefined;
            await api("PATCH", "channel", { name, about, avatar });
            await refresh();
            onClose();
          } catch (problem) {
            setError(errorText(t, problem));
            setBusy(false);
          }
        }}
      >
        <label className="flex items-center gap-3 text-sm text-muted">
          <Avatar name={name || "i"} src={preview} className="size-16 text-xl" />
          <span className="min-w-0">
            {t.channelPhoto}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="mt-1 block w-full text-xs"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setImage(file);
                setPreview(URL.createObjectURL(file));
              }}
            />
          </span>
        </label>
        <input className={field} value={name} maxLength={40} required aria-label={t.channelName} placeholder={t.channelName} onChange={(e) => setName(e.target.value)} />
        <textarea className={field} rows={4} value={about} maxLength={1000} aria-label={t.channelAbout} placeholder={t.channelAbout} onChange={(e) => setAbout(e.target.value)} />
        {error ? <p className="text-sm text-accent">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondary} onClick={onClose}>{t.cancel}</button>
          <button type="submit" className={primary} disabled={busy}>{t.saveChanges}</button>
        </div>
      </form>
    </Modal>
  );
}
