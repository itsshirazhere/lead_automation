export const ERROR_CATEGORIES = [
  "SESSION_EXPIRED",
  "CHECKPOINT_CHALLENGE",
  "RATE_LIMIT_CAP_REACHED",
  "PAGE_STRUCTURE_CHANGED",
  "NETWORK_TIMEOUT",
  "UNKNOWN",
] as const;
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

const ACTIONABLE_MESSAGE: Record<ErrorCategory, string> = {
  SESSION_EXPIRED:
    "Session expired — log in to LinkedIn in the automation window, then retry this job.",
  CHECKPOINT_CHALLENGE:
    "LinkedIn is showing a verification/CAPTCHA challenge — resolve it in the automation window, then retry this job.",
  RATE_LIMIT_CAP_REACHED:
    "This session's action cap was reached (see config/rate-limits.json). Wait before running more actions.",
  PAGE_STRUCTURE_CHANGED:
    "An expected page element was not found — LinkedIn may have changed its layout. The adapter likely needs updating.",
  NETWORK_TIMEOUT: "A network/page-load operation timed out. This is usually transient — retry.",
  UNKNOWN: "An unclassified error occurred.",
};

/**
 * Base class for every error a PlatformPort adapter throws. The engine
 * catches PlatformError (never raw exceptions) so it can record a category +
 * actionable message + screenshot in AuditLog, per D16.
 */
export class PlatformError extends Error {
  readonly category: ErrorCategory;
  /** Mutable so a catch site that captures a screenshot after the fact (e.g. a
   * PlatformError thrown without one) can attach it before it's logged — see
   * wrapAdapterError in src/adapters/linkedin/index.ts. */
  screenshotPath: string | null;
  readonly cause?: unknown;

  constructor(
    category: ErrorCategory,
    opts: { detail?: string; screenshotPath?: string | null; cause?: unknown } = {},
  ) {
    const base = ACTIONABLE_MESSAGE[category];
    super(opts.detail ? `${base} (${opts.detail})` : base);
    this.name = "PlatformError";
    this.category = category;
    this.screenshotPath = opts.screenshotPath ?? null;
    this.cause = opts.cause;
  }
}

export class SessionExpiredError extends PlatformError {
  constructor(opts: { screenshotPath?: string | null } = {}) {
    super("SESSION_EXPIRED", opts);
    this.name = "SessionExpiredError";
  }
}

export class CheckpointChallengeError extends PlatformError {
  constructor(opts: { screenshotPath?: string | null } = {}) {
    super("CHECKPOINT_CHALLENGE", opts);
    this.name = "CheckpointChallengeError";
  }
}

export class RateLimitCapReachedError extends PlatformError {
  constructor(opts: { detail?: string } = {}) {
    super("RATE_LIMIT_CAP_REACHED", opts);
    this.name = "RateLimitCapReachedError";
  }
}

export class PageStructureChangedError extends PlatformError {
  constructor(opts: { detail?: string; screenshotPath?: string | null } = {}) {
    super("PAGE_STRUCTURE_CHANGED", opts);
    this.name = "PageStructureChangedError";
  }
}

export class NetworkTimeoutError extends PlatformError {
  constructor(opts: { detail?: string } = {}) {
    super("NETWORK_TIMEOUT", opts);
    this.name = "NetworkTimeoutError";
  }
}

export class UnknownPlatformError extends PlatformError {
  constructor(cause: unknown, opts: { screenshotPath?: string | null } = {}) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super("UNKNOWN", { ...opts, detail, cause });
    this.name = "UnknownPlatformError";
  }
}

/** Wrap any thrown value from adapter code into a classified PlatformError. */
export function classifyError(err: unknown): PlatformError {
  if (err instanceof PlatformError) return err;
  return new UnknownPlatformError(err);
}
