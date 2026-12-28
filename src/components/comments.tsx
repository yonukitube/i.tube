import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/video-card";
import { ApiError, api } from "@/lib/api";
import { errorText, useI18n } from "@/lib/i18n";
import { useSite } from "@/lib/site-store";

export type PublicComment = {
  id: string;
  name: string;
  text: string;
  at: number;
  mine: boolean;
};

export function useVideoComments(videoId: string) {
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [ready, setReady] = useState(false);
  const load = useCallback(async () => {
    if (!videoId) return;
    const result = await api<{ comments: PublicComment[] }>("GET", `videos/${videoId}/comments`);
    setComments(result.comments);
    setReady(true);
  }, [videoId]);

  useEffect(() => {
    setComments([]);
    setReady(false);
  }, [videoId]);

  useEffect(() => {
    if (!videoId) return;
    let stop = false;
    const pull = () => {
      void load().catch(() => {
        if (!stop) setReady(true);
      });
    };
    pull();
    const timer = window.setInterval(pull, 4000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [load]);

  return { comments, ready, reload: load, setComments };
}

export function Comments({ videoId }: { videoId: string }) {
  const { t } = useI18n();
  const user = useSite((state) => state.user);
  const { comments, ready, setComments } = useVideoComments(videoId);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [errorInfo, setErrorInfo] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <>
      <h2 className="text-lg font-medium">
        {t.comments} <span className="tabular-nums text-muted">{comments.length}</span>
      </h2>
      {user ? (
        <form
          className="mt-4 flex gap-2 border-b border-line"
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (!text || pending) return;
            setPending(true);
            setError("");
            setErrorInfo("");
            void api<{ comment: PublicComment }>("POST", `videos/${videoId}/comments`, { text })
              .then((result) => {
                setDraft("");
                setComments((items) => [result.comment, ...items.filter((item) => item.id !== result.comment.id)]);
              })
              .catch((problem) => {
                console.error("[i.tube] comment submission failed:", problem);
                setError(errorText(t, problem));
                if (problem instanceof ApiError) {
                  setErrorInfo(`${problem.code}${problem.status ? ` · HTTP ${problem.status}` : ""}`);
                } else {
                  setErrorInfo("unknown_error");
                }
              })
              .finally(() => setPending(false));
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t.commentPh}
            maxLength={400}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
          />
          <button
            type="submit"
            className="h-9 rounded-full bg-fg px-4 text-sm font-medium text-bg disabled:opacity-40"
            disabled={!draft.trim() || pending}
          >
            {t.commentSend}
          </button>
        </form>
      ) : (
        <Link to="/account" className="mt-4 inline-block text-sm text-muted hover:text-fg">
          {t.needSignIn}
        </Link>
      )}
      {error ? (
        <div className="mt-2 rounded-lg bg-surface px-3 py-2" role="alert">
          <p className="text-sm text-accent">{error}</p>
          {errorInfo ? <p className="mt-1 text-[11px] text-muted">{errorInfo}</p> : null}
        </div>
      ) : null}
      <ul className="mt-4 flex flex-col gap-4">
        {ready && comments.length === 0 ? <li className="text-sm text-muted">{t.noComments}</li> : null}
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <Avatar name={comment.name} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted">{comment.name}</p>
              <p className="mt-1 text-sm text-pretty">{comment.text}</p>
            </div>
            {comment.mine ? (
              <button
                type="button"
                aria-label={t.delete}
                className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-hover hover:text-fg"
                onClick={() => {
                  setComments((items) => items.filter((item) => item.id !== comment.id));
                  void api("DELETE", `videos/${videoId}/comments/${comment.id}`).catch((problem) => {
                    setError(errorText(t, problem));
                    void api<{ comments: PublicComment[] }>("GET", `videos/${videoId}/comments`)
                      .then((result) => setComments(result.comments))
                      .catch(() => undefined);
                  });
                }}
              >
                <Trash2 className="size-4" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}
