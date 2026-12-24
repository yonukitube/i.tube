export type Lang = "ar" | "en";
export type Category = "general" | "animation" | "scifi";

export type Channel = {
  id: string;
  name: string;
  handle: string;
  about: string;
  avatar: string;
  subscribers: number;
};

export type Video = {
  id: string;
  title: string;
  description: string;
  channelId: string;
  src: string;
  thumb: string;
  duration: number;
  published: string;
  baseViews: number;
  category: Category;
  short: boolean;
  visibility: "public" | "private";
};

export function searchVideos(videos: Video[], channels: Channel[], query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  if (!terms.length) return [];
  return videos.filter((video) => {
    const channel = channels.find((item) => item.id === video.channelId);
    const bag = [video.title, video.description, channel?.name ?? "", channel?.handle ?? ""].join(" ").toLowerCase();
    return terms.every((term) => bag.includes(term));
  });
}

export function relatedVideos(videos: Video[], video: Video) {
  const others = videos.filter((item) => item.id !== video.id);
  return [
    ...others.filter((item) => item.channelId === video.channelId),
    ...others.filter((item) => item.channelId !== video.channelId),
  ];
}
