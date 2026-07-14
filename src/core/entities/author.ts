export interface Author {
  id: string;
  platform: string;
  profileUrl: string;
  name: string;
  headline: string | null;
  company: string | null;
  raw: unknown;
  createdAt: Date;
  updatedAt: Date;
}

/** What a platform adapter returns from collectAuthor — no id yet, storage assigns it. */
export type AuthorInput = Omit<Author, "id" | "createdAt" | "updatedAt">;
