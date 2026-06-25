/** Client-safe SSE topic names (no server bus import). */
export const studioTopics = {
  activity: () => "studio:activity",
  browse: () => "studio:browse",
  collection: (id: string) => `studio:collection:${id}`,
  user: (uid: string) => `studio:user:${uid}`,
};
