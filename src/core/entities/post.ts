export interface Post {
  id: string;
  platform: string;
  sourceUrl: string;
  authorId: string;
  text: string;
  postedAt: Date | null;
  collectedAt: Date | null;
  raw: unknown;
  createdAt: Date;
}

/** A reference returned by PlatformPort.search — just enough to fetch full
 * post/author details later; not yet persisted. */
export interface PostRef {
  platform: string;
  sourceUrl: string;
}

/** What a platform adapter returns from collectPost — no id yet, storage assigns it. */
export type PostInput = Omit<Post, "id" | "authorId" | "createdAt">;
