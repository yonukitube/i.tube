import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { field, Modal, primary, secondary } from "@/components/modal";
import type { Video } from "@/data/catalog";
import { api, uploadFile } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export function OwnerControls({ video }: { video: Video }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const refresh = useSite((state) => state.refresh);
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState(video.visibility);
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      setMode("");
    } catch (problem) {
      setError(errorText(t, problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex gap-2">
      <button
        type="button"
        className={secondary}
        onClick={() => {
          setTitle(video.title);
          setDescription(video.description);
          setVisibility(video.visibility);
          setImage(null);
          setError("");
          setMode("edit");
        }}
      >
        {t.edit}
      </button>
      <button type="button" className={secondary} onClick={() => setMode("delete")}>
        {t.delete}
      </button>
      {mode === "edit" ? (
        <Modal title={t.edit}>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                const thumb = image ? await uploadFile("thumb", image) : undefined;
                await api("PATCH", `videos/${video.id}`, { title, description, visibility, thumb });
                await refresh();
              });
            }}
          >
            <input className={field} value={title} maxLength={100} required aria-label={t.videoTitle} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={field} rows={4} value={description} maxLength={5000} aria-label={t.description} onChange={(e) => setDescription(e.target.value)} />
            <select className={field} value={visibility} aria-label={t.visibility} onChange={(e) => setVisibility(e.target.value as Video["visibility"])}>
              <option value="public">{t.public}</option>
              <option value="private">{t.private}</option>
            </select>
            <label className="text-sm text-muted">
              {t.thumbnail}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="mt-1 block w-full text-xs" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
            </label>
            {error ? <p className="text-sm text-accent">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondary} onClick={() => setMode("")}>{t.cancel}</button>
              <button type="submit" className={primary} disabled={busy}>{t.saveChanges}</button>
            </div>
          </form>
        </Modal>
      ) : null}
      {mode === "delete" ? (
        <Modal title={t.deleteConfirm}>
          {error ? <p className="mb-3 text-sm text-accent">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setMode("")}>{t.cancel}</button>
            <button
              type="button"
              className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-fg disabled:opacity-40"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  await api("DELETE", `videos/${video.id}`);
                  await navigate({ to: "/", search: { cat: "all" } });
                  await refresh();
                })
              }
            >
              {t.delete}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
