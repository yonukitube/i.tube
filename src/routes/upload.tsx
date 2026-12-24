import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { field, primary } from "@/components/modal";
import { Shell } from "@/components/shell";
import { api, uploadFile } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export const Route = createFileRoute("/upload")({
  component: UploadPage,
});

/** Reads duration and shape, and grabs one frame to use as a fallback thumbnail. */
function inspect(file: File) {
  return new Promise<{ duration: number; vertical: boolean; frame: Blob | null }>((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (frame: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        vertical: video.videoHeight >= video.videoWidth && video.videoWidth > 0,
        frame,
      });
    };
    const timer = setTimeout(() => done(null), 8000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => done(null);
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, (video.duration || 0) / 3);
    };
    video.onseeked = () => {
      if (!video.videoWidth) return done(null);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(done, "image/jpeg", 0.85);
    };
    video.src = url;
  });
}

function UploadPage() {
  const { t } = useI18n();
  const navigate = Route.useNavigate();
  const user = useSite((state) => state.user);
  const loaded = useSite((state) => state.loaded);
  const refresh = useSite((state) => state.refresh);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<{ duration: number; frame: Blob | null }>({ duration: 0, frame: null });
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [short, setShort] = useState(false);
  const [visibility, setVisibility] = useState("public");
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const chosen = useRef<File | null>(null);

  useEffect(() => {
    const source = image ?? meta.frame;
    if (!source) return setPreview("");
    const url = URL.createObjectURL(source);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image, meta.frame]);

  async function choose(next: File | null) {
    chosen.current = next;
    setFile(next);
    setMeta({ duration: 0, frame: null });
    if (!next) return;
    setTitle((value) => value || next.name.replace(/\.[^.]+$/, "").slice(0, 100));
    const info = await inspect(next);
    if (chosen.current !== next) return;
    setMeta(info);
    setShort(info.vertical && info.duration > 0 && info.duration <= 180);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setError("");
    setPercent(0);
    try {
      const video = await uploadFile("video", file, setPercent);
      const picture = image ?? meta.frame;
      const thumb = picture ? await uploadFile("thumb", picture) : undefined;
      const { id } = await api<{ id: string }>("POST", "videos", {
        file: video,
        thumb,
        title,
        description,
        category,
        short,
        visibility,
        duration: meta.duration,
      });
      await refresh();
      await navigate({ to: "/watch/$videoId", params: { videoId: id } });
    } catch (problem) {
      setError(errorText(t, problem));
      setPercent(null);
    }
  }

  return (
    <Shell>
      <div className="mx-auto my-4 max-w-xl rounded-2xl bg-elevated p-5 ring-1 ring-line">
        <h1 className="mb-4 text-lg font-medium">{t.uploadTitle}</h1>
        {!user ? (
          loaded ? (
            <>
              <p className="mb-4 text-sm text-muted">{t.needSignIn}</p>
              <Link to="/account" className={primary}>{t.signIn}</Link>
            </>
          ) : null
        ) : (
          <form className="flex flex-col gap-3" onSubmit={submit}>
            <label className="text-sm text-muted">
              {t.videoFile}
              <input type="file" name="video" required accept="video/mp4,video/webm,video/ogg,video/quicktime" className="mt-1 block w-full text-xs" onChange={(e) => void choose(e.target.files?.[0] ?? null)} />
            </label>
            <label className="text-sm text-muted">
              {t.thumbnail}
              <input type="file" name="thumb" accept="image/png,image/jpeg,image/webp,image/gif" className="mt-1 block w-full text-xs" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
              <span className="text-xs">{t.thumbHint}</span>
            </label>
            {preview ? <img src={preview} alt="" className="aspect-video w-full rounded-xl bg-black object-contain" /> : null}
            <input className={field} value={title} maxLength={100} required placeholder={t.videoTitle} aria-label={t.videoTitle} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={field} rows={4} value={description} maxLength={5000} placeholder={t.description} aria-label={t.description} onChange={(e) => setDescription(e.target.value)} />
            <label className="text-sm text-muted">
              {t.visibility}
              <select name="visibility" className={`${field} mt-1 text-fg`} value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                <option value="public">{t.public}</option>
                <option value="private">{t.private}</option>
              </select>
            </label>
            <label className="text-sm text-muted">
              {t.category}
              <select name="category" className={`${field} mt-1 text-fg`} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="general">{t.general}</option>
                <option value="animation">{t.animation}</option>
                <option value="scifi">{t.scifi}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={short} onChange={(e) => setShort(e.target.checked)} />
              {t.isShort}
            </label>
            {percent !== null ? (
              <div>
                <p className="mb-1 text-xs text-muted">
                  {t.uploading} <span className="tabular-nums">{percent}%</span>
                </p>
                <div className="h-1 rounded-full bg-surface">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
                </div>
              </div>
            ) : null}
            {error ? <p role="alert" className="text-sm text-accent">{error}</p> : null}
            <button type="submit" className={primary} disabled={!file || !title.trim() || percent !== null}>
              {t.publish}
            </button>
          </form>
        )}
      </div>
    </Shell>
  );
}
