import { RateLimitCapReachedError } from "../../core/errors/index.js";
import { loadRateLimits } from "./config.js";

const rateLimits = loadRateLimits();

/** Human-paced delay (D6) — never fixed, always a random point in the configured range. */
export function randomDelay(range: [number, number]): Promise<void> {
  const [min, max] = range;
  const ms = Math.floor(min + Math.random() * (max - min));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function actionDelay(): Promise<void> {
  return randomDelay(rateLimits.actionDelayMsRange);
}

export function navigationDelay(): Promise<void> {
  return randomDelay(rateLimits.navigationDelayMsRange);
}

/** Enforces the per-session action cap (config/rate-limits.json, D6). One instance
 * per adapter process lifetime — resets only when the process restarts. */
export class SessionActionCounter {
  private count = 0;

  recordAction(): void {
    this.count += 1;
    if (this.count > rateLimits.maxActionsPerSession) {
      throw new RateLimitCapReachedError({
        detail: `${this.count}/${rateLimits.maxActionsPerSession} actions this session`,
      });
    }
  }
}
