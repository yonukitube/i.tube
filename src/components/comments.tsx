import { useMemo, useState } from "react";
import { Avatar } from "@/components/video-card";
import { useI18n } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";

export function Comments({ videoId }: { videoId: string }) {
  const { t } = useI18n();
  const all = useLibrary((state) => state.comments);
  const comments = useMemo(() => all.filter((item) => item.videoId === videoId), [all, videoId]);
  const addComment = useLibrary((state) => state.addComment);
  const displayName = useLibrary((state) => state.displayName);
  const setName = useLibrary((state) => state.setName);
  const [draft, setDraft] = useState("");
  return (
    <>
      <h2 className="text-lg font-medium">
        {t.comments} <span className="tabular-nums text-muted">{comments.length}</span>
      </h2>
      <form
        className="mt-4 flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (addComment(videoId, draft)) setDraft("");
        }}
      >
        <input
          value={displayName}
          onChange={(event) => setName(event.target.value)}
          placeholder={t.namePh}
          maxLength={24}
          className="h-10 rounded-lg bg-transparent px-1 text-sm outline-none ring-0 placeholder:text-subtle"
        />
        <div className="flex gap-2 border-b border-line">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t.commentPh}
            maxLength={400}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
          />
          <button type="submit" className="h-9 rounded-full bg-fg px-4 text-sm font-medium text-bg disabled:opacity-40" disabled={!draft.trim()}>
            {t.commentSend}
          </button>
        </div>
      </form>
      <ul className="mt-4 flex flex-col gap-4">
        {comments.length === 0 ? <li className="text-sm text-muted">{t.noComments}</li> : null}
        {comments.map((comment) => (
          <li key={comment.id} className="flex gap-3">
            <Avatar name={comment.name} className="size-9" />
            <div>
              <p className="text-xs font-medium text-muted">{comment.name}</p>
              <p className="mt-1 text-sm text-pretty">{comment.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
