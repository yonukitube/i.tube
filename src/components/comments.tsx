import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/video-card";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export type ServerComment = {
  id: string;
  videoId: string;
  userId: string;
  name: string;
  text: string;
  at: number;
};

async function fetchComments(videoId: string) {
  const result = await api<{ comments: ServerComment[] }>("GET", `videos/${videoId}/comments`);
  return result.comments;
}

export function Comments({
  videoId,
  open,
  onClose,
  onChange,
}: {
  videoId: string;
  open?: boolean;
  onClose?: () => void;
  onChange?: (comment: ServerComment | null, count: number) => void;
}) {
  const { t } = useI18n();
  const user = useSite((state) => state.user);
  const channel = useSite((state) => state.channels.find((c) => c.id === user?.id));
  const [comments, setComments] = useState<ServerComment[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchComments(videoId);
      setComments(list);
      onChange?.(list[0] ?? null, list.length);
    } catch {
      setError(t.e_network);
      onChange?.(null, 0);
    } finally {
      setLoading(false);
    }
  }, [videoId, onChange, t.e_network]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!user) {
      setError(t.needSignIn);
      return;
    }
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await api<{ comment: ServerComment }>("POST", `videos/${videoId}/comments`, { text });
      setComments((prev) => {
        const next = [result.comment, ...prev];
        onChange?.(result.comment, next.length);
        return next;
      });
      setDraft("");
    } catch (problem) {
      setError(problem instanceof ApiError && problem.code === "sign_in" ? t.needSignIn : t.e_server);
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    try {
      await api("DELETE", `comments/${id}`);
      setComments((prev) => {
        const next = prev.filter((c) => c.id !== id);
        onChange?.(next[0] ?? null, next.length);
        return next;
      });
    } catch {
      setError(t.e_server);
    }
  }

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium">
          {t.comments} <span className="tabular-nums text-muted">{comments.length}</span>
        </h2>
        {onClose ? (
          <button type="button" className="rounded-full bg-surface px-3 py-1 text-sm" onClick={onClose}>
            {t.less}
          </button>
        ) : null}
      </div>
      <form className="mt-4 flex flex-col gap-2" onSubmit={submit}>
        {user ? (
          <p className="text-xs text-muted">{channel?.name || user.username}</p>
        ) : (
          <p className="text-xs text-muted">{t.needSignIn}</p>
        )}
        <div className="flex gap-2 border-b border-line">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t.commentPh}
            maxLength={400}
            disabled={!user}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle disabled:opacity-50"
          />
          <button
            type="submit"
            className="h-9 rounded-full bg-fg px-4 text-sm font-medium text-bg disabled:opacity-40"
            disabled={!user || !draft.trim() || sending}
          >
            {t.commentSend}
          </button>
        </div>
      </form>
      {error ? <p className="mt-2 text-xs text-muted">{error}</p> : null}
      <ul className="mt-4 flex flex-col gap-4">
        {loading ? <li className="text-sm text-muted">…</li> : null}
        {!loading && comments.length === 0 ? <li className="text-sm text-muted">{t.noComments}</li> : null}
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <Avatar name={comment.name} className="size-9" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-muted">{comment.name}</p>
                {user?.id === comment.userId ? (
                  <button
                    type="button"
                    className="text-xs text-muted hover:text-fg"
                    onClick={() => void remove(comment.id)}
                  >
                    {t.delete}
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-pretty">{comment.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );

  if (open === false) return null;
  if (onClose) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
        <div
          className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-bg p-4 sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {body}
        </div>
      </div>
    );
  }
  return <div>{body}</div>;
}

/** Compact bar showing the latest comment; click opens the full list. */
export function CommentBar({
  videoId,
  onOpen,
  refreshKey,
}: {
  videoId: string;
  onOpen: () => void;
  refreshKey?: number;
}) {
  const { t } = useI18n();
  const [latest, setLatest] = useState<ServerComment | null>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchComments(videoId)
      .then((list) => {
        if (!cancelled) {
          setLatest(list[0] ?? null);
          setCount(list.length);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLatest(null);
          setCount(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [videoId, refreshKey]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="mt-4 flex w-full items-start gap-3 rounded-xl bg-elevated p-3 text-start hover:bg-hover"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {t.comments} <span className="tabular-nums text-muted">{count}</span>
        </p>
        {latest ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted">
            <span className="font-medium text-fg">{latest.name}</span>
            <span aria-hidden="true"> · </span>
            {latest.text}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">{t.noComments}</p>
        )}
      </div>
    </button>
  );
}
