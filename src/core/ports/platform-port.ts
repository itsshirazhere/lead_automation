import type { Action, ActionResult, ActionType } from "../entities/action.js";
import type { AuthorInput } from "../entities/author.js";
import type { PostInput, PostRef } from "../entities/post.js";

export interface SearchCriteria {
  keywords: string[];
  /** Soft cap on results for one search call — the adapter should stop early, not
   * silently truncate after over-fetching (keeps pacing/rate-limit honest). */
  maxResults: number;
}

/**
 * The contract every platform adapter implements (D5). Coarse-grained by design:
 * four verbs plus capability/session introspection, not one method per concrete
 * action. Adapters own their own mechanics entirely — the core only ever sees
 * this interface, never a platform-specific detail.
 *
 * Adapters must throw a PlatformError subclass (src/core/errors) on failure, never
 * a raw exception, so the engine can classify and surface it per D16.
 */
export interface PlatformPort {
  readonly platform: string;

  /** Fast pre-flight check (D16) — must throw SessionExpiredError /
   * CheckpointChallengeError if the session isn't usable, before any job does real work. */
  assertAuthenticated(): Promise<void>;

  supportedActions(): ActionType[];

  search(criteria: SearchCriteria): Promise<PostRef[]>;

  collectPost(ref: PostRef): Promise<PostInput>;

  collectAuthor(ref: PostRef): Promise<AuthorInput>;

  executeAction(action: Action): Promise<ActionResult>;
}
