import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lang } from "@/data/catalog";
import { cleanText } from "@/lib/format";

export type Comment = {
  id: string;
  videoId: string;
  name: string;
  text: string;
  at: number;
};

type Vote = "like" | "dislike";

type LibraryState = {
  lang: Lang;
  displayName: string;
  votes: Record<string, Vote | undefined>;
  subs: string[];
  watchLater: string[];
  history: { id: string; at: number }[];
  progress: Record<string, number>;
  comments: Comment[];
  viewsExtra: Record<string, number>;
  reported: string[];
  bannerHidden: boolean;
  theater: boolean;
  setLang: (lang: Lang) => void;
  setName: (name: string) => void;
  vote: (id: string, value: Vote) => void;
  toggleSub: (channelId: string) => void;
  toggleLater: (id: string) => void;
  remember: (id: string, seconds: number) => void;
  addComment: (videoId: string, text: string) => boolean;
  bumpView: (id: string) => void;
  report: (id: string) => void;
  hideBanner: () => void;
  setTheater: (value: boolean) => void;
};

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      lang: "en",
      displayName: "",
      votes: {},
      subs: [],
      watchLater: [],
      history: [],
      progress: {},
      comments: [],
      viewsExtra: {},
      reported: [],
      bannerHidden: false,
      theater: false,
      setLang: (lang) => set({ lang }),
      setName: (name) => set({ displayName: cleanText(name, 24) }),
      vote: (id, value) =>
        set((state) => ({
          votes: {
            ...state.votes,
            [id]: state.votes[id] === value ? undefined : value,
          },
        })),
      toggleSub: (channelId) =>
        set((state) => ({
          subs: state.subs.includes(channelId)
            ? state.subs.filter((id) => id !== channelId)
            : [...state.subs, channelId],
        })),
      toggleLater: (id) =>
        set((state) => ({
          watchLater: state.watchLater.includes(id)
            ? state.watchLater.filter((item) => item !== id)
            : [id, ...state.watchLater],
        })),
      remember: (id, seconds) =>
        set((state) => ({
          progress: { ...state.progress, [id]: seconds },
          history: [{ id, at: Date.now() }, ...state.history.filter((item) => item.id !== id)].slice(0, 40),
        })),
      addComment: (videoId, raw) => {
        const text = cleanText(raw, 400);
        if (text.length < 1) return false;
        const name = cleanText(get().displayName, 24) || (get().lang === "ar" ? "ضيف" : "Guest");
        const comment: Comment = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          videoId,
          name,
          text,
          at: Date.now(),
        };
        set((state) => ({ comments: [comment, ...state.comments].slice(0, 200) }));
        return true;
      },
      bumpView: (id) => {
        if (typeof sessionStorage === "undefined") return;
        const key = "itube-viewed";
        const seen = new Set<string>(JSON.parse(sessionStorage.getItem(key) || "[]"));
        if (seen.has(id)) return;
        seen.add(id);
        sessionStorage.setItem(key, JSON.stringify([...seen]));
        set((state) => ({
          viewsExtra: { ...state.viewsExtra, [id]: (state.viewsExtra[id] || 0) + 1 },
        }));
      },
      report: (id) =>
        set((state) => ({
          reported: state.reported.includes(id) ? state.reported : [...state.reported, id],
        })),
      hideBanner: () => set({ bannerHidden: true }),
      setTheater: (theater) => set({ theater }),
    }),
    { name: "itube-library", skipHydration: true },
  ),
);
