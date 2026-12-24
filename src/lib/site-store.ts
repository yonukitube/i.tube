import { useEffect, useMemo, useRef } from "react";
import { create } from "zustand";
import type { Channel, Video } from "@/data/catalog";
import { api } from "@/lib/api";

export type SiteUser = { id: string; username: string; recoveryLeft: number };

type SiteState = {
  videos: Video[];
  channels: Channel[];
  user: SiteUser | null;
  loaded: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
};

let latest = 0;

export const useSite = create<SiteState>()((set) => ({
  videos: [],
  channels: [],
  user: null,
  loaded: false,
  failed: false,
  refresh: async () => {
    const turn = ++latest;
    try {
      const [me, catalog] = await Promise.all([
        api<{ user: SiteUser | null }>("GET", "me"),
        api<{ videos: Video[]; channels: Channel[] }>("GET", "catalog"),
      ]);
      // A slower, older request must not overwrite a newer one (e.g. right after sign-in).
      if (turn === latest) set({ ...catalog, user: me.user, loaded: true, failed: false });
    } catch {
      if (turn === latest) set({ loaded: true, failed: true });
    }
  },
}));

export function useChannel(id: string | undefined) {
  return useSite((state) => state.channels.find((channel) => channel.id === id));
}

/** Random order, new on every page visit and stable while the page stays open. */
export function useShuffled<T extends { id: string }>(items: T[]) {
  const ranks = useRef(new Map<string, number>());
  return useMemo(() => {
    for (const item of items) if (!ranks.current.has(item.id)) ranks.current.set(item.id, Math.random());
    return [...items].sort((a, b) => ranks.current.get(a.id)! - ranks.current.get(b.id)!);
  }, [items]);
}

/** Counts a view once per browser tab session. */
export function useCountView(videoId: string | undefined) {
  useEffect(() => {
    if (!videoId) return;
    try {
      const key = `itube-view-${videoId}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage unavailable: count anyway
    }
    void api("POST", `videos/${videoId}/view`).catch(() => undefined);
  }, [videoId]);
}
