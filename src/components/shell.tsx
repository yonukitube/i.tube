import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Clapperboard,
  Clock,
  Users,
  History,
  Home,
  Languages,
  Library,
  LogOut,
  Menu,
  Radio,
  Search,
  Shield,
  ThumbsUp,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Avatar } from "@/components/video-card";
import { searchVideos } from "@/data/catalog";
import { api } from "@/lib/api";
import { useI18n, useLibraryHydrated } from "@/lib/i18n";
import { useLibrary } from "@/lib/library-store";
import { useChannel, useSite } from "@/lib/site-store";

const NAV = [
  { to: "/", key: "home", icon: Home },
  { to: "/shorts", key: "shorts", icon: Clapperboard },
  { to: "/live", key: "live", icon: Radio },
  { to: "/subscriptions", key: "subs", icon: Users },
  { to: "/library", key: "library", icon: Library },
] as const;

export function Shell({ children, immersive = false }: { children: ReactNode; immersive?: boolean }) {
  useLibraryHydrated();
  const { t, toggleLang } = useI18n();
  const navigate = useNavigate();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const theater = useLibrary((state) => state.theater);
  const bannerHidden = useLibrary((state) => state.bannerHidden);
  const hideBanner = useLibrary((state) => state.hideBanner);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);

  const videos = useSite((state) => state.videos);
  const channels = useSite((state) => state.channels);
  const user = useSite((state) => state.user);
  const loaded = useSite((state) => state.loaded);
  const failed = useSite((state) => state.failed);
  const refresh = useSite((state) => state.refresh);
  const suggestions = useMemo(
    () => (query.trim() ? searchVideos(videos, channels, query).slice(0, 6) : []),
    [videos, channels, query],
  );

  useEffect(() => {
    void refresh();
  }, [path, refresh]);

  useEffect(() => {
    setOpen(false);
    setSearching(false);
    setFocused(false);
  }, [path]);

  function goSearch(value: string) {
    const q = value.trim().slice(0, 80);
    if (!q) return;
    setFocused(false);
    setSearching(false);
    void navigate({ to: "/results", search: { q } });
  }

  const wide = !theater;

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-2 bg-bg px-2 sm:px-4">
        {searching ? (
          <form
            className="flex min-w-0 flex-1 items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              goSearch(query);
            }}
          >
            <button type="button" className="grid size-11 place-items-center" onClick={() => setSearching(false)} aria-label={t.back}>
              <X className="size-5" />
            </button>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.search}
              className="h-10 min-w-0 flex-1 rounded-full bg-elevated px-4 text-sm outline-none ring-1 ring-line focus:ring-fg"
            />
            <button type="submit" className="grid size-11 place-items-center rounded-full bg-surface" aria-label={t.searchBtn}>
              <Search className="size-5" />
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full hover:bg-elevated"
              aria-label="Menu"
              onClick={() => setOpen(true)}
            >
              <Menu className="size-5" />
            </button>
            <Link to="/" search={{ cat: "all" }} className="flex items-center gap-1 pe-2">
              <Logo />
              <span className="text-lg font-medium tracking-tight">
                i<span className="text-accent">Tube</span>
              </span>
            </Link>
            <form
              className="relative mx-auto hidden min-w-0 max-w-xl flex-1 md:block"
              onSubmit={(event) => {
                event.preventDefault();
                goSearch(query);
              }}
            >
              <div className="flex overflow-hidden rounded-full ring-1 ring-line focus-within:ring-fg">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => window.setTimeout(() => setFocused(false), 160)}
                  placeholder={t.search}
                  className="h-10 min-w-0 flex-1 bg-bg px-4 text-sm outline-none"
                />
                <button type="submit" className="grid w-16 place-items-center bg-surface" aria-label={t.searchBtn}>
                  <Search className="size-5" />
                </button>
              </div>
              {focused && suggestions.length ? (
                <ul className="absolute inset-x-0 top-12 overflow-hidden rounded-xl bg-elevated py-2 shadow-lg ring-1 ring-line">
                  {suggestions.map((video) => (
                    <li key={video.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 px-4 py-2 text-start text-sm hover:bg-hover"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setQuery(video.title);
                          setFocused(false);
                          void navigate({ to: "/watch/$videoId", params: { videoId: video.id } });
                        }}
                      >
                        <Search className="size-4 text-muted" />
                        <span className="truncate">{video.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </form>
            <div className="ms-auto flex items-center">
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full hover:bg-elevated md:hidden"
                aria-label={t.searchBtn}
                onClick={() => setSearching(true)}
              >
                <Search className="size-5" />
              </button>
              {user ? (
                <Link
                  to="/upload"
                  className="flex h-9 items-center gap-2 rounded-full bg-elevated px-3 text-sm font-medium hover:bg-hover"
                  aria-label={t.upload}
                >
                  <Upload className="size-4" />
                  <span className="hidden sm:inline">{t.upload}</span>
                </Link>
              ) : loaded ? (
                <Link to="/account" className="flex h-9 items-center rounded-full bg-elevated px-3 text-sm font-medium hover:bg-hover">
                  {t.signIn}
                </Link>
              ) : null}
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full hover:bg-elevated"
                onClick={toggleLang}
                aria-label={t.lang}
              >
                <Languages className="size-5" />
              </button>
              {user ? <AccountMenu key={path} userId={user.id} /> : null}
            </div>
          </>
        )}
      </header>

      {wide ? (
        <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 flex-col gap-1 overflow-y-auto bg-bg px-3 pt-16 lg:flex">
          <SideLinks path={path} />
        </aside>
      ) : null}

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label={t.close} onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 start-0 flex w-72 flex-col bg-elevated pt-2 shadow-xl">
            <div className="flex items-center gap-2 px-2">
              <button type="button" className="grid size-11 place-items-center" onClick={() => setOpen(false)} aria-label={t.close}>
                <X className="size-5" />
              </button>
              <Logo />
              <span className="font-medium">iTube</span>
            </div>
            <div className="mt-2 px-3">
              <SideLinks path={path} />
            </div>
          </aside>
        </div>
      ) : null}

      <main className={`px-4 pt-16 ${immersive ? "pb-16 lg:pb-0" : "pb-24"} ${wide ? "lg:ps-64" : ""}`}>
        {!bannerHidden && !immersive ? (
          <div className="mb-4 flex items-start gap-3 rounded-xl bg-elevated p-3 text-sm ring-1 ring-line">
            <Shield className="mt-0.5 size-4 shrink-0 text-accent" />
            <p className="min-w-0 flex-1 text-pretty text-muted">{t.banner}</p>
            <button
              type="button"
              className="shrink-0 rounded-full bg-fg px-3 py-1.5 text-xs font-medium text-bg"
              onClick={hideBanner}
            >
              {t.dismiss}
            </button>
          </div>
        ) : null}
        {failed ? <p className="py-4 text-center text-sm text-accent">{t.loadFailed}</p> : null}
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-line bg-bg lg:hidden">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = item.to === "/" ? path === "/" : path.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`grid place-items-center text-[11px] ${active ? "text-fg" : "text-muted"}`}
            >
              <Icon className="size-5" />
              {t[item.key]}
            </Link>
          );
        })}
      </nav>

    </div>
  );
}

function AccountMenu({ userId }: { userId: string }) {
  const { t } = useI18n();
  const channel = useChannel(userId);
  const refresh = useSite((state) => state.refresh);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const item = "flex w-full items-center gap-3 px-4 py-2 text-start text-sm hover:bg-hover";
  return (
    <div className="relative">
      <button type="button" className="grid size-11 place-items-center" aria-label={t.myChannel} onClick={() => setOpen(!open)}>
        <Avatar name={channel?.name ?? "i"} src={channel?.avatar} className="size-8" />
      </button>
      {open ? (
        <div className="absolute end-0 top-12 w-48 overflow-hidden rounded-xl bg-elevated py-2 shadow-lg ring-1 ring-line">
          <Link to="/channel/$channelId" params={{ channelId: userId }} className={item} onClick={() => setOpen(false)}>
            <Users className="size-4" />
            {t.myChannel}
          </Link>
          <button
            type="button"
            className={item}
            onClick={async () => {
              await api("POST", "logout").catch(() => undefined);
              await refresh();
              void navigate({ to: "/", search: { cat: "all" } });
            }}
          >
            <LogOut className="size-4" />
            {t.signOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SideLinks({ path }: { path: string }) {
  const { t } = useI18n();
  const items = [
    { to: "/", label: t.home, icon: Home, match: (p: string) => p === "/" },
    { to: "/shorts", label: t.shorts, icon: Clapperboard, match: (p: string) => p.startsWith("/shorts") },
    { to: "/live", label: t.live, icon: Radio, match: (p: string) => p.startsWith("/live") },
    { to: "/subscriptions", label: t.subs, icon: Users, match: (p: string) => p.startsWith("/subscriptions") },
    { to: "/library", label: t.library, icon: Library, match: (p: string) => p.startsWith("/library") },
    { to: "/library", label: t.history, icon: History, match: () => false },
    { to: "/library", label: t.later, icon: Clock, match: () => false },
    { to: "/library", label: t.liked, icon: ThumbsUp, match: () => false },
    { to: "/legal", label: t.legal, icon: Shield, match: (p: string) => p.startsWith("/legal") },
  ] as const;
  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.match(path);
        return (
          <Link
            key={item.label}
            to={item.to}
            className={`flex h-11 items-center gap-4 rounded-lg px-3 text-sm ${
              active ? "bg-surface font-medium" : "hover:bg-elevated"
            }`}
          >
            <Icon className="size-5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function Logo() {
  return (
    <svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true">
      <rect width="28" height="20" rx="5" fill="#ff2a2a" />
      <path d="M12 5.5v9l7-4.5-7-4.5z" fill="#fff" />
    </svg>
  );
}
