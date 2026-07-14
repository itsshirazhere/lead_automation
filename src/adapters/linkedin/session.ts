import type { Page } from "playwright";
import { CheckpointChallengeError, SessionExpiredError } from "../../core/errors/index.js";
import { LINKEDIN_BASE_URL } from "./config.js";
import { captureFailureScreenshot } from "./screenshot.js";

/**
 * Backstop check (D16) — call after any navigation during a job to catch a
 * session dying mid-run, not just at the pre-flight check. Detection is by
 * URL pattern, which is far more stable than any specific DOM selector.
 */
export function classifySessionPage(url: string): "login" | "checkpoint" | "ok" {
  if (url.includes("/checkpoint/")) return "checkpoint";
  if (url.includes("/login") || url.includes("/uas/login") || url.includes("/authwall")) {
    return "login";
  }
  return "ok";
}

export async function assertNotLoggedOut(page: Page): Promise<void> {
  const state = classifySessionPage(page.url());
  if (state === "login") {
    const screenshotPath = await captureFailureScreenshot(page, "session_expired");
    throw new SessionExpiredError({ screenshotPath });
  }
  if (state === "checkpoint") {
    const screenshotPath = await captureFailureScreenshot(page, "checkpoint_challenge");
    throw new CheckpointChallengeError({ screenshotPath });
  }
}

/**
 * Pre-flight check (D16) — run before any job does real work. Navigates to the
 * feed (a lightweight, always-authenticated-only page) and confirms we're not
 * bounced to a login/checkpoint page.
 *
 * TODO(verify): once live-tested, this may be replaceable with a cheaper check
 * (e.g. presence of the global nav's profile avatar) instead of a full navigation.
 * See docs/ARCHITECTURE.md §5 open verification items.
 */
export async function assertAuthenticated(page: Page): Promise<void> {
  await page.goto(`${LINKEDIN_BASE_URL}/feed/`, { waitUntil: "domcontentloaded" });
  await assertNotLoggedOut(page);
}
